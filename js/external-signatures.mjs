import {relay,hex,unhex,b64,unb64} from './relay.mjs';
import {validSigningReview,reviewView} from './signing-review.mjs';
import {el,button,group,notice} from './ui.mjs';

const encode=new TextEncoder(), decode=new TextDecoder('utf-8',{fatal:true});
const random=bytes=>hex(crypto.getRandomValues(new Uint8Array(bytes)));
const safeHex=(value,size)=>typeof value==='string'&&value.length===size&&/^[a-f0-9]+$/.test(value);
export const externalFragment=/^#unterschrift=([a-f0-9]{32})\.([a-f0-9]{64})\.([a-f0-9]{64})$/;
const credentials=(job,key)=>relay('signature-'+key,job.id,job.owner);
const hash=async secret=>hex(new Uint8Array(await crypto.subtle.digest('SHA-256',encode.encode(secret))));
const material=secret=>crypto.subtle.importKey('raw',unhex(secret),'AES-GCM',false,['encrypt','decrypt']);
const context=(job,direction)=>encode.encode('km-signature-v1:'+job.id+':'+direction);

async function seal(job,direction,value) {
  const iv=crypto.getRandomValues(new Uint8Array(12));
  const ct=b64(await crypto.subtle.encrypt({name:'AES-GCM',iv,additionalData:context(job,direction)},await material(job.key),encode.encode(JSON.stringify(value))));
  if(ct.length>330000)throw Error('Auftrag oder Unterschrift zu groß.');
  return {iv:b64(iv),ct};
}
async function unseal(job,direction,value) {
  if(!value||typeof value.iv!=='string'||value.iv.length!==16||typeof value.ct!=='string'||value.ct.length>330000)throw Error('Ungültige Auftragsdaten.');
  return JSON.parse(decode.decode(await crypto.subtle.decrypt({name:'AES-GCM',iv:unb64(value.iv),additionalData:context(job,direction)},await material(job.key),unb64(value.ct))));
}

export function newSignatureJob(hours,draft,links,role,review) {
  return {id:random(16),owner:random(32),recipient:random(32),key:random(32),hours,
    expires:Math.floor(Date.now()/1000)+hours*3600,role,review,draft,links,status:'creating'};
}
export function signatureURL(job) {
  const url=new URL('../terminal/',import.meta.url);
  url.hash='unterschrift='+[job.id,job.recipient,job.key].join('.');
  return url.href;
}
export async function publishSignature(job) {
  if(!validSigningReview(job.review))throw Error('Ungültige Unterschriftsvorschau.');
  await relay('signature-create',job.id,job.owner,{expires:job.expires,hours:job.hours,
    recipient:await hash(job.recipient),commitment:await hash(JSON.stringify(job.review)),role:job.role,reference:job.draft.id,
    request:await seal(job,'request',{review:job.review,role:job.role,...(job.contentBound?{content:await hash(JSON.stringify(job.review)),documentDigest:job.documentDigest}:{})})});
}
export async function signatureResult(job) {
  const {result,signedAt,receipt}=await credentials(job,'status');
  if(!result)return null;
  const value=await unseal(job,'result',result);
  if(value?.role!==job.role||!Number.isSafeInteger(signedAt)||(job.contentBound&&(value.content!==await hash(JSON.stringify(job.review))||value.documentDigest!==job.documentDigest)))throw Error('Unterschrift passt nicht zum Auftrag.');
  await signatureImage(value.png);
  return {...value,at:signedAt*1000,receipt:typeof receipt==='string'?receipt:null};
}
export async function signatureClose(job,action) {
  try {await credentials(job,action);} catch(error){if(error.status!==410)throw error;}
}
export function validSignatureJob(job) {
  return job&&safeHex(job.id,32)&&['person','giver','official'].includes(job.role)&&
    ['creating','pending','signed','expired','revoked'].includes(job.status)&&Number.isSafeInteger(job.expires)&&
    job.draft?.id&&(job.historicalDraftId===undefined||job.historical===true&&safeHex(job.historicalDraftId,24))&&(job.status==='revoked'||job.status==='expired'||job.status==='signed'&&job.acknowledged===true||safeHex(job.key,64)&&safeHex(job.owner,64)&&safeHex(job.recipient,64));
}

export async function signatureImage(png) {
  if(typeof png!=='string'||png.length>240000)throw Error('Ungültige Unterschriftsdatei.');
  const bytes=unb64(png);
  const header=new DataView(bytes.buffer);
  if(bytes.length<33||header.getUint32(0)!==0x89504e47||header.getUint32(4)!==0x0d0a1a0a||
    header.getUint32(12)!==0x49484452||header.getUint32(16)!==1200||header.getUint32(20)!==500)throw Error('Ungültiger PNG-Unterschriftskopf.');
  const url=URL.createObjectURL(new Blob([bytes],{type:'image/png'}));
  try {
    const image=new Image();image.src=url;await image.decode();return image;
  } finally {URL.revokeObjectURL(url);}
}

export async function openSignatureLink(fragment) {
  history.replaceState(null,'',location.pathname);
  const panel=el('main'),message=el('p','Unterschriftsauftrag wird geladen …');
  message.className='dialog-message';message.setAttribute('role','status');
  const logo=el('img');logo.className='terminal-logo';logo.src=new URL('../malteser-logo.jpg',import.meta.url);logo.alt='Malteser';
  const header=el('header');header.className='km-header';
  header.append(el('h1','Malteser Mobil-Terminal'),logo);
  panel.append(header,el('h2','Unterschriftsauftrag'),message);
  document.body.append(panel);
  const {initSig,openPad,clearSig}=await import('./capture.mjs');
  const match=fragment.match(externalFragment);
  if(!match){notice(message,'Ungültiger Unterschriftslink.',true);return;}
  const [,id,recipient,key]=match,job={id,key};
  const explain=error=>error.status===410?'Dieser Link ist abgelaufen, widerrufen oder vom Hoster bereinigt worden. Bitte einen neuen Link anfordern.':
    error.status===409?'Dieser Link wurde bereits verwendet.':error.message;
  try {
    const {request,commitment}=await relay('signature-open',id,recipient);
    const {review,role,content,documentDigest}=await unseal(job,'request',request);
    if(!validSigningReview(review)||!['person','giver','official'].includes(role)||(content!==undefined&&(!safeHex(documentDigest,64)||content!==await hash(JSON.stringify(review)))))throw Error('Ungültige Unterschriftsvorschau.');
    const canvas=el('canvas');canvas.className='sig';initSig(canvas);
    const send=button('Unterschrift senden',async()=>{
      if(canvas.dataset.ink!=='1'){notice(message,'Bitte zuerst unterschreiben.',true);return;}
      send.disabled=true;write.disabled=true;
      try {
        const png=canvas.toDataURL('image/png').split(',')[1];
        const data=await seal(job,'result',{role,png,at:Date.now(),...(content?{content,documentDigest}:{})});
        await relay('signature-submit',id,recipient,commitment?{...data,commitment:await hash(JSON.stringify(review))}:data);
        clearSig(canvas);panel.replaceChildren(header,el('p','Unterschrift übermittelt. Der Betreiber schließt den Vorgang ab.'));
      } catch(error){notice(message,explain(error),true);send.disabled=write.disabled=false;}
    },false);
    const write=button('Unterschreiben',()=>openPad(canvas));
    panel.append(reviewView(review),canvas,group(write,send));
    message.textContent='Bitte die Angaben prüfen und unterschreiben.';
  } catch(error){notice(message,explain(error),true);}
}
