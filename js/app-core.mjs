import {automaticUpdateNotice,updatePanel} from './updates.mjs';
import {accountStatus,operatorCredential,operatorState,remember,openServerAdministration,openStorageSetup,serverAccount} from './server-account.mjs';
import {historicalEditor,historicalRoleLabel,historicalDefaults,validHistoricalDraft,historicalExportRecord} from './historical-document.mjs';
import {savePDFFile} from './pdf-storage.mjs';
import {readSignatureVault,saveSignatureVault,exportSignatureVault,importSignatureVault,unlockSignatureVault,protectSignatureVault} from './signature-vault.mjs';
import {newSignatureJob,validSignatureJob,publishSignature,signatureResult,signatureClose,signatureURL,signatureImage} from './external-signatures.mjs';
import {idleMinutes,idleOptions} from './idle-policy.mjs';
import {bookingClosed,nextMovement,groupLabel,statuses,bookingActions} from './kk-plan.mjs';
import {openKleverKey,useBindings,exportBindings,binding,lookup,preflight,liveGroups,existingGroups,unlockWorkspace,activateKleverKey,deactivateKleverKey,kkStatus,lockKleverKey,setLockMinutes,kkMode,kkModeLabel,runKleverKey} from './kleverkey-core.mjs';
import {inventory} from './inventory.mjs';
import {APP_NAME,VERSION,configKey,MAX_ITEMS,MAX_RECORD,MODES,ROLE_LABELS,PERSON_FIELDS,ITEM_FIELDS,EXTRA_FIELDS,MOVEMENTS,CONDITIONS,
  loadConfig,checkConfig,importConfig,migrate,makeTransaction,makeItem,clone,uuid,validateTransaction,isCapabilityCode,documentRecord,checkRecord,checkDraft,validDate,importCandidates,remainingStock,
  movementOf,kleverKey,identityOf,itemQRMode,itemQRValue,permitted,permissionAllowed,prunePermissions,systemsFor,matchingSystem,systemMismatch,serialError,feature,qrPolicy,seriesChoices,SPLIT_NAME_FIELDS,transactionConfirmation} from './model-core.mjs';
import {qrMatrix,QR_PREFIX,QR_MODES,QR_DESCRIPTIONS,transactionCodes,qrCollector,readKeyManagerPDF,readJSON,jsonBlob,filenameFor,
  makeCSV,makeICS,labelData,sha256,referenceHash} from './formats.mjs';
import {buildPDF,buildLabels} from './pdf.mjs';
import {startQR,initSig,clearSig,openPad} from './capture.mjs';
import {desktopTerminal,mobileTerminal,nfcRead} from './terminal.mjs';
import {unb64} from './relay.mjs';
import {reviewView,signingReview,validSigningReview} from './signing-review.mjs';
import {openSettings} from './settings.mjs';
import {byId,el,button,group,section,grid,field,label,select,checkbox,multi,updateList,fileField,details,download,printDate,printDateTime,dialogLayout,notice,flagInputs,clearInputFlag,animateTabs,showWhile,searchableList} from './ui.mjs';

const form=byId('form'),dialog=byId('workDialog'),status=byId('status');
const storageKey=configKey(location.pathname);
const customLabels=new WeakSet();
const hash=location.hash;
const isMobile=/^#terminal4(?:=|once=)/.test(hash);
const collector=qrCollector();
const show=(message,error=false)=>notice(status,message,error);
const report=error=>{
  const message=error.message||String(error);
  const local=dialog.open?byId('workDialogError'):null;
  if(local){local.hidden=false;notice(local,message,true);local.scrollIntoView({block:'nearest'});}else notice(status,message,true);
};
const task=action=>async()=>{try{await action();}catch(error){report(error);}};
const choose=(list,empty='Bitte wählen')=>[['',empty],...list.map(name=>[name,name])];
let config, setup=false, profile, tx, dirty=false, revision=0, issued=null, generating=false, importedStock=null, setId='';
let series=false, storageError='';
const canvases=new Map(), externalDates=new Map(), externalReceipts=new Map();
const terminalState=el('span','Terminal nicht verbunden');
terminalState.className='km-terminal-status km-status-chip';terminalState.setAttribute('role','status');

function modal(title,...children) {
  const compactSave=['Bestand aktualisiert','Projektdatei sichern','Projektdatei herunterladen','Speichern fehlgeschlagen'].includes(title);
  dialog.classList.toggle('compact-save',compactSave);
  dialog.classList.toggle('inventory-workspace',title.startsWith('Bestandsverwaltung'));
  const feedback=el('p');feedback.id='workDialogError';feedback.className='dialog-message is-error';
  feedback.setAttribute('role','alert');feedback.hidden=true;
  const last=children.at(-1);
  const primary=last?.tagName==='BUTTON'&&!last.classList.contains('secondary')?children.pop():null;
  dialog.classList.toggle('large-dialog',children.length>4||children.some(node=>node.classList.contains('signing-review')||node.textContent.length>480));
  if(compactSave){const actions=children.pop();dialog.classList.remove('large-dialog');dialogLayout(dialog,title,[...children,feedback],{actions:[actions]});if(!dialog.open)dialog.showModal();return;}
  dialogLayout(dialog,title,[...children,feedback],{actions:[
    group(...(primary?[primary]:[]),button('Schließen',()=>dialog.close()))
  ]});
  if(!dialog.open)dialog.showModal();
}
let projectLinks={};
let kkTarget=null, kkRunning=false, completion=null, pdfDirectory=null, skipElectronic=false;
const bookingStages=new Map();
let bookingResult='',stageInProgress='';
function bookingStage(label,state='active'){
 if(state==='active'){
   if(stageInProgress&&stageInProgress!==label)bookingStages.set(stageInProgress,'done');
   stageInProgress=label;
 }else if(stageInProgress===label)stageInProgress='';
 bookingStages.set(label,state);renderActions();
}
function clearBookingDisplay(){bookingStages.clear();stageInProgress=bookingResult='';}
function stageList(){
 const panel=el('div');panel.className='km-booking-progress';
 const active=generating||kkRunning;
 panel.setAttribute('aria-busy',String(active));
 const summary=el('p',bookingResult||(active?'Buchung läuft':'Buchungsstand'));summary.setAttribute('role','status');
 const list=el('ol');
 const labels={active:'Läuft',done:'Abgeschlossen',open:'Offen',error:'Fehlgeschlagen'};
 for(const [label,state] of bookingStages){
   const item=el('li',labels[state]+' · '+label);item.dataset.state=state;list.append(item);
 }
 panel.append(summary);
 if(active){const meter=el('progress');meter.setAttribute('aria-label','Verarbeitung läuft');panel.append(meter);}
 panel.append(list);return panel;
}
const executionStage=step=>({
 register:'Schließmedium registrieren',detach:'Bisheriges Medium entziehen',create:'Benutzer und Medium anlegen',
 assign:'Schließmedium zuordnen',groups:'Zutrittsgruppen aktualisieren',verify:'KleverKey-Ergebnis kontrollieren',
 approval:'Persönliche KleverKey-Freigabe prüfen',recover:'Buchungsjournal lesen'
 })[step];

