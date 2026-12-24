import {decryptProject,encryptProject} from './project-files.mjs';

const encode=new TextEncoder(), decode=new TextDecoder('utf-8',{fatal:true});
const scope=new URL('../',import.meta.url).pathname;
const additionalData=encode.encode('km-signature-vault:1:'+scope);
const empty=()=>({format:'km-signature-orders',version:1,jobs:[],drafts:[]});
const limit=32*1024*1024;
let vaultPassword=null;
const unlockRequired=()=>Object.assign(Error('Bitte die lokale Unterschriftsablage zuerst entsperren.'),{vaultLocked:true});
const request=operation=>new Promise((resolve,reject)=>{
  operation.onsuccess=()=>resolve(operation.result);
  operation.onerror=()=>reject(operation.error);
});
async function openDatabase(){
  if(!globalThis.crypto?.subtle||!globalThis.indexedDB)throw Error('Sichere lokale Speicherung ist in diesem Browser nicht verfügbar.');
  const operation=indexedDB.open('km-signatures:'+scope,1);
  operation.onupgradeneeded=()=>operation.result.createObjectStore('vault');
  return request(operation);
}
async function withStore(mode,run){
  const db=await openDatabase();
  try{
    const tx=db.transaction('vault',mode);
    const done=new Promise((resolve,reject)=>{
      tx.oncomplete=resolve;
      tx.onabort=tx.onerror=()=>reject(tx.error??Error('Lokale Sicherung abgebrochen.'));
    });
    try {const result=await run(tx.objectStore('vault'));await done;return result;}
    catch(error){await done.catch(()=>{});throw error;}
  }finally{db.close();}
}
async function localKey(){
  const existing=await withStore('readonly',store=>request(store.get('key')));
  if(existing)return existing;
  const candidate=await crypto.subtle.generateKey({name:'AES-GCM',length:256},false,['encrypt','decrypt']);
  return withStore('readwrite',async store=>{
    const current=await request(store.get('key'));
    if(current)return current;
    await request(store.add(candidate,'key'));
    return candidate;
  });
}
export async function readSignatureVault(){
  const entry=await withStore('readonly',store=>request(store.get('record')));
  if(!entry)return {revision:0,data:empty()};
  if(entry.protected){
    if(!vaultPassword)throw unlockRequired();
    const data=await decryptProject(entry.protected,vaultPassword);
    return {revision:entry.revision,data};
  }
  const plain=await crypto.subtle.decrypt({name:'AES-GCM',iv:entry.iv,additionalData},await localKey(),entry.data);
  return {revision:entry.revision,data:JSON.parse(decode.decode(plain))};
}
export async function saveSignatureVault(revision,data){
  const bytes=encode.encode(JSON.stringify(data));
  if(bytes.length>limit)throw Error('Die lokale Unterschriftsablage ist voll. Bitte abgeschlossene oder abgelaufene Aufträge exportieren oder entfernen.');
  const currentPassword=vaultPassword;
  let next;
  if(currentPassword)next={protected:await encryptProject(data,currentPassword)};
  else {
    const iv=crypto.getRandomValues(new Uint8Array(12));
    next={iv,data:await crypto.subtle.encrypt({name:'AES-GCM',iv,additionalData},await localKey(),bytes)};
  }
  return withStore('readwrite',async store=>{
    const previous=await request(store.get('record'));
    if((previous?.revision??0)!==revision)throw Error('Die Unterschriftsablage wurde in einem anderen Fenster geändert. Bitte erneut öffnen.');
    if(previous?.protected&&!currentPassword)throw unlockRequired();
    await request(store.put({revision:revision+1,...next},'record'));
    return revision+1;
  });
}
export async function exportSignatureVault(data,password){
  if(typeof password!=='string'||password.length<12)throw Error('Bitte ein Exportpasswort mit mindestens 12 Zeichen wählen.');
  return encryptProject(data,password);
}
export async function importSignatureVault(file,password){
  if(file.size>limit*1.35)throw Error('Unterschriftsdatei ist zu groß.');
  const envelope=JSON.parse(await file.text());
  if(envelope.format!=='km-encrypted')throw Error('Die Datei muss eine verschlüsselte Unterschriftsablage sein.');
  return decryptProject(envelope,password);
}

export async function unlockSignatureVault(password){
  const entry=await withStore('readonly',store=>request(store.get('record')));
  if(!entry?.protected)return;
  await decryptProject(entry.protected,password);
  vaultPassword=password;
}
export async function protectSignatureVault(revision,data,password){
  if(typeof password!=='string'||password.length<12)throw Error('Das Passwort muss mindestens 12 Zeichen enthalten.');
  const previous=vaultPassword;
  vaultPassword=password;
  try{return await saveSignatureVault(revision,data);}
  catch(error){vaultPassword=previous;throw error;}
}