const kkRegistration=new WeakMap();
function assignProjectPerson(role,q){const p=tx.people[role];Object.assign(p,{name:q.name,firstName:q.firstName??'',lastName:q.lastName??'',arno:q.arno||'',employee:q.employee||'',departments:[...q.departments]});projectLinks[role]=q.id;tx.signers[role].name=q.name;}
const stockProject=inventory({modal,profile:()=>profile,show,resume:resumeKleverKey,recreate:historicalPDF,signaturePanel:signatureJobsPanel,openProject:openProjectFile,busy:()=>kkRunning,onChange:()=>{if(tx&&!isMobile)render();},start:(mode,p)=>{if(!activeModes().some(([id])=>id===mode)||!abandon())return;reset(mode);assignProjectPerson('person',p);touch();render();dialog.close();}});
function validationField(node,path){
  const first=node.matches('input,select,textarea,button')?node:node.querySelector('input,select,textarea,button')??node;
  first.dataset.validationField=path;return node;
}
function addWarning(message,paths=[],messages={}) {
  notice(status,message,true);
  for(const node of form.querySelectorAll('[data-validation-field][aria-invalid]'))clearInputFlag(node);
  const controls=[...form.querySelectorAll('[data-validation-field]')];
  if(!flagInputs(controls.filter(node=>paths.includes(node.dataset.validationField)),node=>messages[node.dataset.validationField]))status.scrollIntoView({block:'nearest'});
}
function touch(notice='') {
  externalDates.clear();externalReceipts.clear();
  dirty=true;revision++;issued=null;completion=null;clearBookingDisplay();
  if(terminal.busy()) terminal.cancel();
  let had=false;
  for(const canvas of canvases.values()) if(canvas.dataset.ink==='1'){clearSig(canvas);had=true;}
  if(notice||had)show([notice,had?'Vorgang geändert. Bitte erneut unterschreiben.':''].filter(Boolean).join(' '));
}
function update(object,key,value) {
  if(JSON.stringify(object[key])===JSON.stringify(value))return;
  object[key]=value;
  touch();
  if(importedStock) refreshStock();
}
function activeModes() {
  return Object.entries(profile.operations).filter(([,o])=>o.enabled).sort((a,b)=>a[1].order-b[1].order);
}
function activeTypes() {
  return profile.types.filter(t=>t.enabled).sort((a,b)=>a.order-b.order);
}
function abandon(question='Offenen Vorgang verwerfen?') {
  return !dirty||confirm(question);
}
function applyDefaultPermissions(item) {
  const name=profile.operations[tx.mode].defaultPermission;
  const type=matchingType(item);
  if(binding(profile,item)!=='kleverkey'&&name&&!item.permissions.length&&type?.fields.permissions!=='hidden') {
    item.permissions=profile.templates[name].filter(label=>profile.permissions.some(p=>p.name===label&&permitted(p,item)));
  }
  return item;
}
function useItems(from,movement,keepIds=false) {
  return from.map(item=>{
    const type=profile.types.find(t=>t.enabled&&(t.id===item.type||t.name===item.typeName));
    const built={...clone(item),movement,id:keepIds?item.id:uuid()};
    if(type) {built.type=type.id;built.typeName=type.name;built.qr=type.qr&&built.qr;}
    if(!['return','missing'].includes(movement)&&built.condition==='Nicht zurückgegeben')built.condition='';
    return built;
  });
}
function applySet(id,change=true) {
  if(!feature(profile,'sets'))return;
  const set=profile.sets.find(s=>s.id===id);
  if(!set)return;
  if(tx.items.length+set.items.length>MAX_ITEMS)throw Error('Zu viele Gegenstände im Vorgang.');
  if(set.items.some(i=>!profile.types.some(t=>t.id===i.type&&t.enabled)))throw Error('Das Set enthält eine deaktivierte Gegenstandsart.');
  const movement=tx.mode==='swap'?'issue':MODES[tx.mode][1][0];
  const entries=set.items.flatMap(item=>useItems([item],tx.mode==='swap'&&item.movement==='return'?'return':movement));
  const notices=entries.flatMap(item=>resolveConfiguredItem(item));
  tx.items.push(...entries.map(applyDefaultPermissions));setId=id;
  if(change) {touch(notices.join(' '));refreshStock();render();}
  else if(notices.length)show(notices.join(' '));
}
function resolveConfiguredItem(item) {
  const prior=item.system;
  item.system=matchingSystem(profile,matchingType(item),item.system);
  const notices=prior&&prior!==item.system?['Das Schließsystem „'+prior+'“ wurde für '+item.typeName+' nicht übernommen.']:[];
  const removed=binding(profile,item)==='kleverkey'?[]:prunePermissions(profile,item);
  if(removed.length)notices.push(permissionNotice(removed));
  return notices;
}
function permissionNotice(removed) {
  return 'Nicht passende Berechtigungen wurden entfernt: '+removed.join(', ')+'.';
}
function reset(mode,options={}) {
  completion=null;clearBookingDisplay();skipElectronic=false;externalDates.clear();externalReceipts.clear();
  kkTarget=null;
  if(terminal.busy())terminal.cancel();
  const previous=tx;
  const previousSet=setId;
  if(!options.silent)show('');
  projectLinks={};tx=makeTransaction(profile,mode,config.personal);
  if(mode==='transfer') {
    tx.people.official.name='';
    tx.signers.official.name='';
  }
  importedStock=null;setId='';issued=null;dirty=false;revision++;
  if(options.series&&previous) {
    const policy=options.policy??seriesChoices(config.personal);
    if(policy.issuer&&tx.people.official&&profile.operations[mode].roles.official!=='hidden') {
      tx.people.official.name=previous.people.official?.name??tx.people.official.name;
      tx.signers.official.name=tx.people.official.name;
    }
    if(policy.departments)tx.people.person.departments=previous.people.person.departments.filter(value=>profile.departments.includes(value));
    if(policy.notes&&profile.operations[mode].fields.notes!=='hidden')tx.notes=previous.notes;
    if(policy.sets&&previousSet&&feature(profile,'sets')) {
      try {applySet(previousSet,false);}catch(error){report(error);}
    }
    const moves=MODES[mode][1];
    const restoreDetails=policy.site||policy.system||policy.permissions||policy.permissionText||policy.notes;
    const templates=tx.items;
    if(policy.types||restoreDetails||templates.length) {
      const count=templates.length&&!policy.types&&!restoreDetails?templates.length:Math.max(templates.length,previous.items.length);
      const used=new Set();
      tx.items=Array.from({length:count},(_,index)=>{
        const from=previous.items[index],template=templates[index];
        const type=(template&&matchingType(template))||(policy.types&&from&&matchingType(from))||activeTypes()[0];
        const oldMove=from?.movement==='missing'?'return':from?.movement;
        const movement=template?.movement??(moves.includes(oldMove)?oldMove:moves[0]);
        const next=template??makeItem(type,movement,profile);
        next.serial=type.without&&type.defaultValue.toLowerCase()==='ohne nummer'?type.defaultValue:'';
        next.identifier='';
        const source=previous.items.find(item=>item===from&&item.type===type.id&&!used.has(item.id)) ??
          previous.items.find(item=>item.type===type.id&&!used.has(item.id))??(template?null:from);
        if(source)used.add(source.id);
        if(!next.label&&source?.type===type.id&&source.label&&type.fields.label!=='hidden') {
          const preset=type.labelPresets?.includes(source.label);
          if(preset?policy.types:policy.notes&&type.allowCustomLabel!==false)next.label=source.label;
        }
        if(policy.site&&source&&source.site)next.site=source.site;
        if(policy.system&&source&&source.system)next.system=source.system;
        if(policy.permissions&&source)next.permissions=[...new Set([...next.permissions,...source.permissions.filter(name=>!name.startsWith('Sonstiges: '))])];
        if(policy.permissionText&&source) {
          const custom=source.permissions.find(name=>name.startsWith('Sonstiges: '));
          if(custom)next.permissions=[...next.permissions.filter(name=>name!=='Sonstiges'&&!name.startsWith('Sonstiges: ')),custom];
        }
        next.notes=policy.notes&&source&&type.fields.notes!=='hidden'?source.notes:'';
        return next;
      });
      const notices=tx.items.flatMap(resolveConfiguredItem);
      if(notices.length)show(notices.join(' '));
    }
  } else if(!options.noSet&&feature(profile,'sets')&&profile.operations[mode].defaultSet) {
    try{applySet(profile.operations[mode].defaultSet,false);}catch(error){report(error);}
  }
  render();
}
function loadProfile(mode) {
  profile=config.profiles.find(p=>p.id===config.active);
  byId('organization').textContent=profile.name;
  byId('orgLogo').src=profile.logo||'malteser-logo.jpg';
  byId('footer').textContent=profile.name+' | Schließmedienverwaltung';
  reset(profile.operations[mode]?.enabled?mode:activeModes()[0][0]);
  renderTools();
}
let centralApplied=false,deviceConfig=null;
let changingKleverKey=false, blockedProject=false, blockedKleverKey=false;
function splitSettings(value) {
  return {
    shared:{active:value.active,profiles:clone(value.profiles),bindings:exportBindings()},
    personal:{...value.personal,idleMinutes:idleMinutes(localStorage.getItem('km-lock-minutes')),
      terminalMinutes:idleMinutes(localStorage.getItem('km-terminal-idle-minutes:'+location.pathname),5,true),
      linkHours:[24,48,72].includes(Number(localStorage.getItem(signatureDurationKey)))?Number(localStorage.getItem(signatureDurationKey)):24}
  };
}
function applyCentral(value) {
  if(!value||dirty||stockProject.dirty()||completion||kkRunning||terminal.busy())return false;
  if(!value.shared){if(value.personal.idleMinutes)setLockMinutes(value.personal.idleMinutes);return true;}
  const {idleMinutes:idle,terminalMinutes:terminalIdle,linkHours:fileLinkHours,fileName,autoWorkspace,autoKleverKey,reuseLoginPassword,activeProfile,...personal}=value.personal;
  const profiles=value.shared?.profiles??config.profiles;
  const active=profiles.some(p=>p.id===activeProfile)?activeProfile:value.shared?.active??config.active;
  if(profile?.id!==active&&profile&&kkStatus(profile)!=='Gesperrt')lockKleverKey();
  config=checkConfig({...config,active,profiles,personal:{...migrate(null,null,false).personal,...personal}});
  centralApplied=!!value.shared;setup=false;
  useBindings(value.shared?.bindings??null);
  if(idle)setLockMinutes(idle);
  loadProfile(tx.mode);
  return true;
}
async function accountMenu(known) {
  try{known??=await showWhile(byId('workspace-load'),'Kontostatus wird geladen …',accountStatus);}
  catch(error){
    if(!error.storageIssue&&error.message!=='Geschützter dauerhafter Serverspeicher fehlt. Lokales Arbeiten bleibt verfügbar.')throw error;
    openStorageSetup(error,status=>task(()=>accountMenu(status))(),()=>{if(setup)settings(true);});
    return;
  }
  const value=known.settings;
  if(value) {
    modal('Serverkonto',el('p','Angemeldet als '+value.user+' · '+({admin:'Administrator',manager:'Schlüsselverwalter',reader:'Leser'}[value.role])),
      el('p','Gemeinsame Einstellungen kommen vom Server. Projekte, PDFs und Dateiberechtigungen bleiben auf diesem Gerät.'),
      button('Servereinstellungen neu laden',task(async()=>{
        const next=remember(await serverAccount('settings'));
        if(!applyCentral(next))throw Error('Bitte den Vorgang zuerst sicher abschließen.');
        dialog.close();show('Servereinstellungen geladen.');
      })),
      button('Persönliche Servereinstellungen',()=>{
        let fileName=value.personal.fileName??'',idle=value.personal.idleMinutes??15;
        let terminalMinutes=value.personal.terminalMinutes??5,linkHours=value.personal.linkHours??24;
        let autoWorkspace=value.personal.autoWorkspace!==false,autoKleverKey=value.personal.autoKleverKey!==false;
        let reuseLoginPassword=value.personal.reuseLoginPassword!==false;
        modal('Persönliche Servereinstellungen',
          checkbox('Arbeitsbereich bei Anmeldung automatisch öffnen',autoWorkspace,v=>autoWorkspace=v),
          checkbox('Anmeldepasswort zum Öffnen der Bestandsdatei versuchen',reuseLoginPassword,v=>reuseLoginPassword=v),
          checkbox('KleverKey bei Anmeldung automatisch verbinden',autoKleverKey,v=>autoKleverKey=v),
          field('PDF-Dateinamensvorlage',fileName,next=>fileName=next,{max:220}),
          select('Inaktivitätsdauer der Verbindung',idleOptions().map(([n,title])=>[String(n),title]),String(idle),next=>idle=Number(next)),
          select('Inaktivitätsdauer des Mobil-Terminals',idleOptions(true).map(([n,title])=>[String(n),title]),String(terminalMinutes),next=>terminalMinutes=Number(next)),
          select('Standardgültigkeit für Unterschriftslinks',[24,48,72].map(n=>[String(n),n+' Stunden']),String(linkHours),next=>linkHours=Number(next)),
          button('Speichern',task(async()=>{
            remember(await serverAccount('save',{personalRevision:value.personalRevision,personal:{...value.personal,fileName,idleMinutes:idle,terminalMinutes,linkHours,autoWorkspace,autoKleverKey,reuseLoginPassword}}));
            setLockMinutes(idle);dialog.close();show('Persönliche Servereinstellungen gespeichert.');
          })));
      }),
      button('Passwort ändern',()=>{
        let currentPassword='',password='';
        modal('Passwort ändern',field('Aktuelles Passwort','',next=>currentPassword=next,{type:'password'}),
          field('Neues Passwort','',next=>password=next,{type:'password'}),button('Passwort speichern',task(async()=>{
            if(kkRunning||terminal.busy())throw Error('Bitte die laufende Serveraktion zuerst abschließen.');
            await terminal.disconnect();
            await serverAccount('password',{confirmPassword:currentPassword,password});
            currentPassword=password='';remember(null);lockKleverKey();dialog.close();show('Passwort geändert. Bitte erneut anmelden.');
          })));
      }),
      ...(value.role==='admin'?[button('Serververwaltung',task(async()=>{dialog.close();await openServerAdministration(dialog);})),
        button('Lokale Einstellungen auf den Server übernehmen',task(async()=>{
          if(!confirm('Die Einstellungen dieses Geräts übernehmen und den aktuellen Serverstand ersetzen?'))return;
          const local=splitSettings(deviceConfig);
          local.shared.bindings=exportBindings(true);
          download(jsonBlob(deviceConfig),'KeyManager-Einstellungen-vor-Servermigration.json');
          const next=remember(await serverAccount('save',{...local,revision:value.revision,personalRevision:value.personalRevision}));
          dialog.close();applyCentral(next);show('Einstellungen übernommen.');
        }))]:[]),
      button('Abmelden',task(async()=>{
        if(kkRunning||terminal.busy())throw Error('Bitte erst die laufende Serveraktion abschließen.');
        await terminal.disconnect();
        await serverAccount('logout');remember(null);lockKleverKey();
        if(!dirty&&!stockProject.dirty()&&!completion&&deviceConfig){config=deviceConfig;centralApplied=false;useBindings(null);loadProfile(tx.mode);}
        else show('Abgemeldet. Der aktuelle lokale Vorgang bleibt bis zum Abschluss geöffnet.');
        dialog.close();renderTools();
      })));
    return;
  }
  const initial=splitSettings(config);
  if(!known.configured&&localStorage.getItem(storageKey)!==null&&!localStorage.getItem(storageKey+':before-server')) {
    localStorage.setItem(storageKey+':before-server',localStorage.getItem(storageKey));
  }
  let loginPassword;
  try {
    const next=await operatorCredential({status:known,onLoginPassword:value=>loginPassword=value,initial:{...initial,
      summary:setup?'Ohne Import wird ein Standardprofil eingerichtet.':initial.shared.profiles.length+' vorhandene Gliederungsprofile werden übernommen.',
      importLocal:value=>splitSettings(importConfig(value))}});
    if(applyCentral(next)){
      const opening=openAfterLogin(next,()=>{const value=loginPassword;loginPassword=undefined;return value;});
      await opening;
    }else show('Angemeldet. Servereinstellungen nach Abschluss des offenen Vorgangs laden.');
  }finally{loginPassword=undefined;}
}
async function saveConfig(next) {
  if(!abandon('Einstellungen speichern und offenen Vorgang verwerfen?')) return false;
  const actor=operatorState();
  if(centralApplied&&actor?.shared){
    const value=splitSettings(next);
    value.personal={...actor.personal,...next.personal,activeProfile:next.active};
    if(next.profiles.some(p=>p.id===actor.shared.active))value.shared.active=actor.shared.active;
    const changed=JSON.stringify(value.shared)!==JSON.stringify(actor.shared);
    const updated=await serverAccount('save',{personal:value.personal,personalRevision:actor.personalRevision,
      ...(changed?{shared:value.shared,revision:actor.revision}:{})});
    remember(updated);
  }else if(centralApplied){
    throw Error('Bitte erneut anmelden, um die Servereinstellungen zu speichern.');
  }else{
    localStorage.setItem(storageKey,JSON.stringify(next));deviceConfig=clone(next);
  }
  terminal.disconnect();collector.clear();
  config=next;setup=false;storageError='';
  loadProfile(tx.mode);
  show('Einstellungen gespeichert.');
  return true;
}
function settings(wizard=false,initialTab=0,updateChanges=false) {
  const updates=operatorState()?.role==='admin'?options=>updatePanel({...options,
    canInstall:()=>!dirty&&!stockProject.dirty()&&!kkRunning&&!generating&&!terminal.connected()&&!terminal.busy()}):null;
  openSettings(config,{setup:wizard,initialTab,updates,updateChanges,serverSetup:task(()=>accountMenu()),save:saveConfig,pdfFolder:pdfFolderSettings,interfaces:()=>openKleverKey(profile,dialog,render)});
}
function matchingType(item) {
  return profile.types.find(t=>t.id===item.type&&t.enabled);
}
const terminal=desktopTerminal({state:(message,connected)=>{
  terminalState.textContent=message;terminalState.dataset.kind=connected?'good':'idle';
},onScan:(raw,source)=>routeScan(raw,source),policy:()=>mobilePolicy(),organization:()=>profile?.name});
function mobilePolicy() {
  return {qr:feature(profile,'mobileQR'),nfc:feature(profile,'mobileNFC'),sign:feature(profile,'mobileSign')};
}
// Remember only browser file handles, never passwords or decrypted content.
function workspaceDB(){return new Promise((resolve,reject)=>{const r=indexedDB.open('km-workspace:'+location.pathname,1);r.onupgradeneeded=()=>r.result.createObjectStore('handles');r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error);});}
async function remembered(key,value){const db=await workspaceDB();try{return await new Promise((resolve,reject)=>{const t=db.transaction('handles',value===undefined?'readonly':'readwrite'),store=t.objectStore('handles');const r=value===undefined?store.get(key):value===null?store.delete(key):store.put(value,key);t.oncomplete=()=>resolve(r.result);t.onerror=()=>reject(t.error);});}finally{db.close();}}
function pdfFolderSettings(){
 const info=el('p',pdfDirectory?'PDF-Zielordner: '+pdfDirectory.name:'PDF-Dateien werden über den Browser-Download bereitgestellt.');
 const controls=[info];
 if(window.showDirectoryPicker)controls.push(button('PDF-Zielordner wählen',task(async()=>{
   try {
     const next=await window.showDirectoryPicker({id:'km-pdf',mode:'readwrite'});
     await remembered('pdf-directory',next);
     pdfDirectory=next;info.textContent='PDF-Zielordner: '+next.name;
   } catch(error){if(error.name!=='AbortError')info.textContent='Zielordner nicht gespeichert: '+error.message;}
 })),button('PDF-Zielordner entfernen',task(async()=>{
   await remembered('pdf-directory',null);pdfDirectory=null;info.textContent='PDF-Dateien werden über den Browser-Download bereitgestellt.';
 })));
 return controls;
}
async function openProjectFile(file,handle,password) {
 const selected=profile;
 let attempted=password!==undefined;
 for(;;){
   if(selected!==profile||kkRunning||generating)throw Error('Der Arbeitsbereich wurde gewechselt oder ist gerade belegt.');
   try {
     const opening=stockProject.loadWorkspace(file,password,handle);
     password=undefined;
     const recovered=await opening;
     if(handle&&localStorage.getItem('km-remember-files')!=='0')
       await remembered(selected.id+':project',handle).catch(()=>show('Dateiverknüpfung konnte nicht gespeichert werden.'));
     if(recovered)show('Lokal gesicherte Unterschriftsaufträge wiederhergestellt.');
     return true;
   }catch(error){
     if(!error.projectPasswordRequired||attempted)throw error;
     const fieldNode=field('Projektpasswort','',()=>{}, {type:'password'});
     const input=fieldNode.querySelector('input');
     const answer=await pdfChoice('Verschlüsselte Bestandsdatei',[el('p',file.name),fieldNode],'Bestandsdatei öffnen');
     if(answer==='continue'){password=input.value;attempted=true;}
     input.value='';
     if(answer!=='continue')return false;
   }
 }
}
async function openProjectFileAfterLogin(file,handle,loginPassword) {
 if(loginPassword!==undefined){
   try {
     const opening=openProjectFile(file,handle,loginPassword);
     loginPassword=undefined;
     return await opening;
   }catch(error){if(!error.projectPasswordMismatch)throw error;}
 }
 return openProjectFile(file,handle);
}
async function connectKleverKey() {
 const selected=profile;
 await showWhile(byId('workspace-load'),'KleverKey-Benutzer, Medien und Gruppen werden geladen …',()=>unlockWorkspace(selected));
 if(selected!==profile)throw Error('Die Gliederung hat gewechselt.');
 render();
}
async function openAfterLogin(account,takeLoginPassword) {
 const selected=profile, messages=[];
 const current=()=>operatorState()?.user===account.user&&selected===profile;
 try {
   if(current()&&!dirty&&!stockProject.workspace()&&account.personal.autoWorkspace!==false&&!blockedProject){
     const handle=localStorage.getItem('km-remember-files')!=='0'?await remembered(selected.id+':project'):null;
     if(handle&&await handle.queryPermission({mode:'read'})==='granted'){
       const file=await handle.getFile();
       if(current()&&!dirty&&!stockProject.workspace()&&!blockedProject)
         await showWhile(byId('workspace-load'),'Bestandsdatei wird geöffnet …',()=>openProjectFileAfterLogin(file,handle,takeLoginPassword()));
     }else messages.push('Bestandsdatei über „Arbeitsbereich öffnen“ auswählen oder freigeben.');
   }
 }catch(error){messages.push('Bestandsdatei: '+error.message+' Bitte „Arbeitsbereich öffnen“ wählen.');}
 finally{takeLoginPassword();}
 if(!current())return;
 if(account.personal.autoKleverKey!==false&&account.organization&&!blockedKleverKey&&kkStatus(selected)==='Gesperrt'){
   try{await connectKleverKey();}catch(error){messages.push(error.message);}
 }
 show(messages.join(' ')||'Servereinstellungen geladen.');
}
function openWorkspace(){
 const selected=profile,message=el('p'),password=el('input');password.type='password';password.autocomplete='off';
 const passwordLabel=label('Projektpasswort',password);passwordLabel.hidden=true;
 const input=el('input');input.type='file';input.accept='.json,application/json';
 let handle=null,file=null,busy=false;
 const rememberFile=checkbox('Dateiauswahl auf diesem Gerät merken',localStorage.getItem('km-remember-files')!=='0',value=>{
   localStorage.setItem('km-remember-files',value?'1':'0');
   if(!value)void remembered(selected.id+':project',null).catch(()=>{});
 });
 let selectedFile=false;
 const previous=localStorage.getItem('km-remember-files')==='0'?Promise.resolve():remembered(selected.id+':project').then(value=>{
   if(value&&!selectedFile){handle=value;message.textContent='Gemerkte Datei: '+handle.name;}
 }).catch(()=>{});
 input.onchange=()=>{if(input.files[0]){selectedFile=true;handle=null;file=input.files[0];passwordLabel.hidden=true;password.value='';message.textContent=file.name;}};
 const picker=window.showOpenFilePicker?button('Datei auswählen / ändern',task(async()=>{
   try{
     const [next]=await window.showOpenFilePicker({types:[{description:'JSON-Datei',accept:{'application/json':['.json']}}]});
     selectedFile=true;handle=next;file=null;passwordLabel.hidden=true;password.value='';message.textContent=next.name;
   }catch(error){if(error.name!=='AbortError')input.click();}
 })):null;
 const open=button('Arbeitsbereich öffnen und synchronisieren',async()=>{
   if(busy||selected!==profile)return;
   busy=true;open.disabled=true;
   try{
     if(handle&&!file){
       const permission=await handle.queryPermission({mode:'read'});
       if(permission!=='granted'&&await handle.requestPermission({mode:'read'})!=='granted')throw Error('Dateizugriff fehlt. Bitte die Bestandsdatei erneut auswählen.');
       file=await handle.getFile();
     }
     if(!file)throw Error('Bitte eine Bestandsdatei auswählen.');
     if(await showWhile(message.parentElement,'Bestandsdatei wird gelesen …',()=>openProjectFile(file,handle,password.value))){blockedProject=false;dialog.close();render();}
   }catch(error){
     if(error.projectPasswordRequired)passwordLabel.hidden=false;
     message.textContent=error.message;
   }finally{password.value='';busy=false;open.disabled=false;}
 },false);
 modal('Arbeitsbereich öffnen',el('p','Wähle die Bestandsdatei auf diesem Gerät. Auf iPhone und iPad kannst du sie in der Dateien-App auswählen.'),
   ...(picker?[picker]:[]),label('Bestandsdatei auswählen',input),passwordLabel,rememberFile,message,open);
 open.disabled=true;void previous.then(()=>{if(!busy)open.disabled=false;});
}
async function setProductive(enabled) {
 if(kkRunning||generating||changingKleverKey)return;
 const selected=profile;
 changingKleverKey=true;renderTools();
 try{
   if(enabled){
     if(!confirm('KleverKey-Produktivmodus aktivieren? Persönlich freigegebene Buchungen ändern echte Zutrittsdaten.'))return;
     await activateKleverKey(selected);
   }else await deactivateKleverKey();
 }finally{changingKleverKey=false;renderTools();}
}
setLockMinutes(localStorage.getItem('km-lock-minutes')||15);
document.addEventListener('kk-locked',()=>{if(profile&&tx&&!isMobile)render();});
function renderTools() {
  const tools=el('div');tools.className='km-tools';
  const opened=stockProject.status()!=='Nicht geöffnet'||kkStatus(profile)!=='Gesperrt';
  tools.append(opened?button('Arbeitsbereich sperren',task(async()=>{if(kkRunning||generating||changingKleverKey)return;stockProject.closeWorkspace();blockedProject=blockedKleverKey=true;lockKleverKey();render();})):button('Arbeitsbereich öffnen',openWorkspace));
  if(stockProject.workspace())tools.append(button('Projekt speichern',task(()=>showWhile(byId('workspace-load'),'Projekt wird gespeichert …',()=>stockProject.saveDirect()))));
  const apiOpen=kkStatus(profile)!=='Gesperrt';
  tools.append(apiOpen
    ?button('KleverKey sperren',()=>{if(!kkRunning&&!generating&&!changingKleverKey){blockedKleverKey=true;lockKleverKey();}})
    :button(stockProject.workspace()?'KleverKey neu verbinden':'KleverKey verbinden',task(async()=>{if(kkRunning||generating||changingKleverKey)return;await connectKleverKey();blockedKleverKey=false;})));
  tools.append(button(operatorState()?.user??'Anmelden',task(accountMenu)),button('Einstellungen',()=>settings()),button('Werkzeuge',openTools),button('Hilfe',help));
  const seriesSwitch=checkbox('Serienausgabe',series,value=>{series=value;renderActions();});
  seriesSwitch.classList.add('km-series');
  const mobile=profile.features.mobile&&Object.values(mobilePolicy()).some(Boolean);
  if(mobile)tools.append(button(terminal.connected()?'Terminal trennen':'Mobil-Terminal koppeln',task(async()=>{
    if(terminal.connected())await terminal.disconnect();else await terminal.connect();
  })));
  const update=byId('kmUpdate');
  const status=el('div');status.className='km-workspace-status';status.setAttribute('role','status');
  const chip=(text,kind='idle')=>{const node=el('span',text);node.className='km-status-chip';node.dataset.kind=kind;status.append(node);};
  chip(operatorState()?'Angemeldet':'Nicht angemeldet',operatorState()?'good':'idle');
  chip('Bestand: '+stockProject.status(),stockProject.workspace()?'good':'idle');
  chip('KleverKey: '+kkStatus(profile),kkMode(profile)==='production'?'critical':apiOpen?'good':'idle');
  if(stockProject.workspace())chip(stockProject.dirty()?'Ungespeicherte Änderungen':'Gespeichert',stockProject.dirty()?'attention':'good');
  const openCount=[...(stockProject.workspace()?.signatureJobs??[]),...portableJobs].filter(job=>['creating','pending'].includes(job.status)).length;
  if(openCount)chip('Offene Unterschriften: '+openCount,'attention');
  if(kkRunning||generating)chip('Laufende Buchung','attention');
  else if([...bookingStages.values()].some(state=>state==='error'||state==='open'))chip(bookingResult||'Buchungsstand prüfen','attention');
  const production=kkMode(profile)==='production';
  const previousMode=byId('toolbar').querySelector('[data-production]')?.dataset.production;
  const productive=checkbox('KleverKey-Produktivmodus',production,enabled=>void task(()=>setProductive(enabled))());
  productive.dataset.production=String(production);
  productive.classList.add('km-series');
  productive.querySelector('input').disabled=!apiOpen||!['admin','manager'].includes(operatorState()?.role)||kkRunning||generating||changingKleverKey;
  const switches=el('div');switches.className='km-workspace-switches';switches.append(seriesSwitch,productive);
  if(!apiOpen)chip('Testmodus');
  byId('toolbar').replaceChildren(tools,status,switches,...(mobile?[terminalState]:[]),...(update?[update]:[]));
  if(previousMode!==undefined&&previousMode!==String(production)&&!matchMedia('(prefers-reduced-motion: reduce)').matches)
    productive.querySelector('.km-toggle-track').animate?.([{scale:'1.1 .87'},{scale:'1'}],{duration:165,easing:'ease-out'});
}
terminal.observe(connected=>{
  const node=[...byId('toolbar').querySelectorAll('button')].find(b=>/^(Mobil-Terminal koppeln|Terminal trennen)$/.test(b.textContent));
  if(node)node.textContent=connected?'Terminal trennen':'Mobil-Terminal koppeln';
});
function help() {
  modal(APP_NAME,el('p','Vorgangsart wählen, Schließmedien einzeln oder als Set hinzufügen, Angaben prüfen und die erforderlichen Unterschriften erfassen.'),
    el('p','Zum Drucken die PDF-Vorschau öffnen und „In PDF-Anzeige öffnen“ wählen.'),
    el('p','Das PDF entsteht auf diesem Gerät. Formulardaten bleiben bis zum Schließen in dieser Seite. Lokal exportierte PDFs und Entwürfe können personenbezogene Daten enthalten.'),
    el('p','Offlinebetrieb steht nach dem vollständigen ersten Laden zur Verfügung. Das Mobil-Terminal benötigt HTTPS und den PHP-Dienst; Web-NFC benötigt unterstützte Browser, Geräte und NDEF-Medien.'));
}
function renderActions() {
  const holder=byId('actions');
  const busy=generating||kkRunning;
  const finish=button(busy?(stageInProgress||'Buchung läuft …'):/^(Erfolgreich|PDF erfolgreich)/.test(bookingResult)?bookingResult:'Buchen und speichern',task(()=>finalize()),false);
  if(!busy&&/^(Erfolgreich|PDF erfolgreich)/.test(bookingResult)){
    finish.classList.add('km-booking-success');
    const tick=el('span');tick.className='km-tick';tick.setAttribute('aria-hidden','true');finish.prepend(tick);
  }
  finish.disabled=generating||kkRunning||!!issued;
  holder.replaceChildren(finish,button('Neuer Vorgang',()=>{
    if(!generating&&!kkRunning&&abandon())reset(tx.mode);
  }));
  if(bookingStages.size)holder.append(stageList());
  if(completion?.pdfError&&!issued)holder.append(button('PDF herunterladen und fortsetzen',task(()=>finalize(true))));
  if(issued)holder.append(button('PDF-Vorschau',()=>showPDFPreview(issued)),button('PDF teilen / E-Mail',()=>offerPDF(issued,'share')));
  if(series&&issued)holder.append(button('Nächste Person',()=>{
    const policy=seriesChoices(config.personal);
    for(const [key,has,label] of [
      ['permissionText',tx.items.some(item=>item.permissions.some(value=>value.startsWith('Sonstiges: '))),'Berechtigungsfreitext'],
      ['notes',!!tx.notes||tx.items.some(item=>item.notes||item.label&&!matchingType(item)?.labelPresets?.includes(item.label)),'Bemerkungen und freie Bezeichnungen']
    ])if(policy[key]&&has)policy[key]=confirm(label+' übernehmen? Bestätige, dass alle betreffenden Texte rein sachlich sind und keine personenbezogenen Daten enthalten.');
    reset(policy.mode?tx.mode:activeModes()[0][0],{series:true,policy});
  },false));
  const booked=issued&&stockProject.booking(issued.record.id);
  if(booked?.status && booked.status!=='none'){
    holder.append(el('p','KleverKey · '+statuses[booked.status]+(booked.message?' · '+booked.message:'')));
    if(booked.intent?.mode==='production'&&!bookingClosed(booked))holder.append(button('KleverKey-Buchung fortsetzen',task(()=>resumeKleverKey(issued.record.id))));
  }
  if(issued&&feature(profile,'hashCreate'))holder.append(button('SHA-256-Datei',task(async()=>{
    const result=issued,digest=await sha256(result.blob);
    download(new Blob([digest+'  '+result.filename+'\n'],{type:'text/plain'}),result.filename+'.sha256');
  })));
}
const kkSelection=new WeakMap(), explicitGroups=new WeakSet();
function kkDefaults(item){
 if(binding(profile,item)!=='kleverkey'||!(item.movement==='return'||
   item.movement==='issue'&&['swap','issue'].includes(tx.mode)))return;
 const target=kkTarget?.name===tx.people.person.name?kkTarget.id:null;
 const person=tx.people.person.name+'|'+(target??''), prior=existingGroups(profile,tx.people.person,target);
 if(prior===null)return;
 if(kkSelection.get(item)!==person){
   kkSelection.set(item,person);
   if(!item.permissions.length&&prior.length)update(item,'permissions',[...prior]);
 }
}
function render() {
  renderTools();
  if(!issued&&!generating&&!skipElectronic&&kkMode(profile)==='production'&&![...canvases.values()].some(canvas=>canvas.dataset.ink==='1'))for(const item of tx.items)kkDefaults(item);
  const nav=byId('modes');
  animateTabs(nav);
  nav.replaceChildren(...activeModes().map(([mode,action])=>{
    const b=button(action.name,()=>{if(mode!==tx.mode&&abandon())reset(mode);},mode!==tx.mode);
    b.setAttribute('aria-pressed',mode===tx.mode);
    return b;
  }));
  const saved=new Map(canvases);
  const oldId=form.dataset.txId;
  if(oldId!==tx.id||form.dataset.revision!==String(revision)) saved.clear();
  form.dataset.txId=tx.id;
  form.dataset.revision=String(revision);
  canvases.clear();
  form.replaceChildren();
  form.append(personSection(),operationSection(),itemsSection());
  if(tx.ref)form.append(stockSection());
  form.append(section('Bestätigung und Nutzungsbedingungen',el('p',transactionConfirmation(tx)),...(tx.terms?[el('p',tx.terms)]:[])),signatureSection(saved));
  if(issued) for(const node of form.querySelectorAll('input,select,textarea,button,canvas')) {
    if(node.tagName==='CANVAS')node.onclick=null;
    else node.disabled=true;
  }
  renderActions();
}
function personSection() {
  const op=profile.operations[tx.mode],children=[];
  for(const [role,p] of Object.entries(tx.people)) {
    if(role==='official'&&op.roles.official==='hidden')continue;
    const entries=[];
    if(role!=='official'&&stockProject.people().length)entries.push(select('Person aus Projekt wählen',[['','Bitte wählen'],...stockProject.people().map(q=>[q.id,q.name+(q.arno?' · '+q.arno:'')])],projectLinks[role]||'',id=>{touch();const q=stockProject.people().find(q=>q.id===id);if(q)assignProjectPerson(role,q);else delete projectLinks[role];render();}));
    for(const [key,name] of Object.entries(PERSON_FIELDS)) {
      if(role==='official'&&key!=='name')continue;
      if(key==='name'&&role!=='official'&&op.splitNames) {
        const sync=()=>{
          p.name=[p.firstName,p.lastName].filter(Boolean).join(' ');
          tx.signers[role].name=p.name;
          const input=form.querySelector('input[data-signer="'+role+'"]');
          if(input)input.value=p.name;
        };
        if(p.name&&!p.firstName&&!p.lastName)entries.push(el('p','Bisheriges Namensfeld: '+p.name+'. Vor- und Nachname bei Bedarf selbst eintragen.'));
        for(const [part,label] of Object.entries(SPLIT_NAME_FIELDS))entries.push(validationField(field(label,p[part]??'',v=>{
          delete projectLinks[role];update(p,part,v);sync();
        },{max:140}),'people.'+role+'.name'));
        continue;
      }
      if(op.people[key]==='hidden'&&!p[key]?.length)continue;
      const title=name+(op.people[key]==='required'&&role!=='official'?' *':'');
      if(key==='departments') {
        const custom=p.departments.find(n=>n.startsWith('Sonstiges: '))??'';
        const selected=p.departments.map(n=>n===custom?'Sonstiges':n);
        const box=el('div');box.className='full-width person-departments';box.append(el('strong',title));
        const values=[...new Set([...profile.departments,...selected])];
        const other=field('Weiterer Dienstbereich',custom.slice(11),v=>{
          const rest=p.departments.filter(n=>n!=='Sonstiges'&&!n.startsWith('Sonstiges: '));
          update(p,'departments',[...rest,v.trim()?'Sonstiges: '+v.trim():'Sonstiges']);
        },{max:250});
        other.hidden=!selected.includes('Sonstiges');
        box.append(multi(values.map(n=>[n,n]),selected,(value,add)=>{
          const list=value==='Sonstiges'?p.departments.filter(n=>!n.startsWith('Sonstiges: ')):p.departments;
          update(p,key,updateList(list,value,add));
          if(value==='Sonstiges')other.hidden=!add;
        }),other);
        entries.push(validationField(box,'people.'+role+'.departments'));
        continue;
      }
      entries.push(validationField(field(title,p[key],v=>{
        if(['name','arno','employee'].includes(key))delete projectLinks[role];update(p,key,v);
        if(key==='name') {
          delete p.firstName;
          delete p.lastName;
          tx.signers[role].name=v;
          const input=form.querySelector('input[data-signer="'+role+'"]');
          if(input)input.value=v;
        }
      }),'people.'+role+'.'+key));
    }
    const card=section(ROLE_LABELS[tx.mode][role],grid(...entries));card.className='person-card';children.push(card);
  }
  return section('Personen',...children);
}
function operationSection() {
  const op=profile.operations[tx.mode],children=[];
  for(const [key,name] of Object.entries(EXTRA_FIELDS)) {
    if(op.fields[key]==='hidden'&&!tx[key])continue;
    const title=name+(op.fields[key]==='required'?' *':'');
    if(key==='blocked')children.push(validationField(select(title,choose(['Noch nicht bestätigt','Gesperrt'],'Nicht angegeben'),tx[key],v=>update(tx,key,v)),'tx.'+key));
    else if(key==='reason'&&tx.mode==='issue') {
      const known=['Erstausgabe','Ersatz bei Verlust','Ersatz bei Defekt','Zusätzlicher Transponder','Sonstiges'];
      children.push(validationField(field(title,tx[key],v=>update(tx,key,v)),'tx.'+key));
      const input=children.at(-1).querySelector('input'),list=el('datalist');
      list.id='issue-reasons';for(const value of known)list.append(new Option(value));
      input.setAttribute('list',list.id);children.push(list);
    } else {
      const control=field(title,tx[key],v=>update(tx,key,v),{type:key==='date'?'date':'textarea',max:5000});
      if(key==='notes')control.classList.add('full-width');
      children.push(validationField(control,'tx.'+key));
    }
  }
  return section('Vorgang',grid(...children),el('p','Vorgangsnummer '+tx.id),...(tx.ref?[el('p','Referenz '+tx.ref)]:[]));
}
function itemsSection() {
  const sectionNode=section('Schließmedien');
  const controls=group();
  let kind=activeTypes()[0].id;
  controls.append(select('Gegenstandsart zum Hinzufügen',activeTypes().map(t=>[t.id,t.name]),kind,value=>kind=value),
    validationField(button('+ Gegenstand',task(async()=>{
      if(tx.items.length>=MAX_ITEMS)throw Error('Höchstzahl von Gegenständen erreicht.');
      tx.items.push(applyDefaultPermissions(makeItem(profile.types.find(t=>t.id===kind),nextMovement(tx.mode,tx.items,MODES[tx.mode][1]),profile)));touch();refreshStock();render();
    }),false),'items.add'));
  if(feature(profile,'sets')&&profile.sets.length) {
    let choice=profile.sets.find(s=>s.id===setId)?.id??profile.sets[0].id;
    controls.append(select('Schlüsselbund / Set',profile.sets.map(s=>[s.id,s.name]),choice,value=>choice=value),
      button('Set übernehmen',task(async()=>applySet(choice))));
  }
  if(['return','swap','loss'].includes(tx.mode)){const p=stockProject.people().find(q=>q.id===projectLinks.person);if(p){const box=section(tx.mode==='loss'?'Verlorene Schließmedien aus dem aktuellen Bestand auswählen':'Vorhandenen Bestand zur Rückgabe auswählen');for(const i of p.items.filter(i=>i.state==='held')){const t=profile.types.find(t=>t.id===i.type&&t.enabled);if(!t)continue;i.id??=uuid();const exists=tx.items.some(x=>x.id===i.id);box.append(checkbox(i.typeName+' · '+(i.label||i.serial||'Ohne Nummer'),exists,on=>{if(on){if(tx.items.length>=MAX_ITEMS)return alert('Zu viele Gegenstände.');const base=makeItem(t,tx.mode==='loss'?'loss':'return',profile);for(const k of Object.keys(base))if(i[k]!==undefined&&k!=='movement')base[k]=clone(i[k]);base.qr=false;tx.items.push(base);}else tx.items=tx.items.filter(x=>x.id!==i.id);touch();render();}));}sectionNode.append(box);}}
  sectionNode.append(controls,...tx.items.map(itemRow));
  return sectionNode;
}
function itemLabelEditor(item,type) {
  const block=el('div'),choices=el('div');
  block.className='full-width item-label';
  choices.className='item-label-choices';
  const heading=el('strong','Bezeichnung'+(type?.fields.label==='required'?' *':''));
  heading.id='label-heading-'+item.id;
  choices.setAttribute('role','group');
  choices.setAttribute('aria-labelledby',heading.id);
  const presetNames=type?.labelPresets??[];
  const previous=item.label;
  const legacyName=previous&&!presetNames.includes(previous)?previous:'';
  const permitsCustom=type?.allowCustomLabel!==false;
  const customField=field('',item.label,value=>update(item,'label',value));
  const input=customField.querySelector('input');
  input.id='custom-label-'+item.id;
  input.setAttribute('aria-label','Freie Bezeichnung');
  const presets=[...presetNames,...(legacyName&&!customLabels.has(item)?[legacyName]:[])].map(value=>[
    value,button(value==='Andere Bezeichnung'&&permitsCustom?value+' (hinterlegt)':value,()=>{
      const alreadySelected=!customLabels.has(item)&&item.label===value;
      customLabels.delete(item);
      update(item,'label',alreadySelected?'':value);
      paint();
    })
  ]);
  let custom;
  if(permitsCustom) {
    custom=button('Andere Bezeichnung',()=>{
      if(!customLabels.has(item)) {
        const value=presetNames.includes(item.label)?'':item.label;
        customLabels.add(item);
        update(item,'label',value);
        input.value=value;
        paint();
      }
      input.focus();
    });
    custom.setAttribute('aria-controls',input.id);
  }
  function paint() {
    const active=permitsCustom&&customLabels.has(item);
    for(const [value,control] of presets)control.setAttribute('aria-pressed',String(!active&&item.label===value));
    if(custom) {
      custom.setAttribute('aria-pressed',String(active));
      custom.setAttribute('aria-expanded',String(active));
    }
    customField.hidden=!active;
  }
  choices.append(...presets.map(([,control])=>control),...(custom?[custom]:[]));
  if(!choices.childElementCount)choices.append(el('p','Keine Bezeichnungen hinterlegt.'));
  block.append(heading,choices,customField);
  paint();
  return block;
}
function itemRow(item,index) {
  const box=el('fieldset');box.className='medium';
  const type=matchingType(item), moves=MODES[tx.mode][1];
  box.append(el('legend',(index+1)+'. '+(type?.name??item.typeName))); if(binding(profile,item)==='kleverkey')box.append(el('p','KleverKey · '+kkModeLabel(profile))); 
  const assignment=el('p',lookup(profile,item));
  assignment.hidden=!assignment.textContent;box.append(assignment);
  const values=activeTypes().map(t=>[t.id,t.name]);
  if(!type)values.unshift([item.type,item.typeName+' (Art zuordnen)']);
  const inputs=[select('Gegenstandsart',values,item.type,value=>{
    const selected=activeTypes().find(t=>t.id===value);
    if(!selected)return;
    const previous=matchingType(item);
    const defaults=makeItem(selected,item.movement);
    if(!item.serial||item.serial===previous?.defaultValue)item.serial=defaults.serial;
    item.type=selected.id;item.typeName=selected.name;item.qr=defaults.qr;
    customLabels.delete(item);
    touch(resolveConfiguredItem(item).join(' '));refreshStock();render();
  })];
  if(moves.length>1) inputs.push(select('Bewegung',moves.map(m=>[m,MOVEMENTS[m]]),movementOf(item),value=>{
    item.movement=value;kkSelection.delete(item);
    if(value==='missing')item.condition='Nicht zurückgegeben';
    if(value!=='missing'&&item.condition==='Nicht zurückgegeben')item.condition='';
    touch();refreshStock();render();
  }));
  const serialControls=[];
  for(const [key,name] of Object.entries(ITEM_FIELDS)) {
    const count=inputs.length;
    if(key==='permissions')continue;
    const rule=type?.fields[key]??'optional';
    const constrained=key==='system'&&type?.systemIds?.length;
    if(rule==='hidden'&&!item[key]&&!constrained)continue;
    if(key==='until'&&!['issue','transfer'].includes(item.movement)&&!item.until&&rule!=='required') continue;
    const title=name+(rule==='required'||constrained?' *':'');
    if(key==='label') {
      inputs.push(itemLabelEditor(item,type));
    } else if(key==='system') {
      const choices=systemsFor(profile,type);
      const mismatch=systemMismatch(profile,type,item);
      if(!choices.length&&!item.system&&rule!=='required')continue;
      if(constrained&&choices.length===1) {
        const display=el('div');display.className='fixed-system';
        display.append(el('strong',name),el('p',choices[0]+' (zugeordnet)'));
        if(mismatch) {
          display.append(el('p',(item.system?'Bisher: '+item.system+' · ':'')+mismatch),
            button('Zugeordnetes Schließsystem übernehmen',()=>changeScope(item,key,choices[0])));
        }
        inputs.push(display);
      } else {
        const invalid=!!(mismatch&&item.system);
        const options=choose(choices,constrained?'Bitte wählen':'Keine Angabe');
        if(invalid)options.splice(1,0,[item.system,item.system+' (bisher)']);
        const label=select(title,options,item.system,value=>changeScope(item,key,value));
        if(invalid) {
          label.append(el('span',mismatch));
          label.querySelector('select').options[1].disabled=true;
        }
        inputs.push(label);
      }
    } else if(['site','condition'].includes(key)) {
      const catalog=key==='site'?profile.sites:CONDITIONS.filter(c=>c!=='Nicht zurückgegeben'||moves.includes('missing'));
      const choices=[...new Set([...catalog,...(item[key]?[item[key]]:[])])];
      if(!choices.length&&rule!=='required')continue;
      inputs.push(select(title,choose(choices,'Keine Angabe'),item[key],value=>{
        if(key==='site'){changeScope(item,key,value);return;}
        update(item,key,value);
        if(item.movement==='missing'&&value!=='Nicht zurückgegeben')item.movement='return';
        if(value==='Nicht zurückgegeben')item.movement='missing';
        refreshStock();render();
      }));
    } else {
      const f=field(title,item[key],value=>{
        update(item,key,value);
        if(key==='serial'){assignment.textContent=lookup(profile,item);assignment.hidden=!assignment.textContent;}
      },{type:key==='until'?'date':key==='notes'?'textarea':'text',max:key==='notes'?5000:['serial','identifier'].includes(key)?400:300});
      if(key==='serial'||key==='identifier'){const input=f.querySelector('input');input.className='serial';}
      if(key==='notes')f.classList.add('full-width');
      inputs.push(f);
    }
    if(inputs.length>count)validationField(inputs.at(-1),'items.'+item.id+'.'+key);
  }
  const position=type?.fields.serial==='hidden'?'identifier':'serial';
  if(type&&(type.fields.serial!=='hidden'||type.fields.identifier!=='hidden')) {
    if(type.scan) {
      serialControls.push(button('QR mit Kamera',()=>startQR(value=>scanInto(value,'qr',item,position))));
      if(feature(profile,'mobileQR'))serialControls.push(button('QR mit Smartphone',task(async()=>{
        const result=await terminal.request({kind:'scan',label:'Code für '+type.name+' erfassen'});
        if(result)await scanInto(result.value,result.source,item,position);
      })));
    }
    if(type.nfc&&isSecureContext&&'NDEFReader' in window) serialControls.push(button('NFC lesen',task(async()=>scanInto(await nfcRead(),'nfc',item,position))));
    if(type.format==='kleverkey')serialControls.push(button('KleverKey-UID übernehmen',task(async()=>{
      let value;
      try {value=await navigator.clipboard.readText();}catch {}
      if(!value?.trim())value=prompt('KleverKey-UID oder KleverKey-QR-Link eingeben',item[position]);
      if(!value)return;
      try {await scanInto(value,'manual',item,position);}
      catch(error) {
        const manual=prompt(error.message+'\nKleverKey-UID manuell eingeben:',item[position]);
        if(manual)await scanInto(manual,'manual',item,position);
      }
    })));
  }
  if(type?.qr&&profile.pdf.itemQR)inputs.push(select('QR-Code im PDF',[
    ['none','Kein QR-Code'],['serial','Seriennummer'],['identifier','Kennung']
  ],itemQRMode(item),value=>update(item,'qr',value)));
  box.append(grid(...inputs));
  if(serialControls.length)box.append(group(...serialControls));
  if(binding(profile,item)==='kleverkey'){
    const wrap=el('div');wrap.append(el('strong','Zutrittsgruppen aus KleverKey'));
    const live=liveGroups(profile);
    if(!['issue','return'].includes(item.movement))wrap.replaceChildren(el('p','Bei Verlust bleiben Benutzergruppen unverändert. Die Medienzuordnung wird entzogen.'));
    else if(!live)wrap.append(el('p','Bitte KleverKey entsperren und vollständig synchronisieren. Keine lokalen Berechtigungen verfügbar.'));
    else {
      const target=kkTarget?.name===tx.people.person.name?kkTarget.id:null;
      const existing=existingGroups(profile,tx.people.person,target);
      const selectionKey=tx.people.person.name+'|'+(target??'');
      if(existing!==null)wrap.append(button('Aktuelle Benutzergruppen übernehmen',()=>{kkSelection.set(item,selectionKey);explicitGroups.add(item);update(item,'permissions',[...existing]);render();}));
      if(tx.mode==='swap'&&!existing?.length)wrap.append(el('p','Keine bestehenden Gruppen für diese Person angezeigt.')); 
      const invalid=item.permissions.filter(n=>!live.some(g=>groupLabel(g)===n));
      if(invalid.length)wrap.append(el('p','Nicht in KleverKey vorhanden: '+invalid.join(', ')),button('Ungültige Gruppen entfernen',()=>{update(item,'permissions',item.permissions.filter(n=>!invalid.includes(n)));render();}));
      wrap.append(multi(live.map(g=>[groupLabel(g),groupLabel(g)]),item.permissions,(v,add)=>{kkSelection.set(item,selectionKey);explicitGroups.add(item);update(item,'permissions',updateList(item.permissions,v,add));}));
    }
    const registration=kkRegistration.get(item);
    if(registration?.serial===item.serial.trim().toUpperCase()){
      wrap.append(el('p',(registration.kind==='generic'?'Generische Smartcard':'Originales KleverKey-Medium')+' zur Registrierung vorgesehen · '+registration.name),
        button('Registrierung ändern',()=>{kkRegistration.delete(item);touch();render();}));
    }
    box.append(validationField(wrap,'items.'+item.id+'.permissions'));
  } else {
  const groups=profile.permissions.filter(p=>permitted(p,item)).map(p=>p.name);
  if(type?.fields.permissions!=='hidden'&&(groups.length||item.permissions.length||type?.fields.permissions==='required')) {
    const wrap=el('div');wrap.append(el('strong','Berechtigungen'+(type?.fields.permissions==='required'?' *':'')));
    const other=item.permissions.find(n=>n.startsWith('Sonstiges: '))??'';
    const chosen=item.permissions.map(n=>n===other?'Sonstiges':n);
    const conflicting=item.permissions.filter(value=>!permissionAllowed(profile,item,value));
    if(conflicting.length) {
      wrap.append(el('p','Bisherige, nicht passende Berechtigungen: '+conflicting.join(', ')+'.'),
        button('Nicht passende Berechtigungen entfernen',()=>{
          touch(permissionNotice(prunePermissions(profile,item)));refreshStock();render();
        }));
    }
    const templateNames=Object.keys(profile.templates);
    if(templateNames.length)wrap.append(select('Berechtigungsvorlage',choose(templateNames), '',value=>{
      if(!value)return;
      const list=profile.templates[value].filter(n=>groups.includes(n));
      if(list.length!==profile.templates[value].length&&!confirm('Einige Berechtigungen passen nicht zu Standort oder Schließsystem. Passende Einträge übernehmen?'))return;
      update(item,'permissions',[...list]);render();
    }));
    const custom=field('Weitere Berechtigungen',other.slice(11),value=>{
      const rest=item.permissions.filter(n=>n!=='Sonstiges'&&!n.startsWith('Sonstiges: '));
      update(item,'permissions',[...rest,value.trim()?'Sonstiges: '+value.trim():'Sonstiges']);
    },{max:250});
    custom.hidden=!groups.includes('Sonstiges')||!chosen.includes('Sonstiges');
    wrap.append(multi(groups.map(n=>[n,n]),chosen,(v,add)=>{
      const list=v==='Sonstiges'?item.permissions.filter(n=>!n.startsWith('Sonstiges: ')):item.permissions;
      update(item,'permissions',updateList(list,v,add));if(v==='Sonstiges')custom.hidden=!add;
    }),custom);
    box.append(validationField(wrap,'items.'+item.id+'.permissions'));
  }
  }
  box.append(button('Gegenstand entfernen',()=>{
    tx.items=tx.items.filter(i=>i!==item);touch();refreshStock();render();
  }));
  return box;
}
function changeScope(item,key,value) {
  if(item[key]===value)return;
  item[key]=value;
  const removed=binding(profile,item)==='kleverkey'?[]:prunePermissions(profile,item);
  touch(removed.length?permissionNotice(removed):'');
  refreshStock();render();
}
function stockSection() {
  const hint='Eingelesene Dokumente können veraltet sein. Zwischenzeitliche Vorgänge sind ohne zentrale Datenbank unbekannt.';
  const label=el('p');label.id='stockCount';label.textContent=tx.stock===null?'':tx.stock.length+' verbleibende Schließmedien laut Auswahl.';
  const list=el('ul');list.id='stockList';
  fillStockList(list);
  const controls=[el('p',hint),label,list];
  if(importedStock||tx.stock!==null)controls.push(checkbox('Verbleibenden Bestand nach Prüfung bestätigen',tx.stockConfirmed,value=>{
    if(value&&tx.stock===null){show('Kein Restbestand ableitbar.');render();return;}
    tx.stockConfirmed=value;touch();
  }));
  return section('Vorgangsreferenz und verbleibender Bestand',...controls);
}
function fillStockList(list) {
  list.replaceChildren(...(tx.stock??[]).map(i=>el('li',[i.typeName,i.label,i.serial,i.identifier,i.system,i.site].filter(Boolean).join(' · '))));
}
function refreshStock() {
  if(!importedStock)return;
  const next=remainingStock(importedStock.candidates,importedStock.selected,tx.items,tx.mode);
  if(JSON.stringify(next)!==JSON.stringify(tx.stock)) {
    tx.stockConfirmed=false;
    const check=byId('stockCount')?.parentElement.querySelector('input[type=checkbox]');
    if(check)check.checked=false;
  }
  tx.stock=next;
  const count=byId('stockCount');
  if(count)count.textContent=next.length+' verbleibende Schließmedien laut Auswahl.';
  if(byId('stockList'))fillStockList(byId('stockList'));
}
function signatureSection(saved) {
  const rows=[];
  const op=profile.operations[tx.mode];
  for(const [role,policy] of Object.entries(op.roles)) {
    if(policy==='hidden')continue;
    const value=tx.signers[role],name=ROLE_LABELS[tx.mode][role];
    const c=saved.get(role)??el('canvas');
    c.className='sig';c.setAttribute('aria-label',name);
    if(!saved.has(role))initSig(c);
    c.onclick=task(()=>localSign(role,c));
    canvases.set(role,c);
    const signerName=field('Name zur Unterschrift',value.name,v=>{
      update(value,'name',v);
      if(role==='official')tx.people.official.name=v;
    });
    signerName.querySelector('input').dataset.signer=role;
    const actions=group(button('Auf diesem Gerät unterschreiben',task(()=>localSign(role,c)),false),button('Unterschrift löschen',()=>{
      if(c.dataset.ink!=='1')return;
      clearSig(c);signatureChanged();
    }));
    if(feature(profile,'mobileSign'))actions.append(button('Mit Mobil-Terminal unterschreiben',task(()=>remoteSign(role,c))),
      button('Sofort-Einmal-Link',task(()=>remoteSign(role,c,true))));
    actions.append(button('Unterschriftslink erstellen',task(()=>chooseExternalSignature(role))));
    validationField(actions,'signers.'+role+'.ink');
    const card=section(name+(policy==='required'?' *':''),grid(validationField(signerName,'signers.'+role+'.name'),
      validationField(field('Unterschriftsdatum',value.date,v=>update(value,'date',v),{type:'date'}),'signers.'+role+'.date')),c,actions);
    card.className='signature-card';
    rows.push(card);
  }
  const cards=el('div');cards.className='signature-cards';cards.append(...rows);
  return section('Unterschriften',cards);
}
function checkPermission(p,item,value) {
  return binding(p,item)==='kleverkey' ?
    item.movement!=='issue'||!!liveGroups(p)?.some(g=>groupLabel(g)===value||g.name===value) :
    permissionAllowed(p,item,value);
}
function registrationPrompt(item,uid) {
  let kind='', name=(item.label||uid).slice(0,40);
  modal('Unbekanntes KleverKey-Medium',el('p','UID '+uid+' ist in dieser Organisation nicht registriert. Wähle das zum Medium passende Verfahren.'),
    select('Medientyp',[['','Bitte wählen'],['generic','Generische Smartcard registrieren'],['claim','Originales KleverKey-Medium übernehmen']],kind,v=>{kind=v;}),
    field('Name in KleverKey',name,v=>{name=v;},{max:40}),
    button('Registrierung für diesen Vorgang bestätigen',task(()=>{
      if(!kind||!name.trim())throw Error('Medientyp und Namen angeben.');
      kkRegistration.set(item,{serial:uid,kind,name:name.trim()});
      dialog.close();
      void task(()=>finalize())();
    }),false));
}
function kkOptions(){
  const item=tx.items.find(i=>i.movement==='issue'&&binding(profile,i)==='kleverkey');
  return {userId:kkTarget?.name===tx.people.person.name?kkTarget.id:null,
    registration:item&&kkRegistration.get(item),groupEdited:medium=>explicitGroups.has(medium)||!!medium?.permissions?.length,lost:stockProject.isLost};
}
const documentPermission=(p,item,value)=>binding(p,item)==='kleverkey'||permissionAllowed(p,item,value);
async function readyToSign(role) {
  if(issued||generating)return false;
  const before=revision;
  const {errors,fields,fieldMessages}=validateTransaction(tx,profile,new Set(),false,documentPermission);
  if(!tx.signers[role].name.trim()){errors.push('Name für diese Unterschrift ergänzen.');fields.push('signers.'+role+'.name');}
  if(!validDate(tx.signers[role].date)){errors.push('Datum für diese Unterschrift ergänzen.');fields.push('signers.'+role+'.date');}
  if(errors.length){addWarning(errors.join('\n'),fields,fieldMessages);return false;}
  return before===revision;
}
async function localSign(role,canvas) {
  if(!await readyToSign(role))return;
  modal('Angaben zur Unterschrift prüfen',reviewView(signingReview(documentRecord(tx),profile.operations[tx.mode].name,role)),button('Zur Unterschrift',()=>{
    dialog.close();openPad(canvas);
  },false));
}
async function remoteSign(role,canvas,once=false) {
  if(!await readyToSign(role))return;
  const review=signingReview(documentRecord(tx),profile.operations[tx.mode].name,role);
  if(new TextEncoder().encode(JSON.stringify(review)).length>210000)throw Error('Vorgang ist für die Anzeige am Mobil-Terminal zu umfangreich. Bitte direkt am PC unterschreiben.');
  const before=revision;
  const result=await terminal.request({kind:'sign',role,label:ROLE_LABELS[tx.mode][role],review},once);
  if(!result||result.role!==role||before!==revision||!canvas.isConnected)return;
  if(typeof result.png!=='string'||result.png.length>325000)throw Error('Ungültige Unterschriftsdatei.');
  const bytes=unb64(result.png),header=new DataView(bytes.buffer);
  if(bytes.length<33||header.getUint32(0)!==0x89504e47||header.getUint32(4)!==0x0d0a1a0a||
    header.getUint32(12)!==0x49484452||header.getUint32(16)!==1200||header.getUint32(20)!==500) {
    throw Error('Ungültiger PNG-Unterschriftskopf.');
  }
  const url=URL.createObjectURL(new Blob([bytes],{type:'image/png'}));
  try {
    const image=new Image();image.src=url;await image.decode();
    if(image.naturalWidth!==1200||image.naturalHeight!==500)throw Error('Ungültige Abmessungen der Unterschrift.');
    if(before!==revision||!canvas.isConnected)return;
    clearSig(canvas);canvas.getContext('2d').drawImage(image,0,0);canvas.dataset.ink='1';signatureChanged();
  } finally {URL.revokeObjectURL(url);}
}
async function scanInto(raw,source,item,key,approved=false) {
  if(typeof raw!=='string'||!raw.trim()||raw.length>2000)throw Error('Scan ist leer oder zu lang.');
  if(isCapabilityCode(raw))throw Error('Kopplungs- und Unterschriftslinks gehören nicht in einen Vorgang.');
  if(issued||!tx.items.includes(item))throw Error('Bitte zuerst einen offenen Vorgang wählen.');
  if(raw.startsWith(QR_PREFIX))return importCode(raw);
  const type=matchingType(item);
  if(!type)throw Error('Gegenstandsart zuordnen.');
  if((source==='qr'&&!type.scan)||(source==='nfc'&&!type.nfc))throw Error('Für diese Gegenstandsart ist diese Erfassungsmethode deaktiviert.');
  const value=type.format==='kleverkey'&&key==='serial'?kleverKey(raw,()=>confirm('7-Byte-NFC-UID erkannt. Für KleverKey zwei Nullen anhängen und anschließend mit dem Etikett abgleichen?')):raw;
  if(value.length>400||/[\x00-\x1f\x7f]/.test(value))throw Error('Ungültiger Kennungscode.');
  const error=key==='serial'?serialError(value,type):'';
  if(error)throw Error(error);
  const id=identityOf({...item,[key]:value},type);
  if(id&&tx.items.some(i=>i!==item&&identityOf(i,matchingType(i))===id))throw Error('Doppelte Seriennummer oder Kennung. Scan wurde nicht übernommen.');
  if(approved||source==='manual'||confirm('Gescannten Wert „'+value+'“ in '+type.name+' übernehmen?')) {
    update(item,key,value);render();show('Scan übernommen.');return true;
  }
  return false;
}
async function routeScan(raw,source) {
  if(typeof raw!=='string'||!raw.trim()||raw.length>2000)throw Error('Ungültiger Scan.');
  if(isCapabilityCode(raw))throw Error('Kopplungs- und Unterschriftslinks gehören nicht in einen Vorgang.');
  if(source!=='qr'&&source!=='manual'&&source!=='nfc')throw Error('Unbekannte Scanquelle.');
  if((source==='qr'||raw.startsWith(QR_PREFIX))&&!feature(profile,'mobileQR')||
    source==='nfc'&&!feature(profile,'mobileNFC'))throw Error('Diese Terminal-Erfassung ist deaktiviert.');
  if(raw.startsWith(QR_PREFIX))return importCode(raw);
  if(issued)throw Error('Bitte zuerst einen neuen Vorgang beginnen.');
  const choices=[['','Neuen Gegenstand anlegen'],...tx.items.filter(i=>matchingType(i)).map((i,n)=>[i.id,(n+1)+'. '+i.typeName+(i.serial?' · '+i.serial:'')])];
  let selected='',type=activeTypes()[0].id;
  modal('Terminal-Scan prüfen',el('p',raw),
    select('Ziel',choices,'',value=>selected=value),
    select('Gegenstandsart für neuen Eintrag',activeTypes().map(t=>[t.id,t.name]),type,v=>type=v),
    button('Scan übernehmen',task(async()=>{
      const current=selected?tx.items.find(i=>i.id===selected):null;
      if(!current&&tx.items.length>=MAX_ITEMS)throw Error('Zu viele Gegenstände.');
      const item=current??applyDefaultPermissions(makeItem(profile.types.find(t=>t.id===type),nextMovement(tx.mode,tx.items,MODES[tx.mode][1]),profile));
      const key=matchingType(item).fields.serial==='hidden'?'identifier':'serial';
      if(!current)tx.items.push(item);
      try {
        const applied=await scanInto(raw,source,item,key,true);
        if(!applied&&!current)tx.items=tx.items.filter(i=>i!==item);
        if(applied&&dialog.open)dialog.close();
      } catch(error) {
        if(!current)tx.items=tx.items.filter(i=>i!==item);
        throw error;
      }
    }),false));
}
async function imageQR(file) {
  if(file.size>10*1024*1024||!['image/png','image/jpeg','image/webp'].includes(file.type))throw Error('PNG, JPEG oder WebP bis 10 MB wählen.');
  const url=URL.createObjectURL(file);
  try {
    const image=new Image();image.src=url;await image.decode();
    if(image.naturalWidth*image.naturalHeight>32000000)throw Error('Das Bild hat zu viele Pixel.');
    const ratio=Math.min(1,1800/Math.max(image.naturalWidth,image.naturalHeight));
    const cv=el('canvas');cv.width=Math.max(1,Math.round(image.naturalWidth*ratio));cv.height=Math.max(1,Math.round(image.naturalHeight*ratio));
    const ctx=cv.getContext('2d',{willReadFrequently:true});ctx.drawImage(image,0,0,cv.width,cv.height);
    const data=ctx.getImageData(0,0,cv.width,cv.height);
    const result=globalThis.jsQR(data.data,data.width,data.height);
    if(!result)throw Error('Kein lesbarer QR-Code im Bild gefunden.');
    return result.data;
  } finally {URL.revokeObjectURL(url);}
}
async function importCode(raw) {
  if(!feature(profile,'qrImport'))throw Error('QR-Vorgangsimport ist für diese Gliederung deaktiviert.');
  if(typeof raw!=='string'||raw.length>4400||isCapabilityCode(raw))throw Error('Kein zulässiger Vorgangscode.');
  const code=raw.replace(/^[\r\n\t]+|[\r\n\t]+$/g,'');
  if(code.startsWith('KM4:2:P:')&&!feature(profile,'multipart'))throw Error('Mehrteilige Vorgangs-QR-Codes sind für diese Gliederung deaktiviert.');
  const result=await collector.add(code);
  if(result.record)return showImport(result.record);
  importDialog('Erfasst: '+(result.total-result.missing.length)+'/'+result.total+
    '. Fehlende Teile: '+result.missing.join(', ')+'.'+(result.duplicate?' Dieser Teil wurde bereits erfasst.':'')+
    (result.outOfOrder?' Teil außerhalb der Reihenfolge akzeptiert.':''));
}
function importDialog(progress='') {
  let raw='';
  const parse=input=>importCode(input);
  const elements=[el('p','Importierte Angaben müssen vor der Übernahme geprüft werden.')];
  if(feature(profile,'pdfImport'))elements.push(fileField('KeyManager-PDF auswählen','.pdf,application/pdf',async file=>{
    const record=await readKeyManagerPDF(file);collector.clear();showImport(record);
  }));
  if(feature(profile,'qrImport'))elements.push(
    ...(progress?[el('p',progress),button('QR-Teile zurücksetzen',()=>{collector.clear();importDialog();})]:[]),
    fileField('QR-Code aus Bilddatei','image/png,image/jpeg,image/webp',async file=>parse(await imageQR(file))),
    button('Vorgangs-QR mit Kamera',()=>startQR(parse)),
    ...(feature(profile,'mobileQR')?[button('Vorgangs-QR mit Smartphone',task(async()=>{
      const result=await terminal.request({kind:'scan',label:'Vorgangs-QR-Code erfassen'});
      if(result)await parse(result.value);
    }))]:[]),
    field('KM4-Vorgangscode einfügen','',v=>raw=v,{type:'textarea',max:2000}),
    button('Code prüfen',task(()=>parse(raw)),false)
  );
  modal('Vorheriges Protokoll einlesen',...elements);
}
function historicalIssues(item) {
  const type=profile.types.find(type=>type.enabled&&(type.id===item.type||type.name===item.typeName));
  const system=systemMismatch(profile,type,item);
  const permissions=item.permissions.filter(value=>!checkPermission(profile,item,value));
  return [system,permissions.length?'Nicht passende Berechtigungen: '+permissions.join(', ')+'.':''].filter(Boolean).join(' ');
}
function showImport(record) {
  if(record.reissue){
    const summary=record.movements.map(item=>el('li',[MOVEMENTS[item.movement]??item.movement,
      item.typeName,item.label,item.serial,item.identifier].filter(Boolean).join(' · ')));
    const items=el('ul');items.append(...summary);
    modal('Nachträglich erstelltes Übergabeprotokoll',
      el('p',[record.id,printDate(record.date),record.people.person?.name].filter(Boolean).join(' · ')),
      el('p','Dieser Nachtrag ist als Dokumentation importiert. Er kann keinen Bestand buchen und keinen neuen Vorgang befüllen.'),items);
    return;
  }
  const modes=activeModes().filter(([m])=>m!=='issue');
  if(!modes.length)throw Error('Für den Import ist keine passende Vorgangsart aktiviert.');
  let mode=modes[0][0],stock=false,person=false;
  let candidates=importCandidates(record,false),selected=new Set();
  function draw() {
    const available=importCandidates(record,stock);
    const rows=available.map(item=>checkbox([item.typeName,item.label,item.serial,item.identifier,item.system,item.site,item.permissions.join(', '),
      MOVEMENTS[item.movement],item.until?'Geplante Rückgabe '+printDate(item.until):'',item.notes].filter(Boolean).join(' · '),
      selected.has(item.id),checked=>{if(checked)selected.add(item.id);else selected.delete(item.id);}));
    const listing=record.movements.map(i=>el('li',[MOVEMENTS[i.movement],i.typeName,i.label,i.serial,i.identifier,i.condition,
      i.system,i.site,i.permissions.join(', '),i.until?'Geplante Rückgabe '+printDate(i.until):'',i.notes].filter(Boolean).join(' · ')));
    const list=el('ul');list.append(...listing);
    const discrepancies=available.flatMap(item=>{
      const issue=historicalIssues(item);
      return issue?[el('li',[item.typeName,item.label,item.serial].filter(Boolean).join(' · ')+' – '+issue)]:[];
    });
    const discrepancyList=el('ul');discrepancyList.append(...discrepancies);
    modal('Import prüfen',el('p',record.id+' · '+MODES[record.mode][0]+' · '+printDate(record.date)+' · '+record.organization),
      ...(record.reduced?[el('p','Der QR-Datensatz ist reduziert. Vollständige Angaben stehen im PDF.')]:[]),
      el('p','Der Datensatz ist kein Echtheitsnachweis. Ein früheres Dokument kann veraltet sein.'),
      ...(record.organization!==profile.name?[el('p','Quellgliederung und aktives Gliederungsprofil unterscheiden sich. Zuordnungen besonders prüfen.')]:[]),
      details('Dokumentierte Bewegungen ansehen',list),
      ...(discrepancies.length?[el('p','Abweichungen zum aktiven Profil. Die Quelldaten bleiben erhalten. Bitte die Zuordnung für den neuen Vorgang ausdrücklich prüfen.'),discrepancyList]:[]),
      select('Neuen Vorgang auswählen',modes.map(([m,o])=>[m,o.name]),mode,value=>mode=value),
      ...(record.stock!==null?[checkbox('Bestätigten Restbestand des Dokuments als Quelle prüfen',stock,value=>{
        stock=value;candidates=importCandidates(record,stock);selected=new Set();draw();
      })]:[]),
      ...(record.people.person?.name?[checkbox('Personenangaben übernehmen: '+record.people.person.name,person,value=>person=value)]:[]),
      ...(rows.length?[group(button('Alle wählen',()=>{selected=new Set(available.map(i=>i.id));draw();}),button('Auswahl leeren',()=>{selected.clear();draw();})),...rows]:[el('p','Keine Gegenstände für einen Folge-Vorgang verfügbar.')]),
      button('Auswahl übernehmen',task(async()=>{
        if(!selected.size)throw Error('Bitte mindestens einen Gegenstand auswählen.');
        if(stock&&!confirm('Bestätigen, dass die ausgewählte Bestandsgrundlage geprüft und zum heutigen Vorgang passend ist?'))return;
        if(!abandon())return;
        const from=candidates.filter(i=>selected.has(i.id));
        reset(mode,{noSet:true,silent:true});
        tx.ref=record.id;
        tx.items=useItems(from,MODES[mode][1][0],true);
        let electronicRightsRemoved=false;
        for(const item of tx.items)if(binding(profile,item)==='kleverkey'&&item.permissions.length){
          item.permissions=[];electronicRightsRemoved=true;
        }
        if(person) {
          const role=mode==='transfer'?'giver':'person';
          tx.people[role]=clone(record.people.person);tx.signers[role].name=record.people.person.name;
        }
        if(['return','swap','transfer','loss'].includes(mode)) {
          importedStock={candidates:clone(candidates),selected:new Set(selected)};
          refreshStock();
        }
        touch();dialog.close();render();show(electronicRightsRemoved
          ?'Auswahl übernommen. KleverKey-Gruppen des Altprotokolls werden nicht als neue Freigabe übernommen. Bitte die aktuellen Rechte prüfen.'
          :from.some(item=>historicalIssues(item))
          ?'Auswahl übernommen. Abweichende Schließsysteme und Berechtigungen vor der Unterschrift im neuen Vorgang klären.'
          :'Auswahl übernommen. Gegenstandsarten, aktuelle Angaben und erforderliche Unterschriften prüfen.');
      }),false));
  }
  draw();
}
function pdfChoice(title,content,proceed='Fortfahren',alternative='') {
  const box=byId('pdfDecision');
  box.classList.remove('compact-save');box.classList.add('large-dialog');
  return new Promise(resolve=>{
    box.returnValue='';
    dialogLayout(box,title,content,{actions:[group(
      button('Abbrechen',()=>box.close('cancel')),
      ...(alternative?[button(alternative,()=>box.close('alternative'))]:[]),
      button(proceed,()=>box.close('continue'),false)
    )]});
    box.addEventListener('close',()=>resolve(box.returnValue),{once:true});
    box.showModal();
    byId('pdfDecisionTitle').focus({preventScroll:true});
  });
}

async function pdfDecision(title,content) {return await pdfChoice(title,content)==='continue';}

async function createPDF({historical=null,historicalSignatures=null,documentProfile=null,historicalSource=null}={}) {
  const before=revision;
  const signatures=historicalSignatures??Object.fromEntries([...canvases].filter(([,canvas])=>canvas.dataset.ink==='1'));
  if(!historical){
    const {errors,warnings,fields,fieldMessages}=validateTransaction(tx,profile,new Set(Object.keys(signatures)),true,documentPermission);
    if(errors.length){addWarning(errors.join('\n'),fields,fieldMessages);return null;}
    if(warnings.length) {
      const list=el('ul');list.append(...warnings.map(value=>el('li',value)));
      if(!await pdfDecision('Vorgang prüfen',[list]))return null;
    }
  }
  if(before!==revision)return null;
  const currentProfile=clone(documentProfile??profile);
  const record=historical?historicalExportRecord(historical,historicalSource,currentProfile):documentRecord(tx);
  if(!historical)for(const [role,date] of externalDates)if(signatures[role])record.signers[role].date=date;
  const names={return:'Rueckgabe',loss:'Verlust'};
  const operationName=historicalSource&&!historicalSource.roleMode
    ?historicalSource.mode:currentProfile.operations[record.mode].name;
  const name=filenameFor(historical?record:tx,(centralApplied&&operatorState()?.personal.fileName)||currentProfile.pdf.filename,
    operationName===MODES[record.mode][0]?(names[record.mode]??operationName):operationName);
  const policy=qrPolicy(currentProfile),annex=feature(currentProfile,'attachment');
  let mode=policy.mode,matrices=null,omitted=false;
  if(mode!=='none') {
    const build=async()=> (await transactionCodes(record,mode,policy.personal,feature(currentProfile,'multipart')))
      .map(code=>qrMatrix(code,81,'Alphanumeric'));
    try {matrices=await build();}
    catch(error) {
      if(historical&&mode==='full')throw error;
      if(mode!=='compact') {
        const choice=await pdfChoice('Vorgangs-QR ist zu groß',[
          el('p',error.message),el('p',QR_DESCRIPTIONS.compact),
          el('p',annex?'Ohne QR kann der gewählte PDF-Anhang importiert werden.':'Ohne QR und Anhang ist dieses PDF nicht maschinell importierbar.')
        ],'Kompakt versuchen','Ohne Vorgangs-QR');
        if(choice==='continue') {
          mode='compact';
          try {matrices=await build();}catch {}
        } else if(choice==='alternative')omitted=true;
        else return null;
      }
      if(!matrices&&!omitted) {
        const fallback=annex?'Das PDF kann stattdessen über den gewählten Anhang importiert werden.':'Ohne Anhang enthält dieses PDF keinen importierbaren Vorgangsdatensatz.';
        if(!await pdfDecision('PDF ohne Vorgangs-QR erstellen?',[el('p',fallback)]))return null;
        omitted=true;
      }
    }
  }
  if(before!==revision)return null;
  const qrItems=[...record.movements,...(record.stock??[])].filter(item=>currentProfile.pdf.itemQR&&itemQRValue(item));
  for(const item of qrItems) {
    try{qrMatrix(itemQRValue(item),65);}catch{throw Error('Gegenstands-QR für „'+item.typeName+'“ ist zu groß. Kürzere Kennung wählen oder QR-Code für diesen Gegenstand deaktivieren.');}
  }
  if(before!==revision)return null;
  const snapshot={};
  for(const [role,c] of Object.entries(signatures)){
    const copy=el('canvas');copy.width=c.width;copy.height=c.height;copy.getContext('2d').drawImage(c,0,0);snapshot[role]=copy;
  }
  const pages=[];
  const blob=await buildPDF({record,profile:currentProfile,signatures:snapshot,transactionQR:matrices,qrOmitted:omitted,
    qrModeLabel:QR_MODES[mode],qrReduced:mode==='compact',previewPages:pages,reissued:!!historical,historicalSource});
  if(before!==revision)return null;
  const signaturesProof=await Promise.all(Object.entries(snapshot).map(async([role,canvas])=>({
    role,digest:await sha256(new Blob([canvas.toDataURL('image/png')])),
    ...(externalReceipts.has(role)?{receipt:externalReceipts.get(role)}:{})
  })));
  return {record,blob,pages,signaturesProof,filename:name,rev:before,title:'Malteser | '+operationName+' | '+record.people.person.name,
    text:'Anbei das unterschriebene Protokoll zum Schließsystem.\n\nViele Grüße'};
}

function showPDFPreview(result) {
  const box=byId('pdfPreview'),paper=el('div'),pageLabel=el('span'),native=el('a','In PDF-Anzeige öffnen');
  const url=URL.createObjectURL(result.blob);
  let page=0,paintVersion=0,openedNative=false;
  const zoom=button('Vergrößern',()=>{
    const enlarged=paper.classList.toggle('pdf-zoom');
    zoom.textContent=enlarged?'Ganze Seitenbreite':'Vergrößern';
    if(!enlarged)body.scrollLeft=0;
  });
  const previous=button('Vorherige Seite',()=>draw(page-1));
  const next=button('Nächste Seite',()=>draw(page+1));
  pageLabel.setAttribute('role','status');
  paper.className='pdf-paper';
  native.className='button-link';native.href=url;native.target='_blank';native.rel='noopener';
  native.onclick=()=>openedNative=true;
  const actions=group(native,button('PDF speichern',task(async()=>{
    if(result.rev!==revision)return;
    box.close();download(result.blob,result.filename);
  }),false),button('Schließen',()=>box.close()));
  previous.hidden=next.hidden=pageLabel.hidden=result.pages.length===1;
  const navigation=group(previous,pageLabel,next,zoom);
  const body=dialogLayout(box,'PDF-Vorschau',[paper],{navigation:[navigation],actions:[actions],bodyClass:'pdf-preview-body'});
  box.addEventListener('close',()=>{
    paintVersion++;box.replaceChildren();
    // A native viewer may still be opening the URL when the dialog is closed.
    if(openedNative)setTimeout(()=>URL.revokeObjectURL(url),120000);
    else URL.revokeObjectURL(url);
  },{once:true});
  box.showModal();
  byId('pdfPreviewTitle').focus({preventScroll:true});
  draw(0);

  async function draw(index) {
    const paint=++paintVersion;
    page=index;previous.disabled=index===0;next.disabled=index===result.pages.length-1;
    const position='Seite '+(index+1)+' von '+result.pages.length;
    pageLabel.textContent=position;
    paper.replaceChildren(el('p','PDF-Seite wird angezeigt …'));
    body.scrollTop=0;
    try {
      const canvas=await result.pages[index]();
      if(paint!==paintVersion||!box.open)return;
      canvas.setAttribute('aria-label',position+' der PDF-Vorschau');canvas.setAttribute('role','img');
      paper.replaceChildren(canvas);
    } catch {
      if(paint===paintVersion&&box.open)paper.replaceChildren(el('p','Seite konnte nicht dargestellt werden. Öffnen Sie das Dokument in der PDF-Anzeige.'));
    }
  }
}
async function resumeKleverKey(id,automatic=false) {
  if(kkRunning)return;
  const booking=stockProject.booking(id),workspace=stockProject.workspace(),currentProfile=profile;
  if(!workspace||!booking?.intent||booking.intent.transaction!==id||booking.intent.mode!=='production'||bookingClosed(booking))return;
  if(kkMode(profile)!=='production')throw Error('Bitte KleverKey entsperren und den Produktivmodus aktivieren.');
  if(!stockProject.isSaved(id)){await stockProject.ensureWrite();await stockProject.persist();}
  const list=el('ul');list.append(...bookingActions(booking.intent).map(action=>el('li',action)));
  const content=[el('p','Vorgang '+id+' · '+statuses[booking.status]),list];
  if(booking.message)content.push(el('p',booking.message));
  if(workspace!==stockProject.workspace()||currentProfile!==profile||stockProject.booking(id)!==booking)return;
  const attest=async challenge=>{
    const published=automatic&&completion?.result?.record.id===id?completion.result:null;
    let verified=!!published,password='';
    const status=el('p',published?'PDF aus diesem Vorgang. Bitte Inhalt und Unterschriften in der Vorschau prüfen.':'Das ursprüngliche unterschriebene PDF zur Prüfung auswählen.');
    const documentCheck=published?button('Unterschriebenes PDF ansehen',()=>showPDFPreview(published)):
      fileField('Ursprüngliches unterschriebenes PDF auswählen','.pdf,application/pdf',async file=>{
        verified=false;
        if(file.size>64*1024*1024)throw Error('Die PDF-Datei ist zu groß.');
        if(await sha256(file)!==challenge.digest)throw Error('Diese Datei entspricht nicht dem ursprünglich gespeicherten PDF.');
        verified=true;status.textContent='Originaldatei bestätigt. Bitte das PDF lokal öffnen und Inhalt und Unterschriften prüfen.';
      });
    const answer=await pdfChoice('KleverKey-Buchung persönlich freigeben',[
      ...content,el('p','Unterschriftsrollen: '+challenge.roles.map(role=>ROLE_LABELS[booking.intent.operation]?.[role]??({person:'Empfangende Person',giver:'Abgebende Person',official:'Verantwortliche Person'})[role]).join(', ')),
      status,documentCheck,el('p','Mit der Freigabe bestätigen Sie, dass Sie das zugehörige PDF und die Unterschriften geprüft haben.'),
      field('Betreiberpasswort','',value=>password=value,{type:'password'})
    ],'Geprüft und freigeben');
    if(answer!=='continue')return '';
    if(!verified)throw Error('Bitte das ursprüngliche unterschriebene PDF prüfen.');
    if(!password)throw Error('Betreiberpasswort zur Buchungsfreigabe eingeben.');
    return password;
  };
  kkRunning=true;renderTools();renderActions();
  try {
    const next=await runKleverKey(profile,booking,async value=>{stockProject.updateBooking(workspace,id,value);await stockProject.persist();},stockProject.isLost,()=>stockProject.workspace()===workspace&&profile===currentProfile,attest,step=>{const label=executionStage(step);if(label)bookingStage(label);});
    if(workspace!==stockProject.workspace())return;
    if(dialog.open)stockProject.open();
    if(next.status==='success'){
      if(!automatic)bookingResult='KleverKey-Buchung fortgesetzt und bestätigt';
      if(stageInProgress)bookingStage(stageInProgress,'done');
      bookingStage('KleverKey-Ergebnis im Projekt gespeichert','done');
    }else{
      if(stageInProgress)bookingStage(stageInProgress,next.status==='failed'?'error':'open');
      bookingResult='KleverKey · '+statuses[next.status];
    }
    renderActions();
    show('KleverKey · '+statuses[next.status]+(next.message?' · '+next.message:'')+
      (next.synchronization?' · '+next.synchronization:'')+' · Ergebnis in der Bestandsdatei gespeichert.',!bookingClosed(next));
    return next;
  }catch(error){
    if(stageInProgress)bookingStage(stageInProgress,'error');
    bookingResult='Lokaler Stand gespeichert · KleverKey noch offen';
    throw error;
  }finally{kkRunning=false;renderTools();renderActions();}
}
function offerPDF(result,action) {
  const box=byId('pdfDecision');
  box.classList.remove('large-dialog');box.classList.add('compact-save');
  const file=new File([result.blob],result.filename,{type:'application/pdf'});
  const url=URL.createObjectURL(result.blob);
  const link=el('a','PDF herunterladen / öffnen');link.className='button-link';link.href=url;link.download=result.filename;link.target='_blank';link.rel='noopener';
  const actions=[];
  if(navigator.share&&navigator.canShare?.({files:[file]}))actions.push(button('PDF teilen / in Dateien sichern',task(async()=>{try{await navigator.share({files:[file],title:result.title,text:result.text});}catch(e){if(e.name!=='AbortError')show(e.message);}}),false));
  actions.push(link,button('Schließen',()=>box.close()));
  dialogLayout(box,'PDF bereit',[el('p','Das unterschriebene PDF kann separat gespeichert oder geteilt werden.')],{actions:[group(...actions)]});
  box.addEventListener('close',()=>setTimeout(()=>URL.revokeObjectURL(url),120000),{once:true});
  box.showModal();
}
function electronicMovement() {
  return tx.items.some(item=>binding(profile,item)==='kleverkey'&&['issue','return','loss'].includes(movementOf(item)));
}
async function electronicPlan() {
  if(skipElectronic||!electronicMovement())return null;
  if(kkMode(profile)!=='production'){
    const answer=await pdfChoice('Soll dieser Vorgang auch in KleverKey gebucht werden?',[
      el('p','Für die elektronische Buchung ist eine KleverKey-Produktivverbindung erforderlich.')
    ],'Ja','Nein');
    if(answer==='alternative'){skipElectronic=true;return null;}
    if(answer==='continue')show('Bitte KleverKey verbinden, im Hauptfenster den Produktivmodus aktivieren und erneut buchen.');
    return false;
  }
  if(!stockProject.workspace())throw Error('Bitte für die elektronische Buchung eine Bestandsdatei öffnen.');
  bookingStage('KleverKey-Buchung vorbereiten');
  const result=await preflight(profile,tx,kkOptions());
  if(result.candidates){
    const person=tx.people.person.name;
    modal('KleverKey-Benutzer zuordnen',el('p','Mehrere passende Benutzer. Bitte eindeutige Zuordnung auswählen.'),
      ...result.candidates.map(user=>button([user.firstName,user.lastName,'· ID',user.id,user.email||''].join(' '),()=>{
        kkTarget={name:person,id:user.id};dialog.close();void task(()=>finalize())();
      })));
    return false;
  }
  if(result.unknown){
    registrationPrompt(tx.items.find(item=>item.movement==='issue'&&binding(profile,item)==='kleverkey'),result.unknown);
    return false;
  }
  if(result.errors.length)throw Error(result.errors.join('\n'));
  if(result.intent&&(result.intent.old?.implicit||JSON.stringify(result.intent.prior)!==JSON.stringify(result.intent.desired))){
    const changes=el('ul');changes.append(...result.actions.map(action=>el('li',action)));
    if(!await pdfDecision('KleverKey · Änderungen bestätigen',[changes]))return false;
  }
  return result.intent??null;
}

async function finalize(downloadFallback=false) {
  if(generating||kkRunning||issued)return;
  generating=true;bookingResult='';
  const owner=stockProject.workspace(),currentProfile=profile;
  const before=revision;
  const freeze=[form,byId('modes'),byId('toolbar')];
  for(const node of freeze)node.inert=true;
  renderActions();
  try {
    let current=completion?.rev===before?completion:null;
    if(!current){
      bookingStage('Vorgang und Unterschriften prüfen');
      const {errors,fields,fieldMessages}=validateTransaction(tx,profile,new Set([...canvases].filter(([,canvas])=>canvas.dataset.ink==='1').map(([role])=>role)),true,documentPermission);
      if(errors.length){bookingStage('Vorgang und Unterschriften prüfen','error');addWarning(errors.join('\n'),fields,fieldMessages);return;}
      bookingStage('Vorgang und Unterschriften prüfen','done');
    }
    const writable=owner&&!current?.projectSaved?await stockProject.ensureWrite():false;
    if(!current){
      const intent=await electronicPlan();
      if(intent===false||before!==revision)return;
      bookingStage('PDF erstellen');
      const result=await createPDF();
      if(!result||before!==revision||owner!==stockProject.workspace())return;
      bookingStage('PDF erstellen','done');
      if(owner&&!await stockProject.checkBooking(result.record,projectLinks.person,projectLinks.giver,intent?.next?.assigned?intent.next.serial:undefined))return;
      current=completion={rev:before,result,intent,owner};
    }
    if(current.owner!==owner||currentProfile!==profile)throw Error('Bitte die ursprüngliche Bestandsdatei erneut öffnen.');
    if(!current.pdf){
      bookingStage('PDF bereitstellen');
      try {current.pdf=await savePDFFile(downloadFallback?null:pdfDirectory,current.result);current.pdfError=false;
        bookingStage('PDF bereitstellen','done');
        bookingStages.delete('PDF bereitstellen');bookingStage(current.pdf.fallback?'PDF zum Download bereitgestellt':'PDF gespeichert','done');}
      catch(error){current.pdfError=true;throw Error('PDF-Speicherung fehlgeschlagen: '+error.message+' Die Buchung steht noch aus.');}
    }
    if(owner&&!current.projectSaved){
      bookingStage('Projekt aktualisieren und speichern');
      const direct=writable;
      if(!direct&&current.intent)throw Error('Für die elektronische Buchung ist direkter Schreibzugriff auf die Bestandsdatei erforderlich. Das PDF wurde bereits bereitgestellt.');
      if(!current.booked){
        const intent=current.intent;
        const booking=intent?{status:'pending',intent,progress:{},updated:new Date().toISOString(),pdfDigest:await sha256(current.result.blob),
          proof:{recordDigest:await sha256(new Blob([JSON.stringify(current.result.record)])),signatures:current.result.signaturesProof}}:{status:'none'};
        if(!await stockProject.complete(current.result.record,projectLinks.person,projectLinks.giver,booking,true,historyOptions(current.result,currentProfile)))return;
        if(owner.signatureJobs){
          owner.signatureJobs=owner.signatureJobs.filter(job=>job.historical||job.draft.id!==current.result.record.id||job.status!=='signed'||!job.acknowledged);
          stockProject.mark();
        }
        current.booked=true;
      }
      if(direct)await stockProject.persist();
      else {
        await stockProject.saveDirect(()=>{
          current.projectSaved=true;bookingStage('Projekt aktualisieren und speichern','done');
          if(revision===before)void task(()=>finalize())();
        });
        return;
      }
      current.projectSaved=true;bookingStage('Projekt aktualisieren und speichern','done');
    }
    issued=current.result;
    if(portableJobs.some(job=>!job.historical&&job.draft.id===current.result.record.id)){
      for(const job of portableJobs)if(!job.historical&&job.draft.id===current.result.record.id)job.completed=true;
      try{await persistPortableOrders();}catch(error){report(error);}
    }
    dirty=false;
    render();
    const result=current.intent?await resumeKleverKey(issued.record.id,true):null;
    if(!current.intent||result?.status==='success'){
      bookingResult=current.pdf.fallback?'Vorgang abgeschlossen · PDF zum Download bereitgestellt':owner?'Erfolgreich gebucht und gespeichert':'PDF erfolgreich gespeichert';
      if(!current.intent)show(current.pdf.fallback?'Vorgang abgeschlossen. PDF als Download bereitgestellt.':'Vorgang abgeschlossen. PDF gespeichert: '+current.pdf.name);
    }else if(!bookingResult)bookingResult='Lokaler Stand gespeichert · KleverKey noch offen';
  }catch(error){
    if(stageInProgress)bookingStage(stageInProgress,'error');
    if(!bookingResult)bookingResult='Vorgang nicht vollständig abgeschlossen';
    throw error;
  } finally {
    if(stageInProgress)bookingStage(stageInProgress,'open');
    generating=false;renderTools();
    for(const node of freeze)node.inert=false;
    renderActions();
  }
}
const signingDate=(time=Date.now())=>new Date(time).toLocaleDateString('sv-SE');
const draftKey=draft=>JSON.stringify(draft);

function historyOptions(result,currentProfile) {
  const operation=currentProfile.operations[result.record.mode];
  return {operation:clone(operation),roles:[...canvases].filter(([,canvas])=>canvas.dataset.ink==='1').map(([role])=>role)};
}

function supplementHistoricalPDF(row) {
  const snapshot=row.document?.id===row.id&&row.document?row.document:null;
  historicalEditor({
    ...row,...snapshot,person:row.person??row.recipient??stockProject.people().find(person=>person.id===row.personId),
    movements:snapshot?.movements?.length?snapshot.movements:row.movements,
    recipient:row.recipient||stockProject.people().find(person=>person.id===row.personId)
  },stockProject.workspace()?.organization,{
    modal,defaults:record=>historicalDefaults(record,profile,config.personal),invalid:(message,nodes)=>{report(Error(message));flagInputs(nodes.map(node=>node?.matches('label')?node.querySelector('input'):node),()=>message);},proceed:(record,source,roles)=>historicalPDF(row,{record,source,roles})
  });
}

function historicalPDF(row,reconstruction=null) {
  return task(async()=>{
    if(!reconstruction)await loadPortableOrders().catch(()=>{});
    const openDraft=!reconstruction&&row.id&&historicalDrafts().findLast(draft=>draft.originalId===row.id&&!draft.pdfName&&draft.record.organization===(row.document?.organization??row.organization??stockProject.workspace()?.organization));
    if(openDraft){await showHistoricalDraft(openDraft);return;}
    let record;
    if(reconstruction)record=reconstruction.record;
    else {
      try {
        record=checkRecord(clone(row.document));
        const required=row.documentOptions?.roles??Object.entries(profile.operations[record.mode].roles)
          .filter(([,policy])=>policy==='required').map(([role])=>role);
        if(record.reduced||record.id!==row.id||!record.people.person?.name||
          required.some(role=>!record.signers[role]?.name)||!record.contact&&profile.contact)record=null;
      } catch {record=null;}
      if(!record){supplementHistoricalPDF(row);return;}
    }
    if(!reconstruction?.id){
      const person=record.people.person;
      const linked=stockProject.people().find(entry=>entry.id===row.personId);
      if(person&&linked?.name?.trim()===person.name.trim()&&!person.firstName&&!person.lastName){
        if(linked.firstName)person.firstName=linked.firstName;
        if(linked.lastName)person.lastName=linked.lastName;
      }
    }
    const roles=reconstruction?.roles??row.documentOptions?.roles??Object.keys(record.signers)
      .filter(role=>profile.operations[record.mode].roles[role]==='required'||record.signers[role].name);
    const draft=reconstruction?.id?reconstruction:{id:uuid(),record,source:reconstruction?.source??null,
      operation:clone(row.documentOptions?.operation??profile.operations[record.mode]),roles,signatures:{},
      originalId:row.id??''};
    if(!reconstruction)for(const job of stockProject.workspace()?.signatureJobs??[]){
      if(job.historical&&!job.historicalDraftId&&job.draft.id===record.id&&job.status==='signed'&&roles.includes(job.role))
        draft.signatures[job.role]={png:job.png,date:job.signedDate};
    }
    if(!validHistoricalDraft(draft))throw Error('Bitte die Angaben und Unterschriftsrollen des Nachtrags prüfen.');
    await showHistoricalDraft(draft,row);
  })();
}

function historicalLayout(draft) {
  const layout=clone(profile);
  if(draft.source&&!draft.source.roleMode)layout.operations[draft.record.mode].title=draft.source.mode;
  return layout;
}

const historicalDrafts=()=>[...(stockProject.workspace()?.historicalDrafts??[]),...portableDrafts];
const allHistoricalSigned=draft=>draft.roles.every(role=>draft.signatures[role]);
const savedHistoricalDraft=draft=>historicalDrafts().includes(draft);
const historicalReview=(draft,role)=>signingReview(draft.record,
  draft.source?.mode??draft.operation?.name??profile.operations[draft.record.mode].name,role,draft.source);

function registerHistoricalDraft(draft){
  stockProject.requireSignatureProject();
  if(savedHistoricalDraft(draft))return;
  const owner=stockProject.workspace();
  owner.historicalDrafts??=[];
  if(owner.historicalDrafts.length>=500)throw Error('Zu viele gespeicherte Nachträge.');
  owner.historicalDrafts.push(draft);
}

async function persistHistoricalDraft(draft) {
  if(portableDrafts.includes(draft)||!stockProject.encrypted()){
    await loadPortableOrders();
    if(!portableDrafts.includes(draft))portableDrafts.push(draft);
    return persistPortableOrders();
  }
  registerHistoricalDraft(draft);
  return stockProject.signatureCheckpoint();
}

const historicalWrites=new WeakMap();
function saveHistoricalPDF(draft,fallback=false) {
  if(historicalWrites.has(draft))return historicalWrites.get(draft);
  const write=(async()=>{
    if(!allHistoricalSigned(draft))throw Error('Bitte alle historischen Rollen neu unterschreiben.');
    const saved=savedHistoricalDraft(draft),owner=stockProject.workspace();
    if(!draft.pdfName){
      const record=clone(draft.record),canvases={};
      for(const [role,value] of Object.entries(draft.signatures)){
        const image=await signatureImage(value.png),canvas=el('canvas');
        canvas.width=image.naturalWidth;canvas.height=image.naturalHeight;
        canvas.getContext('2d').drawImage(image,0,0);
        canvases[role]=canvas;record.signers[role].date=value.date;
      }
      const result=await createPDF({historical:record,historicalSignatures:canvases,
        documentProfile:historicalLayout(draft),historicalSource:draft.source});
      if(!result)throw Error('PDF-Ausgabe wurde abgebrochen.');
      if(owner!==stockProject.workspace())throw Error('Die Bestandsdatei hat gewechselt.');
      const output=await savePDFFile(fallback?null:pdfDirectory,result);
      draft.pdfName=output.name;draft.pdfDownload=output.fallback;
    }
    if(saved){
      if(owner!==stockProject.workspace())throw Error('Die Bestandsdatei hat gewechselt.');
      await persistHistoricalDraft(draft);
    }
    show(draft.pdfDownload?'Nachträgliches PDF als Download bereitgestellt.':'Nachträgliches PDF gespeichert: '+draft.pdfName);
  })().finally(()=>historicalWrites.delete(draft));
  historicalWrites.set(draft,write);
  return write;
}

async function showHistoricalDraft(draft,row=null) {
  const {record,source,roles}=draft,owner=stockProject.workspace();
  const workflow=el('div');workflow.className='signature-cards historical-signatures';
  const heading=el('p','Ursprünglicher Vorgang '+(record.id||'ohne Nummer')+' · Datum '+(printDate(record.date)||'nicht erfasst'));
  const actions=group();
  const save=task(async(fallback=false)=>{
    if(!allHistoricalSigned(draft)){
      report(Error('Bitte alle historischen Rollen neu unterschreiben.'));
      flagInputs([workflow.querySelector('[data-signature-missing]')]);
      return;
    }
    try {await showWhile(actions,'Nachtrags-PDF wird erstellt und abgelegt …',()=>saveHistoricalPDF(draft,fallback));}
    catch(error){retry.hidden=false;throw error;}
    dialog.close();
  });
  const retry=button('PDF herunterladen',()=>save(true));retry.hidden=true;
  const options=[];
  if(!savedHistoricalDraft(draft)){
    options.push(button('Nachtrag zwischenspeichern',task(async()=>{
      await persistHistoricalDraft(draft);await showHistoricalDraft(draft);
    })));
    if(row&&!source)options.push(button('Fehlende Angaben ergänzen',()=>{
      if(Object.keys(draft.signatures).length&&!confirm('Angaben ergänzen und die bereits erfassten Unterschriften verwerfen?'))return;
      supplementHistoricalPDF(row);
    }));
  }
  if(savedHistoricalDraft(draft)&&!portableDrafts.includes(draft)&&!stockProject.hasHandle())
    options.push(button('Aktualisierte Projektdatei herunterladen',task(()=>offerSignatureProjectDownload())));
  if(draft.pdfName)options.push(el('p','PDF gespeichert: '+draft.pdfName));
  const takeSignature=async(role,png,date,canvas)=>{
    if(owner!==stockProject.workspace()||!canvas.isConnected||draft.pdfName)return;
    const image=await signatureImage(png);
    if(owner!==stockProject.workspace()||!canvas.isConnected)return;
    canvas.getContext('2d').clearRect(0,0,canvas.width,canvas.height);
    canvas.getContext('2d').drawImage(image,0,0);canvas.dataset.ink='1';
    draft.signatures[role]={png,date};
    if(savedHistoricalDraft(draft)){
      await persistHistoricalDraft(draft);
      if(!portableDrafts.includes(draft)&&allHistoricalSigned(draft)){await save();return;}
    }
    await showHistoricalDraft(draft,row);
  };
  for(const role of roles){
    const value=draft.signatures[role],label=historicalRoleLabel(source?.roleMode??record.mode,role);
    const canvas=el('canvas');canvas.className='sig';initSig(canvas);
    if(value){
      const image=await signatureImage(value.png);canvas.getContext('2d').drawImage(image,0,0);canvas.dataset.ink='1';
    }
    const date=el('p',value?'Unterzeichnet am '+printDate(value.date):'Unterschrift ausstehend');
    canvas.addEventListener('keymanager-signature',task(()=>takeSignature(role,canvas.toDataURL('image/png').split(',')[1],signingDate(),canvas)));
    const local=button('Auf diesem Gerät unterschreiben',()=>openPad(canvas));
    if(!value)local.dataset.signatureMissing='';
    const controls=draft.pdfName?[]:[local,button('Mit Mobil-Terminal unterschreiben',task(async()=>{
      const result=await terminal.request({kind:'sign',role,label,review:historicalReview(draft,role)});
      if(result?.role===role)await takeSignature(role,result.png,signingDate(),canvas);
    })),button('Unterschriftslink erstellen',()=>externalSignatureDialog(role,null,{},draft))];
    const card=section(label,el('p',record.signers[role].name),date,canvas,group(...controls));
    card.className='signature-card';workflow.append(card);
  }
  if(owner!==stockProject.workspace())return;
  actions.append(...options,retry);
  const summary=details('Angaben zum Übergabeprotokoll',reviewView(historicalReview(draft,roles[0])));
  summary.open=!!source;
  modal('PDF erneut erstellen',heading,summary,workflow,actions,
    button('PDF speichern',()=>save(),false));
}

const signatureDurationKey='km-signature-duration:'+storageKey;
let portableRevision=0,portableJobs=[],portableDrafts=[],portableLoaded=false;
async function loadPortableOrders(refresh=false){
  if(portableLoaded&&!refresh)return;
  const {revision,data}=await readSignatureVault();
  validatePortableOrders(data);
  portableRevision=revision;
  portableJobs=data.jobs;
  portableDrafts=data.drafts;
  portableLoaded=true;
}
function portableData(jobs=portableJobs,drafts=portableDrafts){
  return {format:'km-signature-orders',version:1,jobs,drafts};
}
async function persistPortableOrders(){
  portableRevision=await saveSignatureVault(portableRevision,portableData());
}
function validatePortableOrders(value){
  const validList=(items,validate)=>Array.isArray(items)&&items.length<=500&&items.every(validate)&&
    new Set(items.map(item=>item.id)).size===items.length;
  const signature=value=>['person','giver','official'].includes(value?.role)&&validDate(value.signedDate)&&
    typeof value.png==='string'&&value.png.length<=240000;
  const jobValid=job=>{
    if(!validSignatureJob(job)||!validSigningReview(job.review)||!Object.hasOwn(MODES,job.draft.mode)||
      job.contentBound&&!/^[a-f0-9]{64}$/.test(job.documentDigest??'')||
      job.status==='signed'&&!signature(job)||job.localSignatures&&
      (!Array.isArray(job.localSignatures)||job.localSignatures.length>3||!job.localSignatures.every(signature)))return false;
    if(job.historical)return true;
    try{checkDraft({format:'keymanager-draft',version:1,tx:job.draft});return true;}catch{return false;}
  };
  if(value?.format!=='km-signature-orders'||value.version!==1||!validList(value.jobs,jobValid)||
    !validList(value.drafts,validHistoricalDraft)||
    value.jobs.some(job=>job.historicalDraftId&&!value.drafts.some(draft=>draft.id===job.historicalDraftId)))
    throw Error('Die Unterschriftsablage enthält ungültige oder unvollständige Aufträge.');
  for(const draft of value.drafts)checkRecord(historicalExportRecord(draft.record,draft.source,profile));
  return value;
}
const portableDigest=(draft,role,historical)=>sha256(new Blob([JSON.stringify([
  draft,role,historical?[historical.record,historical.source,historical.roles]:null
])]));
async function verifyPortableBinding(job){
  if(!job.contentBound)return;
  const draft=historicalDrafts().find(value=>value.id===job.historicalDraftId);
  if(job.historical&&!draft||job.documentDigest!==await portableDigest(job.draft,job.role,draft))
    throw Error('Vorgang und Unterschriftsauftrag stimmen nicht mehr überein. Bitte einen neuen Link erstellen.');
}
function recipientReview(review){
  return review.map(([title,fields,cards,...rest])=>[title,fields,title==='Beteiligte Personen'?
    cards.map(([role,details])=>[role,details.filter(([label])=>label==='Name'||label==='Funktion')]):cards,...rest]);
}
async function createPortableOrder({role,snapshot,links,historical,operationName,hours,before,owner}){
  await loadPortableOrders();
  if(before!==revision||owner!==stockProject.workspace())throw Error('Vorgang oder Bestandsdatei wurde geändert.');
  if(portableJobs.length>=500||historical&&!portableDrafts.includes(historical)&&portableDrafts.length>=500)
    throw Error('Zu viele gespeicherte Unterschriftsaufträge.');
  const draft=historical?{id:historical.id,mode:historical.record.mode,profileId:profile.id}:
    checkDraft({format:'keymanager-draft',version:1,tx:snapshot});
  if([...portableJobs,...(owner?.signatureJobs??[])].some(job=>job.draft.id===draft.id&&job.role===role&&
      ['creating','pending'].includes(job.status)&&job.expires*1000>Date.now()))
    throw Error('Für diese Rolle gibt es bereits einen offenen Auftrag.');
  const review=recipientReview(historical?historicalReview(historical,role):signingReview(documentRecord(draft),operationName,role));
  const rows=review.at(-1)[1];
  const date=rows.find(row=>row[0]==='Datum');
  if(date)date[1]='Wird bei der Übermittlung erfasst';
  else rows.push(['Datum','Wird bei der Übermittlung erfasst']);
  const job=newSignatureJob(hours,draft,links,role,review);
  job.contentBound=true;
  job.documentDigest=await portableDigest(draft,role,historical);
  job.createdAt=Date.now();
  if(historical){
    job.historical=true;job.historicalDraftId=historical.id;
    if(!portableDrafts.includes(historical))portableDrafts.push(historical);
  }else{
    if(owner)job.project={name:owner.name,organization:owner.organization};
    job.localSignatures=[...canvases].filter(([key,canvas])=>key!==role&&canvas.dataset.ink==='1').map(([key,canvas])=>({
      role:key,png:canvas.toDataURL('image/png').split(',')[1],signedDate:externalDates.get(key)??signingDate()
    }));
  }
  portableJobs.push(job);
  try{await persistPortableOrders();}
  catch(error){portableJobs.pop();throw error;}
  await publishSignature(job);
  job.status='pending';
  await persistPortableOrders();
  showSignatureLink(job);
}
async function changePortableOrder(job,action){
  if(!portableJobs.includes(job))throw Error('Auftrag wurde inzwischen geändert. Bitte erneut öffnen.');
  if(action!=='revoke')await verifyPortableBinding(job);
  if(action==='retry'){
    if(job.status!=='creating'||job.expires*1000<=Date.now())throw Error('Auftrag ist abgelaufen.');
    await persistPortableOrders();
    await publishSignature(job);
    job.status='pending';
  }else if(action==='revoke'){
    await signatureClose(job,'revoke');
    job.status='revoked';
    delete job.png;delete job.key;delete job.owner;delete job.recipient;
  }else if(job.status==='pending'){
    try{
      const result=await signatureResult(job);
      if(!result){show('Es ist noch keine Unterschrift eingegangen.');return;}
      job.status='signed';job.png=result.png;job.signedDate=signingDate(result.at);job.receipt=result.receipt;
      const draft=portableDrafts.find(value=>value.id===job.historicalDraftId);
      if(draft&&!draft.pdfName)draft.signatures[job.role]={png:result.png,date:job.signedDate};
    }catch(error){
      if(error.status!==410)throw error;
      job.status='expired';
      delete job.key;delete job.owner;delete job.recipient;
    }
  }
  await persistPortableOrders();
  if(action==='status'&&job.status==='signed'&&!job.acknowledged){
    await signatureClose(job,'ack');
    job.acknowledged=true;
    delete job.key;delete job.owner;delete job.recipient;
    await persistPortableOrders();
  }
}
function signatureTransfer(file=null){
  let password='',repeat='';
  modal(file?'Unterschriftsaufträge importieren':'Unterschriftsaufträge exportieren',
    el('p',file?'Vorhandene Aufträge bleiben erhalten.':'Die Sicherung enthält personenbezogene Angaben und Zugangsdaten zu den Aufträgen. Verwende ein eigenes Passwort und gib es getrennt von der Datei weiter.'),
    field('Exportpasswort',password,value=>password=value,{type:'password'}),
    ...(!file?[field('Passwort wiederholen',repeat,value=>repeat=value,{type:'password'})]:[]),
    button(file?'Aufträge importieren':'Verschlüsselte Auftragsdatei herunterladen',task(async()=>{
      if(!file){
        if(password!==repeat)throw Error('Passwörter stimmen nicht überein.');
        const owner=stockProject.workspace();
        const unique=list=>[...new Map(list.map(value=>[value.id,value])).values()];
        const jobs=unique([...(owner?.signatureJobs??[]),...portableJobs]);
        const drafts=unique([...(owner?.historicalDrafts??[]),...portableDrafts]);
        const data=validatePortableOrders(portableData(jobs,drafts));
        download(jsonBlob(await exportSignatureVault(data,password)),'KeyManager-Unterschriftsauftraege.json');
      }else{
        const data=validatePortableOrders(await importSignatureVault(file,password));
        const jobs=[...portableJobs,...data.jobs.filter(job=>!portableJobs.some(current=>current.id===job.id))];
        const drafts=[...portableDrafts,...data.drafts.filter(draft=>!portableDrafts.some(current=>current.id===draft.id))];
        const merged=validatePortableOrders(portableData(jobs,drafts));
        for(const job of merged.jobs)if(job.contentBound){
          const related=merged.drafts.find(draft=>draft.id===job.historicalDraftId);
          if(job.documentDigest!==await portableDigest(job.draft,job.role,related))
            throw Error('Auftragsinhalt passt nicht zur gespeicherten Freigabe.');
        }
        portableRevision=await saveSignatureVault(portableRevision,merged);
        portableJobs=jobs;portableDrafts=drafts;
      }
      await openPortableOrders();
    }),false));
}
function signaturePasswordDialog(unlock){
  let password='',repeat='';
  modal(unlock?'Unterschriftsablage entsperren':'Unterschriftsablage mit Passwort schützen',
    field('Passwort','',v=>password=v,{type:'password'}),
    ...(!unlock?[field('Passwort wiederholen','',v=>repeat=v,{type:'password'})]:[]),
    button(unlock?'Entsperren':'Passwortschutz speichern',task(async()=>{
      if(unlock) await unlockSignatureVault(password);
      else {
        if(password!==repeat)throw Error('Passwörter stimmen nicht überein.');
        portableRevision=await protectSignatureVault(portableRevision,portableData(),password);
      }
      password=repeat='';
      await openPortableOrders();
    }),false));
}
async function openPortableOrders(){
  try{await showWhile(byId('workspace-load'),'Unterschriftsaufträge werden geladen …',()=>loadPortableOrders(true));}
  catch(error){if(error.vaultLocked){signaturePasswordDialog(true);return;}throw error;}
  const owner=stockProject.workspace();
  const labels={creating:'Erstellung ausstehend',pending:'Ausstehend',signed:'Unterschrieben',expired:'Abgelaufen',revoked:'Widerrufen'};
  const active=job=>['creating','pending'].includes(job.status)&&job.expires*1000>Date.now();
  const obsolete=job=>['expired','revoked'].includes(job.status)||['creating','pending'].includes(job.status)&&!active(job);
  const actions=group(button('Passwortschutz',()=>signaturePasswordDialog(false)),button('Aufträge exportieren',()=>signatureTransfer()),
    fileField('Aufträge importieren','.json,application/json',async file=>signatureTransfer(file)),
    button('Abgelaufene Aufträge entfernen',task(async()=>{
      if(!confirm('Abgelaufene und widerrufene Aufträge aus der lokalen Ablage entfernen?'))return;
      portableJobs=portableJobs.filter(job=>!obsolete(job));
      await persistPortableOrders();await openPortableOrders();
    })));
  const jobs=portableJobs.map(job=>{
    const draft=portableDrafts.find(value=>value.id===job.historicalDraftId);
    const person=draft?.record.people.person?.name??job.draft.people?.person?.name;
    const created=job.createdAt??(job.expires-job.hours*3600)*1000;
    const number=draft?.record.id??job.draft.id;
    const node=section([person,number,MODES[job.draft.mode]?.[0],historicalRoleLabel(draft?.source?.roleMode??job.draft.mode,job.role)].filter(Boolean).join(' · '),
      el('p',(job.completed?'Abgeschlossen':labels[obsolete(job)&&activeStatus(job)?'expired':job.status])+
        ' · Erstellt '+printDateTime(created)+' · Gültig bis '+printDateTime(job.expires*1000)));
    const act=(action)=>task(async()=>{
      await changePortableOrder(job,action);
      if(action==='retry')showSignatureLink(job);
      else await openPortableOrders();
    });
    if(!job.completed)node.append(button(draft?'Nachtrag öffnen':'Vorgang öffnen',task(()=>restoreSignatureDraft(job))));
    if(job.status==='creating'&&active(job))node.append(button('Linkerstellung fortsetzen',act('retry')));
    if(job.status==='pending'&&active(job))node.append(button('Link anzeigen und kopieren',()=>showSignatureLink(job)));
    if(job.status==='pending'||job.status==='signed'&&!job.acknowledged)
      node.append(button('Status prüfen und Unterschrift übernehmen',act('status')));
    if(active(job))node.append(button('Link widerrufen',act('revoke')));
    if(!job.completed&&job.status==='signed')node.append(button(draft?'Nachtrag zur PDF-Ablage öffnen':'Zum Vorgangsabschluss',task(()=>restoreSignatureDraft(job))));
    return node;
  });
  const unlinked=portableDrafts.filter(draft=>!portableJobs.some(job=>job.historicalDraftId===draft.id))
    .map(draft=>section('Nachtrag · '+(draft.record.id||'ohne Nummer'),button('Nachtrag öffnen',task(()=>showHistoricalDraft(draft)))));
  modal('Offene Unterschriften',actions,jobs.length||unlinked.length?searchableList('Unterschriftsaufträge suchen',[...jobs,...unlinked]):el('p','Keine unabhängigen Aufträge gespeichert.'),
    ...(owner?.signatureJobs?.length?[signatureJobsPanel()]:[]));
}
const activeStatus=job=>['creating','pending'].includes(job.status);

function showSignatureLink(job) {
  const link=signatureURL(job),fieldNode=field('Unterschriftslink',link,()=>{});
  const input=fieldNode.querySelector('input');input.readOnly=true;
  const message=el('p','Gültig bis '+printDateTime(job.expires*1000)+'.');
  modal('Unterschriftslink',message,fieldNode,button('Link kopieren',async()=>{
    try {await navigator.clipboard.writeText(link);message.textContent='Link kopiert.';}
    catch {input.focus();input.select();}
  },false),...(navigator.share?[button('Link teilen',task(async()=>{
    try{await navigator.share({title:'Unterschriftsauftrag',url:link});}
    catch(error){if(error.name!=='AbortError')throw error;}
  }))]:[]));
}

async function offerSignatureProjectDownload(job=null,receipt=null) {
  const snapshot=await stockProject.signatureDownload(),owner=stockProject.workspace();
  const confirmDownload=button(job?'Projektdatei gespeichert – Link anzeigen':'Speicherung bestätigen und Serverkopie entfernen',task(async()=>{
    if(owner!==stockProject.workspace()||!snapshot.current())
      throw Error('Der Projektstand wurde geändert. Bitte den Download erneut vorbereiten.');
    if(job){
      if(job.status!=='pending'||job.expires*1000<=Date.now())throw Error('Der Link ist nicht mehr offen.');
      showSignatureLink(job);
    } else if(receipt){
      await acknowledgeSignature(receipt,owner);
      stockProject.open();
    }
  }),false);
  confirmDownload.disabled=true;
  const explanation=el('p',job
    ?'Der Auftrag ist verschlüsselt im Browser gesichert. Lade die aktualisierte Projektdatei herunter und bestätige erst nach der Ablage in „Dateien“, dass sie gespeichert ist.'
    :receipt?'Lade die Projektdatei mit der übernommenen Unterschrift herunter. Sobald sie in „Dateien“ gespeichert ist, kannst du die Serverkopie entfernen.'
      :'Lade die verschlüsselte Projektdatei herunter. Verwende diese Datei beim nächsten Öffnen des Arbeitsbereichs.');
  const saveFile=button('Verschlüsselte Projektdatei herunterladen',task(()=>{
    if(!snapshot.current())throw Error('Der Projektstand wurde geändert. Bitte den Download erneut vorbereiten.');
    download(snapshot.data,snapshot.name);
    confirmDownload.disabled=false;
  }),false);
  modal('Verschlüsselte Projektdatei sichern',explanation,group(saveFile,...(job||receipt?[confirmDownload]:[])));
}

async function releaseSignatureLink(job,checkpoint){
  if(job.status!=='pending'||job.expires*1000<=Date.now())throw Error('Der Link ist abgelaufen oder nicht mehr offen.');
  const result=checkpoint??await stockProject.signatureCheckpoint();
  if(result.direct)showSignatureLink(job);
  else await offerSignatureProjectDownload(job);
}

async function chooseExternalSignature(role) {
  if(!await readyToSign(role))return;
  externalSignatureDialog(role,clone(tx),clone(projectLinks),false,profile.operations[tx.mode].name);
}

function externalSignatureDialog(role,snapshot,links,historical,operationName){
  const owner=stockProject.workspace(),before=revision;
  let hours=24;
  try {hours=operatorState()?.personal.linkHours??([24,48,72].includes(Number(localStorage.getItem(signatureDurationKey)))?Number(localStorage.getItem(signatureDurationKey)):24);}catch{}
  let projectCopy=false;
  const create=button('Link erstellen und Auftrag speichern',task(async()=>{
    if(create.disabled)return;
    create.disabled=true;
    try{
        try{localStorage.setItem(signatureDurationKey,String(hours));}catch{}
        if(!projectCopy){
          await createPortableOrder({role,snapshot,links,historical,operationName,hours,before,owner});
          return;
        }
        stockProject.requireSignatureProject();
        if(before!==revision||owner!==stockProject.workspace())throw Error('Vorgang oder Bestandsdatei wurde geändert.');
        const jobs=owner.signatureJobs??=[];
        const draft=historical?{id:historical.id,mode:historical.record.mode,profileId:profile.id}:
          checkDraft({format:'keymanager-draft',version:1,tx:snapshot});
        if(jobs.length>=500)throw Error('Zu viele gespeicherte Unterschriftsaufträge.');
        await loadPortableOrders().catch(()=>{});
        if([...jobs,...portableJobs].some(job=>job.draft.id===draft.id&&job.role===role&&['creating','pending'].includes(job.status)&&job.expires*1000>Date.now()))throw Error('Für diese Rolle gibt es bereits einen offenen Auftrag. Bitte in „Offene Unterschriften“ zuerst widerrufen oder übernehmen.');
        const review=recipientReview(historical?historicalReview(historical,role):signingReview(documentRecord(draft),operationName,role));
        const signatureFields=review.at(-1)[1];
        const date=signatureFields.find(row=>row[0]==='Datum');
        if(date)date[1]='Wird bei der Übermittlung erfasst';
        else signatureFields.push(['Datum','Wird bei der Übermittlung erfasst']);
        const job=newSignatureJob(hours,draft,links,role,review);
        job.contentBound=true;
        job.documentDigest=await portableDigest(draft,role,historical);
        if(historical){
          job.historical=true;job.historicalDraftId=historical.id;
          registerHistoricalDraft(historical);
        }
        jobs.push(job);stockProject.mark();
        await stockProject.signatureCheckpoint();
        await publishSignature(job);
        if(owner!==stockProject.workspace())throw Error('Die Bestandsdatei hat gewechselt.');
        job.status='pending';
        await releaseSignatureLink(job,await stockProject.signatureCheckpoint());
    }finally{create.disabled=false;}
  }),false);
  modal('Unterschriftslink erstellen',select('Gültigkeit',[[24,'24 Stunden'],[48,'48 Stunden'],[72,'72 Stunden']],hours,value=>hours=Number(value)),
    el('p','Aufträge bleiben verschlüsselt in diesem Browser. Sichere sie bei Bedarf über Werkzeuge → Offene Unterschriften.'), 
    ...(stockProject.encrypted()&&!portableDrafts.includes(historical)?[checkbox('Auftrag in der verschlüsselten Projektdatei verwalten',false,value=>{projectCopy=value;})]:[]),
    create);
}

async function acknowledgeSignature(job,owner=stockProject.workspace()){
  if(owner!==stockProject.workspace()||!owner?.signatureJobs?.includes(job)||job.status!=='signed')
    throw Error('Die Bestandsdatei oder der Unterschriftsauftrag hat gewechselt.');
  if(job.acknowledged)return;
  await signatureClose(job,'ack');
  if(owner!==stockProject.workspace())throw Error('Die Bestandsdatei hat gewechselt.');
  job.acknowledged=true;
  delete job.key;delete job.owner;delete job.recipient;
  await stockProject.signatureCheckpoint();
}

async function updateSignatureJob(job,action) {
  await verifyPortableBinding(job);
  stockProject.requireSignatureProject();
  const owner=stockProject.workspace();
  if(!owner?.signatureJobs?.includes(job))throw Error('Die Bestandsdatei hat gewechselt.');
  const historical=job.historicalDraftId?historicalDrafts().find(draft=>draft.id===job.historicalDraftId):null;
  if(job.historicalDraftId&&!historical)throw Error('Der gespeicherte Nachtrag fehlt.');
  if(action==='retry'){
    if(job.expires*1000<=Date.now())job.status='expired';
    else {
      await stockProject.signatureCheckpoint();
      await publishSignature(job);
      if(owner!==stockProject.workspace())throw Error('Die Bestandsdatei hat gewechselt.');
      job.status='pending';
    }
  } else if(action==='revoke') {
    await signatureClose(job,'revoke');
    if(owner!==stockProject.workspace())throw Error('Die Bestandsdatei hat gewechselt.');
    job.status='revoked';
    delete job.png;delete job.key;delete job.owner;delete job.recipient;
  } else if(job.status==='pending') {
    try {
      const result=await signatureResult(job);
      if(owner!==stockProject.workspace())throw Error('Die Bestandsdatei hat gewechselt.');
      if(!result)return;
      job.status='signed';job.png=result.png;job.signedDate=signingDate(result.at);job.receipt=result.receipt;
      if(historical&&!historical.pdfName)historical.signatures[job.role]={png:result.png,date:job.signedDate};
    } catch(error){
      if(error.status!==410)throw error;
      job.status='expired';
      delete job.key;delete job.owner;delete job.recipient;
      show('Auftrag abgelaufen oder vom Hoster bereinigt. Der Vorgang kann für einen neuen Link geöffnet werden.');
    }
  }
  if(owner!==stockProject.workspace())throw Error('Die Bestandsdatei hat gewechselt.');
  const checkpoint=await stockProject.signatureCheckpoint();
  if(job.status==='signed'&&!job.acknowledged&&checkpoint.direct)await acknowledgeSignature(job,owner);
  if(historical&&action==='status'&&!historical.pdfName&&allHistoricalSigned(historical)){
    try {await saveHistoricalPDF(historical);}
    catch(error){throw Error('Alle Unterschriften sind gespeichert. PDF-Ablage fehlgeschlagen: '+error.message);}
  }
}

async function restoreSignatureDraft(job) {
  await verifyPortableBinding(job);
  if(job.completed)throw Error('Dieser Vorgang ist bereits abgeschlossen.');
  if(job.historicalDraftId){
    const draft=historicalDrafts().find(value=>value.id===job.historicalDraftId);
    if(!draft)throw Error('Der gespeicherte Nachtrag fehlt.');
    await showHistoricalDraft(draft);
    return;
  }
  const source=checkDraft({format:'keymanager-draft',version:1,tx:clone(job.draft)});
  if(source.profileId!==profile.id||!profile.operations[source.mode]?.enabled)throw Error('Bitte das passende Gliederungsprofil und die Vorgangsart aktivieren.');
  const owner=stockProject.workspace();
  if(job.project&&(job.project.name!==owner?.name||job.project.organization!==owner?.organization))
    throw Error('Bitte das zum Auftrag gehörige Projekt öffnen.');
  const historical=owner?.records.find(record=>record.id===source.id);
  if(job.historical){
    if(!historical?.document)throw Error('Historischer Vorgang fehlt.');
    historicalPDF(historical);return;
  }
  if(historical)throw Error('Dieser Vorgang ist bereits gebucht.');
  const key=draftKey(source),same=!issued&&draftKey(tx)===key;
  if(!same&&!abandon('Gespeicherten Unterschriftsstand öffnen und den aktuellen Formularstand ersetzen?'))return;
  const signed=[...(owner?.signatureJobs??[]),...portableJobs].filter(value=>!value.historical&&value.status==='signed'&&draftKey(value.draft)===key);
  await Promise.all(signed.map(verifyPortableBinding));
  const local=(job.localSignatures??[]).filter(value=>!signed.some(remote=>remote.role===value.role));
  const images=await Promise.all([...local,...signed].map(async value=>[value,await signatureImage(value.png)]));
  if(owner!==stockProject.workspace())throw Error('Die Bestandsdatei hat gewechselt.');
  if(!same){
    touch();tx=source;projectLinks=clone(job.links);importedStock=null;kkTarget=null;skipElectronic=false;setId='';
    render();
  }
  for(const [value,image] of images){
    const canvas=canvases.get(value.role);
    if(!canvas)continue;
    clearSig(canvas);canvas.getContext('2d').drawImage(image,0,0);canvas.dataset.ink='1';
    externalDates.set(value.role,value.signedDate);if(value.receipt)externalReceipts.set(value.role,value.receipt);
  }
  signatureChanged();
  dialog.close();show(images.length?'Vorgang mit übernommenen Unterschriften geöffnet.':'Vorgang geöffnet. Unterschriftsaufträge sind weiterhin in der Bestandsverwaltung sichtbar.');
}

function signatureJobsPanel() {
  const container=section('Offene Unterschriften'),entries=[];
  const jobs=stockProject.workspace()?.signatureJobs??[];
  if(!jobs.length&&!historicalDrafts().length)container.append(el('p','Keine Unterschriftsaufträge gespeichert.'));
  else container.append(button('Aktualisierte Projektdatei herunterladen',task(()=>offerSignatureProjectDownload())));
  for(const draft of historicalDrafts()){
    entries.push(section('Nachträgliches Übergabeprotokoll · '+(draft.record.id||'ohne Nummer'),
      el('p',draft.pdfName?'PDF gespeichert: '+draft.pdfName:Object.keys(draft.signatures).length+' von '+draft.roles.length+' Unterschriften'),
      button('Nachtrag öffnen',task(()=>showHistoricalDraft(draft)))));
  }
  const labels={creating:'Erstellung ausstehend',pending:'Ausstehend',signed:'Unterschrieben',expired:'Abgelaufen',revoked:'Widerrufen'};
  const refresh=(job,action)=>task(async()=>{
    await updateSignatureJob(job,action);
    if(action==='retry'&&job.status==='pending'){await releaseSignatureLink(job);return;}
    stockProject.open();
  });
  for(const job of jobs){
    const visibleStatus=job.status==='pending'&&job.expires*1000<=Date.now()?'expired':job.status;
    const related=historicalDrafts().find(value=>value.id===job.historicalDraftId);
    const node=section((related?related.record.id||'Nachtrag ohne Nummer':job.draft.id)+' · '+historicalRoleLabel(related?.source?.roleMode??job.draft.mode,job.role),
      el('p',labels[visibleStatus]+' · '+printDateTime(job.expires*1000)));
    node.append(button('Vorgang öffnen',task(()=>restoreSignatureDraft(job))));
    if(job.status==='creating')node.append(button('Linkerstellung fortsetzen',refresh(job,'retry')));
    if(job.status==='pending'){
      node.append(button('Status prüfen und Unterschrift übernehmen',refresh(job,'status')));
      if(visibleStatus==='pending')node.append(button('Link anzeigen',task(()=>releaseSignatureLink(job))));
    }
    if(['creating','pending'].includes(job.status))node.append(button('Link widerrufen',refresh(job,'revoke')));
    if(job.status==='signed'&&!job.acknowledged)node.append(button('Übernahme abschließen',task(async()=>{
      await updateSignatureJob(job,'status');
      if(!job.acknowledged){await offerSignatureProjectDownload(null,job);return;}
      stockProject.open();
    })));
    if(job.status==='signed'&&related&&!related.pdfName&&allHistoricalSigned(related))
      node.append(button('PDF-Ablage erneut versuchen',refresh(job,'status')));
    node.dataset.search=[node.textContent,job.draft.people?.person?.name].filter(Boolean).join(' ');entries.push(node);
  }
  if(entries.length)container.append(searchableList('Projektaufträge suchen',entries));
  return container;
}
function openMail({title,text}) {
  if(confirm('PDF wurde zum Download bereitgestellt. E-Mail öffnen? Bitte das PDF manuell anhängen.')) {
    location.href='mailto:'+encodeURIComponent(config.personal.mail)+'?subject='+encodeURIComponent(title)+'&body='+encodeURIComponent(text+'\n\nBitte das erstellte PDF anhängen.');
  }
}
function openTools() {
  const features=profile.features,actions=[button('Bestandsverwaltung',stockProject.open),
    button('Offene Unterschriften',task(openPortableOrders))];
  if(feature(profile,'qrImport')||feature(profile,'pdfImport'))actions.push(button('Protokoll importieren',()=>importDialog()));
  if(feature(profile,'draftExport')&&!issued)actions.push(button('Entwurf lokal speichern',task(async()=>{
    if(!confirm('Diese Datei enthält möglicherweise personenbezogene Angaben. Entwurf ohne Unterschriften exportieren?'))return;
    const draft={format:'keymanager-draft',version:1,tx:clone(tx)};
    draft.tx.stockConfirmed=false;
    if(importedStock)draft.tx.stockBasis={candidates:clone(importedStock.candidates),selected:[...importedStock.selected]};
    checkDraft(draft);download(jsonBlob(draft),tx.id+'-Entwurf.json');
  })));
  if(feature(profile,'draftImport'))actions.push(fileField('Entwurf fortsetzen','.json,application/json',async file=>{
    const recovered=checkDraft(await readJSON(file,MAX_RECORD));
    if(recovered.profileId!==profile.id||!profile.operations[recovered.mode]?.enabled)throw Error('Das passende Gliederungsprofil und die Vorgangsart müssen aktiv sein.');
    if(!confirm('Entwurf '+recovered.id+' öffnen? Der Inhalt muss erneut geprüft und unterschrieben werden.')||!abandon())return;
    recovered.stockConfirmed=false;
    const basis=recovered.stockBasis;
    delete recovered.stockBasis;
    projectLinks={};kkTarget=null;tx=recovered;importedStock=basis?{candidates:basis.candidates,selected:new Set(basis.selected)}:null;
    issued=null;dirty=true;revision++;setId='';dialog.close();refreshStock();render();
    show('Entwurf geöffnet. Bitte Angaben prüfen und neu unterschreiben.');
  }));
  if(features.csv)actions.push(button('CSV exportieren',task(async()=>{
    if(!tx.items.length)throw Error('Keine Gegenstände für den Export vorhanden.');
    if(confirm('Die CSV kann personenbezogene Daten enthalten. Jetzt exportieren?')) download(new Blob([makeCSV(tx,profile.csv)],{type:'text/csv;charset=utf-8'}),tx.id+'.csv');
  })));
  if(features.ics)actions.push(button('Rückgabetermine als ICS',task(async()=>download(new Blob([makeICS(tx)],{type:'text/calendar;charset=utf-8'}),tx.id+'.ics'))));
  if(features.labels)actions.push(button('QR-Etiketten',labelsDialog));
  if(feature(profile,'hashVerify'))actions.push(button('Dokumentintegrität prüfen',hashDialog));
  modal('Werkzeuge',...actions);
}
function labelsDialog() {
  let width=38,height=38,caption=true;
  const list=field('Kennung und optionale Bezeichnung je Zeile (durch Tabulator getrennt)','',()=>{},{type:'textarea',max:60000});
  const input=list.querySelector('textarea');
  input.value=labelData(tx.items).map(i=>i.value.replace(/[\t\r\n]/g,' ')+'\t'+i.label.replace(/[\t\r\n]/g,' ')).join('\n');
  modal('QR-Etiketten',el('p','Nur Kennungen und Bezeichnungen von Schließmedien verwenden.'),
    grid(field('Breite in mm',width,v=>width=Number(v),{type:'number'}),field('Höhe in mm',height,v=>height=Number(v),{type:'number'}),
      checkbox('Bezeichnung drucken',caption,v=>caption=v)),list,button('Etiketten-PDF herunterladen',task(async()=>{
      const entries=input.value.split(/\r?\n/).filter(v=>v.trim()).map(line=>{
        const [value,label='']=line.split('\t');
        if(value.trim().startsWith(QR_PREFIX))throw Error('Das Präfix KM4: ist für Vorgangscodes reserviert.');
        return {value:value.trim(),label:label.trim()};
      });
      download(buildLabels(entries,{width,height,caption}),'KeyManager-Etiketten.pdf');
    }),false));
}
function hashDialog() {
  let file=null,expected='';
  const result=el('p');result.setAttribute('role','status');
  modal('Dokumentintegrität prüfen',
    el('p','Ein SHA-256-Prüfwert ist keine qualifizierte elektronische Signatur. Er bestätigt weder Identität noch Erstellungszeit. Verwenden Sie einen vertrauenswürdigen Referenzwert.'),
    fileField('PDF wählen','.pdf,application/pdf',value=>{file=value;result.textContent='PDF gewählt: '+file.name;}),
    field('Bekannter SHA-256-Prüfwert','',v=>expected=v,{max:160}),
    fileField('SHA-256-Begleitdatei laden','.sha256,.txt',async value=>{
      if(value.size>2000)throw Error('Prüfwertdatei ist zu groß.');expected=referenceHash(await value.text());result.textContent='Referenzwert geladen.';
    }),
    button('Prüfen',async()=>{try{
      const reference=referenceHash(expected),actual=await sha256(file);
      result.textContent=reference===actual?'Die Prüfsummen stimmen überein.':'Die Prüfsummen unterscheiden sich.';
    }catch(error){result.textContent=error.message;}},false),result);
}
function registerPWA() {
  if(!('serviceWorker' in navigator))return;
  navigator.serviceWorker.addEventListener('message',event=>{if(event.data==='update-blocked')show('Bitte andere KeyManager-Fenster schließen und die Aktualisierung erneut starten.');});
  navigator.serviceWorker.register('./sw.js',{scope:'./',updateViaCache:'none'}).then(reg=>{
    function offer() {
      if(byId('kmUpdate'))return;
      const control=button('Anwendung aktualisieren',()=>{
        if(terminal.connected()||terminal.busy()||dirty||stockProject.dirty()||generating||kkRunning||document.querySelector('dialog[open]')) {show('Bitte Vorgang abschließen und Terminal trennen.');return;}
        if(!reg.waiting){location.reload();return;}
        navigator.serviceWorker.addEventListener('controllerchange',()=>location.reload(),{once:true});
        reg.waiting.postMessage('activate');
      });
      control.id='kmUpdate';byId('toolbar').append(control);
    }
    if(reg.waiting)offer();
    reg.addEventListener('updatefound',()=>reg.installing?.addEventListener('statechange',()=>{
      if(reg.waiting&&navigator.serviceWorker.controller)offer();
    }));
    const check=()=>{if(navigator.onLine)reg.update().catch(()=>{});};
    addEventListener('online',check);
    document.addEventListener('visibilitychange',()=>{if(!document.hidden)check();});
  }).catch(()=>report(Error('Offlineinstallation konnte nicht vorbereitet werden.')));
}
function signatureChanged(event) {
  if(event){for(const [role,canvas] of canvases)if(canvas===event.target){externalDates.delete(role);externalReceipts.delete(role);}}
  revision++;
  form.dataset.revision=String(revision);
  issued=null;completion=null;
  dirty=true;
}
form.addEventListener('keymanager-signature',signatureChanged);
form.addEventListener('submit',event=>event.preventDefault());
async function startWorkspace() {
  let migrated=false,migrationSource='';
  try {
    let legacy=false;
    const hasLegacy=localStorage.getItem('km-org')!==null||localStorage.getItem('malteser-settings-v23')!==null;
    if(localStorage.getItem(storageKey)===null&&hasLegacy) {
      const folder=new URL('./',location.href);
      legacy=folder.pathname==='/schluesselverwaltung/';
      if(!legacy&&'caches' in window) {
        const previous=await caches.match(new URL('index.html',folder),{cacheName:'keymanager-3.0'}).catch(()=>null);
        legacy=!!previous;
      }
    }
    const result=loadConfig(localStorage,storageKey,legacy);
    config=result.config;setup=result.setup;migrated=!!result.migrated;migrationSource=result.source??'';
    if(migrated) {
      try {localStorage.setItem(storageKey,JSON.stringify(config));}
      catch {storageError='Bisherige Einstellungen wurden geladen. Die lokale Speicherung ist fehlgeschlagen.';}
    }
  } catch {
    config=migrate(null,null,false);
    storageError='Gespeicherte Einstellungen konnten nicht gelesen werden. Sie wurden beibehalten. Bitte Einstellungen prüfen oder eine gültige Sicherung importieren.';
  }
  deviceConfig=clone(config);
  loadProfile('issue');
  if(navigator.onLine!==false)void accountStatus().then(result=>{
    if(result.settings&&!applyCentral(result.settings)&&result.settings.shared&&!dirty)show('Servereinstellungen sind verfügbar. Bitte über das Serverkonto laden.');
  }).catch(()=>{});
  document.addEventListener('km-account-state',event=>{
    if(!event.detail&&profile&&kkStatus(profile)!=='Gesperrt'){blockedKleverKey=true;lockKleverKey();}
    if(profile&&tx)renderTools();
    const versionLine=byId('app-version');
    const versionText='Version '+VERSION;
    if(event.detail?.role==='admin'){
      const updateLink=button(versionText,()=>settings(false,11));
      updateLink.classList.add('km-version-link');
      updateLink.setAttribute('aria-label',versionText+' – Updates & Wiederherstellung öffnen');
      versionLine.replaceChildren(updateLink);
      void automaticUpdateNotice(byId('workspace-load'),changes=>settings(false,11,changes));
    }else{
      versionLine.textContent=versionText;
      document.querySelector('.km-update-notice')?.remove();
    }
  });
  setInterval(()=>{
    if(kkMode(profile)==='production'&&!kkRunning&&!generating&&navigator.onLine!==false)
      void accountStatus().catch(()=>{});
  },30000);
  try {pdfDirectory=await remembered('pdf-directory');}catch {}
  if(storageError)report(Error(storageError));
  else if(migrated)show('Einstellungen aus '+migrationSource+' übernommen · '+config.profiles.length+' Gliederungsprofile. Originalschlüssel bleiben als Sicherung erhalten.');
  if(setup)settings(true);
  registerPWA();
  addEventListener('beforeunload',event=>{
    if(stockProject.dirty()||dirty||terminal.connected()||terminal.busy()){event.preventDefault();event.returnValue='';}
  });
}
if(isMobile) {
  mobileTerminal(hash).then(valid=>{
    if(!valid){history.replaceState(null,'',location.pathname);location.reload();}
  });
} else startWorkspace();
