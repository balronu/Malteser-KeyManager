import {recoveryKey,readRecovery,writeRecovery,validRecoveryId,validRecoveryVersion} from './signature-recovery.mjs';
import {validHistoricalDraft} from './historical-document.mjs';
import {validSignatureJob} from './external-signatures.mjs';
import {bookingClosed,statuses,serial as kkSerial} from './kk-plan.mjs';
import {encryptProject,decryptProject,importProjectKey,xlsx} from './project-files.mjs';
import {el,button,field,select,checkbox,group,section,download,fileField,multi,updateList,details,printDate,printDateTime,notice,animateTabs,confirmCritical,searchField,searchMatch,searchableList,showWhile} from './ui.mjs';
import {readKeyManagerPDF,csvCell} from './formats.mjs';
import {checkRecord,systemsFor,matchingSystem,permitted,kleverKey,serialError,makeItem,ITEM_FIELDS,MODES} from './model-core.mjs';
const norm=s=>String(s??'').trim().toLowerCase();
const copy=x=>JSON.parse(JSON.stringify(x));
const modeLabel=m=>MODES[m]?.[0]||({correction:'Bestandskorrektur'})[m]||'Unbekannter Vorgang';
const dateLabel=printDate;
const personMatches=(project,p)=>{const ids=['arno','employee'];const compatible=q=>ids.every(k=>!p[k]||!q[k]||norm(p[k])===norm(q[k]));const strong=project.people.filter(q=>compatible(q)&&ids.some(k=>p[k]&&q[k]&&norm(p[k])===norm(q[k])));return strong.length?strong:project.people.filter(q=>compatible(q)&&norm(p.name)===norm(q.name));};
export function matchPerson(project,p,id){const matches=id?project.people.filter(q=>q.id===id):personMatches(project,p);if(matches.length!==1)throw Error('Person nicht eindeutig: '+p.name);return matches[0];}
function importDialog(title,build){return new Promise(resolve=>{const d=el('dialog');d.className='compact-save import-choice';d.setAttribute('aria-label',title);const h=el('div');h.className='dialog-head';h.append(el('h2',title));const b=el('div');b.className='dialog-body';const f=el('div');f.className='dialog-foot';let result=null;const choose=v=>{result=v;d.close();};d.append(h,b,f);build(b,f,choose);d.addEventListener('close',()=>{d.remove();resolve(result);},{once:true});document.body.append(d);try{d.showModal();}catch{d.remove();resolve(null);}});}
const searchNorm=s=>norm(s).normalize('NFD').replace(/\p{M}/gu,'').replace(/ß/g,'ss').replace(/[-–]/g,' ');
export function resolveImportedPerson(project,p){return importDialog('Person zuordnen',(body,foot,choose)=>{const parts=p.name.trim().split(/\s+/);let query=parts.at(-1)||'';const list=el('div');const paint=()=>{list.replaceChildren();const tokens=searchNorm(query).split(/\s+/).filter(Boolean);for(const q of project.people.filter(q=>tokens.every(t=>searchNorm([q.name,q.arno,q.employee].join(' ')).includes(t)))){list.append(button([q.name,q.arno?'ARNO: '+q.arno:'',q.employee?'Personalnummer: '+q.employee:'',q.departments?.join(', ')].filter(Boolean).join(' · '),()=>choose({id:q.id})));}if(!list.children.length)list.append(el('p','Keine passende Person gefunden.'));};const search=field('Vorhandene Person suchen',query,v=>{query=v;paint();});body.append(el('strong','Person laut Vorgang: '+p.name),el('p','Bitte vorhandene Person auswählen oder neu hinzufügen.'),search,list);paint();foot.append(group(button('Neue Person hinzufügen',()=>{body.replaceChildren();foot.replaceChildren();const draft={id:crypto.randomUUID(),firstName:p.firstName||parts.slice(0,-1).join(' '),lastName:p.lastName||parts.at(-1)||'',arno:p.arno||'',employee:p.employee||'',departments:copy(p.departments||[]),known:false,items:[]};const msg=el('p');body.append(field('Vorname',draft.firstName,v=>draft.firstName=v),field('Nachname',draft.lastName,v=>draft.lastName=v),field('ARNO-ID',draft.arno,v=>draft.arno=v),field('Personalnummer',draft.employee,v=>draft.employee=v),el('p','Altbestand bleibt unbekannt.'),msg);foot.append(group(button('Person anlegen und zuordnen',()=>{draft.name=[draft.firstName.trim(),draft.lastName.trim()].filter(Boolean).join(' ');if(!draft.name){msg.textContent='Bitte Namen eingeben.';return;}if(project.people.some(q=>norm(q.name)===norm(draft.name)||draft.arno&&norm(q.arno)===norm(draft.arno)||draft.employee&&norm(q.employee)===norm(draft.employee))){msg.textContent='Person oder Kennung bereits vorhanden. Bitte vorhandene Person zuordnen.';return;}choose({person:draft});},false),button('Abbrechen',()=>choose(null))));}),button('Abbrechen',()=>choose(null))));});}
const serial=i=>norm(i.serial)==='ohne nummer'?'':norm(i.serial);
const same=(a,b)=>a.type===b.type&&(!a.system||!b.system||a.system===b.system)&&(serial(a)||serial(b)?serial(a)===serial(b):(norm(a.label)===norm(b.label)||(!serial(a)&&!serial(b)&&["","ohne nummer"].includes(norm(a.label))&&["","ohne nummer"].includes(norm(b.label))))&&norm(a.identifier)===norm(b.identifier));
export function resolveImportedReturn(q,i,candidates,ambiguous){
  const describe=a=>[a.typeName||a.type,a.label||a.serial||'ohne Nummer',a.system].filter(Boolean).join(' · ');
  return new Promise(resolve=>{
    const dialog=el('dialog');dialog.className='compact-save import-choice';dialog.setAttribute('aria-label',i.movement==='loss'?'Verlust zuordnen':'Rückgabe zuordnen');
    const head=el('div');head.className='dialog-head';head.append(el('h2',i.movement==='loss'?'Verlust zuordnen':'Rückgabe zuordnen'));
    const body=el('div');body.className='dialog-body';body.append(el('strong',q.name),el('p',describe(i)),el('p',ambiguous?'Mehrere passende Bestände. Bitte auswählen.':'Dieses Schließmedium ist nicht eindeutig im Bestand erfasst.'));
    let result=null;const choose=value=>{result=value;dialog.close();};
    for(const {a,j} of candidates)body.append(button('Zuordnen: '+describe(a),()=>choose(j)));
    const foot=el('div');foot.className='dialog-foot';foot.append(group(button(i.movement==='loss'?'Nicht erfassten Verlust dokumentieren':'Nicht erfasste Rückgabe übernehmen',()=>choose('new'),false),button('Abbrechen',()=>choose(null))));
    dialog.append(head,body,foot);dialog.addEventListener('close',()=>{dialog.remove();resolve(result);},{once:true});document.body.append(dialog);try{dialog.showModal();}catch(e){dialog.remove();resolve(null);}
  });
}
// Replay on a private copy until all decisions are collected; commit only once.
export async function importRecord(project,record,resolver=resolveImportedReturn,personResolver=resolveImportedPerson){
  checkRecord(record);if(record.reissue)throw Error('Nachträgliche Übergabeprotokolle sind Dokumentation und können nicht in den Bestand gebucht werden.');if(record.reduced||!record.people.person?.name)throw Error("Vollständiger personenbezogener Vorgang erforderlich.");if(record.organization!==project.organization)throw Error("Andere Gliederung.");const existing=project.records.find(r=>r.id===record.id);
  if(existing){
    if(existing.document)return false;
    if(existing.mode!==record.mode||existing.date!==record.date||JSON.stringify(existing.movements)!==JSON.stringify(record.movements))
      throw Error('Das PDF stimmt nicht mit der gespeicherten Historie überein.');
    existing.document=copy(record);return true;
  }
  const snapshot=JSON.stringify(project), base=JSON.parse(snapshot), decisions=[];const ids={};for(const role of record.mode==='transfer'?['person','giver']:['person']){const p=record.people[role],matches=personMatches(base,p);if(matches.length===1){ids[role]=matches[0].id;continue;}const choice=await personResolver(base,p);if(!choice)return null;if(choice.person){base.people.push(copy(choice.person));ids[role]=choice.person.id;}else{ids[role]=matchPerson(base,p,choice.id).id;}}if(ids.giver&&ids.giver===ids.person)throw Error("Abgebende und empfangende Person sind identisch.");
  for(;;){let index=0, pending=null;const draft=copy(base);const pause={};
    try{const changed=applyRecord(draft,record,ids.person,(...args)=>{if(index<decisions.length)return decisions[index++];pending=args;throw pause;},ids.giver);if(JSON.stringify(project)!==snapshot)throw Error('Projekt wurde während des Imports verändert. Bitte erneut importieren.');if(changed)Object.assign(project,draft);return changed;}
    catch(e){if(e!==pause)throw e;const choice=await resolver(...pending);if(choice===null)return null;decisions.push(choice);}
  }
}
export function applyRecord(project,record,personId,resolveReturn,giverId,reuseSerial){checkRecord(record);if(record.reissue)throw Error('Nachträgliche Übergabeprotokolle sind Dokumentation und können nicht in den Bestand gebucht werden.');if(record.reduced||!record.people.person?.name)throw Error('Vollständiger personenbezogener Vorgang erforderlich.');if(record.organization!==project.organization)throw Error('Andere Gliederung.');if(project.records.some(r=>r.id===record.id))return false;const next=copy(project);const p=matchPerson(next,record.people.person,personId);for(const i of record.movements){const remove=(q,loss=false)=>{const n=q.items.findIndex(a=>a.state==='held'&&a.id===i.id&&same(a,i));const matches=q.items.map((a,j)=>({a,j})).filter(({a})=>a.state==='held'&&same(a,i));let fallback=n>=0?n:matches.length===1?matches[0].j:-1;if(resolveReturn&&['return','loss'].includes(i.movement)&&fallback<0){const candidates=q.items.map((a,j)=>({a,j})).filter(({a})=>a.state==='held'&&a.type===i.type&&(!a.system||!i.system||norm(a.system)===norm(i.system))&&(!serial(a)||!serial(i)||serial(a)===serial(i)));const decision=resolveReturn(q,i,candidates,matches.length>1);if(decision==='new'){if(serial(i)&&next.people.some(q=>q.items.some(a=>serial(a)===serial(i)&&a.type===i.type)))throw Error('Seriennummer bereits erfasst: '+i.serial);q.items.push({...i,state:loss?'lost':'returned',old:true,importedUnlisted:true});return;}if(!candidates.some(c=>c.j===decision))throw Error('Import abgebrochen. Keine Änderungen übernommen.');fallback=decision;}if(fallback<0)throw Error('Kein eindeutiger passender Bestand: '+q.name+' / '+(i.typeName||i.type)+' '+(i.label||i.serial||'ohne Nummer'));q.items[fallback].state=loss?'lost':'returned';};const add=()=>{if(serial(i)&&next.people.some(q=>q.items.some(a=>a.state==='lost'&&same(a,i))))throw Error('Schließmedium ist als verloren erfasst: '+i.serial);if(serial(i)&&next.people.some(q=>q.id!==p.id&&q.items.some(a=>a.state==='held'&&same(a,i))))throw Error('Seriennummer bereits im Bestand: '+i.serial);if(serial(i)&&p.items.some(a=>a.state==='held'&&same(a,i))){if(reuseSerial===kkSerial(i.serial))return;throw Error('Seriennummer bereits im Bestand: '+i.serial);}p.items.push({...i,state:'held',old:false});};switch(i.movement){case 'issue':add();break;case 'return':remove(p);break;case 'loss':{const matches=p.items.filter(a=>a.state==='held'&&same(a,i));if(matches.length)remove(p,true);else if(p.items.some(a=>a.id===i.id||serial(i)&&same(a,i)))throw Error('Schließmedium bereits ausgebucht: '+i.serial);else if(resolveReturn)remove(p,true);else p.items.push({...i,state:'lost',old:true});break;}case 'transfer':remove(matchPerson(next,record.people.giver,giverId));add();break;case 'change':{const a=p.items.find(a=>a.state==='held'&&same(a,i));if(!a)throw Error('Berechtigungsänderung ohne Bestand');a.permissions=i.permissions;break;}case 'confirm':break;case 'missing':break;}}next.records.push({id:record.id,date:record.date,mode:record.mode,person:p.name,personId:p.id,movements:copy(record.movements),document:copy(record)});Object.assign(project,next);return true;}
export function legacyHistory(p,records){const movements=records.filter(r=>r.personId?r.personId===p.id:r.person===p.name).flatMap(r=>r.movements||[]).filter(i=>['return','loss'].includes(i.movement));return p.items.filter(i=>['returned','lost'].includes(i.state)).filter(i=>{const movement=i.state==='lost'?'loss':'return';let j=movements.findIndex(a=>a.movement===movement&&a.id===i.id&&same(a,i));if(j<0)j=movements.findIndex(a=>a.movement===movement&&same(a,i));if(j<0)return true;movements.splice(j,1);return false;});}
export function state(p,target){const held=p.items.filter(i=>i.state==='held');const old=held.filter(i=>i.old);const lost=p.items.filter(i=>i.state==='lost');const received=held.some(i=>i.type===target&&!i.old);const required=p.issueRequired!==false;const issueOpen=required&&!received;return {old,lost,received,required,issueOpen,done:p.known&&!issueOpen&&!old.length&&(!required||!lost.some(i=>i.old))};}
export function parseCSV(raw){raw=raw.replace(/^\uFEFF/,'');const delim=raw.split(/\r?\n/)[0].includes(';')?';':',';let rows=[],row=[],cell='',quoted=false;for(let i=0;i<raw.length;i++){const c=raw[i];if(c==='"'){if(quoted&&raw[i+1]==='"'){cell+='"';i++;}else quoted=!quoted;}else if(!quoted&&c===delim){row.push(cell);cell='';}else if(!quoted&&c==='\n'){row.push(cell.replace(/\r$/,''));rows.push(row);row=[];cell='';}else cell+=c;}if(quoted)throw Error('CSV: offenes Anführungszeichen');if(cell||row.length)rows.push([...row,cell.replace(/\r$/,'')]);return rows.filter(r=>r.some(Boolean));}
export function closeLocalBooking(record,status,reason){
 const b=record.kleverkey;
 if(b?.intent?.mode!=='production'||bookingClosed(b)||!['manualClosed','discarded'].includes(status)||!reason?.trim())throw Error('Ungültiger manueller Buchungsabschluss.');
 record.kleverkey={...b,status,closure:{previousStatus:b.status,previousMessage:b.message||'',reason:reason.trim(),at:new Date().toISOString()},message:reason.trim(),updated:new Date().toISOString()};
}
export function deletionBlock(project,p){
 if(p.items.some(i=>i.state==='held'))return 'Person besitzt noch Schließmedien.';
 if(project.records.some(r=>r.kleverkey?.intent?.mode==='production'&&!bookingClosed(r.kleverkey)&&(r.personId===p.id||norm(r.person)===norm(p.name)||norm(r.kleverkey.intent.person?.name)===norm(p.name))))return 'Offene KleverKey-Buchung vorhanden.';
 return '';
}
export function deleteLocalPerson(project,p){
 if(!project.people.includes(p))throw Error('Person nicht vorhanden.');
 const blocked=deletionBlock(project,p);if(blocked)throw Error(blocked);
 // Preserve historical losses, including legacy entries without a transaction.
 for(const i of legacyHistory(p,project.records))project.records.push({id:'ARCH-'+crypto.randomUUID(),date:new Date().toISOString().slice(0,10),mode:i.state==='lost'?'loss':'return',person:p.name,personId:p.id,movements:[{...copy(i),movement:i.state==='lost'?'loss':'return'}],reason:'Historischer Bestand bei Personenlöschung übernommen.'});
 project.people=project.people.filter(q=>q!==p);
}
export function inventory({modal,profile,show,start,resume,recreate,signaturePanel,openProject,busy=()=>false,onChange=()=>{}}){let project=null,dirty=false,handle=null,password=null,fileDigest=null,recoverySeen=null,recoveryBusy=false,savedIds=new Set(),tab="overview",selectedStatus="";const mark=()=>{dirty=true;onChange();};
function booking(id){return workspace()?.records.find(r=>r.id===id)?.kleverkey;}
function workspace(){return project?.organization===profile().name?project:null;}
function historyBelongsTo(record,person){
  return record.personId?record.personId===person.id:record.person===person.name;
}
function isLost(value){return !!workspace()?.people.some(q=>q.items.some(a=>a.state==='lost'&&kkSerial(a.serial)===value)) ||
  !!workspace()?.records.some(r=>(r.movements||[]).some(a=>a.movement==='loss'&&kkSerial(a.serial)===value));}
function bookingView(r){
  const value=r.kleverkey;
  const node=el('div');
  node.append(el('p','KleverKey · '+(statuses[value?.status]??statuses.none)));
  if(value?.message)node.append(el('p',value.message));
  if(value?.closure)node.append(el('p','Vorheriger Status: '+(statuses[value.closure.previousStatus]||value.closure.previousStatus)+' · '+printDateTime(value.closure.at)+' · '+value.closure.previousMessage));
  if(value?.synchronization)node.append(el('p',value.synchronization));
  if(value?.intent?.mode==='production'&&!bookingClosed(value)){
    node.append(button('KleverKey-Buchung prüfen und ausführen',async()=>{
      try{await resume(r.id);}catch(error){show(error.message,true);}
    }));
    for(const [status,label] of [['manualClosed','KleverKey-Buchung manuell abschließen'],['discarded','KleverKey-Buchung verwerfen']]){
      node.append(button(label,()=>{
        if(busy()||!workspace()?.records.includes(r)||bookingClosed(r.kleverkey))return alert('Buchung nicht verfügbar oder API-Ausführung läuft.');
        if(!confirm(label+'? Bitte tatsächlichen Zustand im KleverKey-Portal prüfen. Es werden keine API-Änderungen ausgeführt oder rückgängig gemacht.'))return;
        const reason=prompt('Begründung für den manuellen Abschluss / das Verwerfen:');
        if(!reason?.trim())return;
        closeLocalBooking(r,status,reason);mark();plan=null;
        const person=project.people.find(p=>p.id===r.personId);if(person)edit(person);else draw();
      }));
    }
  }
  return node;
}
function saved(snapshot){
  savedIds=new Set(JSON.parse(snapshot).records.map(r=>r.id));
  if(JSON.stringify(project)===snapshot)dirty=false;
  onChange();
}
const fresh=(name='',arno='',employee='')=>({id:crypto.randomUUID(),name,arno,employee,departments:[],known:false,items:[]});function newPerson(){const p=fresh();personData(p,true);}const guard=()=>!dirty||confirm('Ungespeicherte Projektänderungen verwerfen?');const blob=async(snapshot,pw)=>new Blob([JSON.stringify(pw?await encryptProject(JSON.parse(snapshot),pw):JSON.parse(snapshot),null,2)],{type:'application/json'});const filename=()=>project.name.replace(/[^\p{L}\p{N}_-]/gu,'_')+'.json';let saving=false;
async function projectDigest(file){
 return new Uint8Array(await crypto.subtle.digest('SHA-256',await file.arrayBuffer())).reduce((value,byte)=>value+byte.toString(16).padStart(2,'0'),'');
}
async function writeProjectFile(target,data){
 const write=async()=>{
   const before=await target.getFile();
   if(before.size&&await projectDigest(before)!==fileDigest)throw Error('Die ausgewählte Bestandsdatei wurde außerhalb dieser Sitzung geändert. Bitte den aktuellen Stand öffnen oder in eine neue Datei speichern.');
   const nextDigest=await projectDigest(data);
   const writer=await target.createWritable();
   try {await writer.write(data);await writer.close();}
   catch(error){await writer.abort().catch(()=>{});throw error;}
   fileDigest=nextDigest;
 };
 if(navigator.locks?.request)await navigator.locks.request('km-project:'+location.pathname+':'+target.name,write);
 else await write();
}
function closeSave(){document.querySelector('#workDialog')?.close();}
function saveNotice(title,message,...actions){modal(title,el('p',message),group(...actions));}
function confirmSaved(snapshot,done,retry){saveNotice('Projektdatei sichern','Bitte prüfe, ob die Datei in Dateien bzw. im Downloadordner gespeichert wurde.',button('Ja, gespeichert',()=>{saved(snapshot);done(!dirty);},false),button('Nein, erneut speichern',retry));}
async function save(options={}){if(saving||!workspace()||busy())return false;saving=true;const owner=project,snapshot=JSON.stringify(project),pw=password;const direct=options.direct===true;
const done=ok=>{if(direct)closeSave();else{tab='overview';draw();}if(ok&&project===owner)options.after?.();};
const retry=()=>save(options);
try{
if(window.showSaveFilePicker){handle??=await window.showSaveFilePicker({suggestedName:filename(),types:[{description:'Projektdatei',accept:{'application/json':['.json']}}]});await writeProjectFile(handle,await blob(snapshot,pw));if(project!==owner)return false;saved(snapshot);done(!dirty);return !dirty;}
const data=await blob(snapshot,pw),name=filename(),file=new File([data],name,{type:'application/json'});
const verify=()=>{if(project===owner)confirmSaved(snapshot,done,retry);};
function fallback(){download(data,name);saveNotice('Projektdatei herunterladen','Wähle im Browser Laden. Kehre danach zum KeyManager zurück und bestätige erst dann die Speicherung.',button('Speicherung prüfen',verify,false),button('Später speichern',closeSave));}
if(navigator.share&&navigator.canShare?.({files:[file]})){saveNotice('Projektdatei sichern','Wähle im Teilen-Menü „In Dateien sichern“.',button('In Dateien sichern',async()=>{try{await navigator.share({files:[file]});verify();}catch(e){if(e.name==='AbortError')return;saveNotice('Projektdatei sichern','Teilen nicht möglich. Verwende den Download.',button('Datei herunterladen',fallback,false),button('Später speichern',closeSave));}},false),button('Datei herunterladen',fallback));}else fallback();
}catch(e){if(e.name!=='AbortError')saveNotice('Speichern fehlgeschlagen',e.message,button('Erneut versuchen',retry,false),button('Später speichern',closeSave));}finally{saving=false;}return false;}
async function ensureWrite() {
 if(!workspace())throw Error('Bitte eine passende Bestandsdatei öffnen.');
 if(!window.showSaveFilePicker&&!handle)return false;
 handle??=await window.showSaveFilePicker({suggestedName:filename(),types:[{description:'Projektdatei',accept:{'application/json':['.json']}}]});
 if(await handle.queryPermission({mode:'readwrite'})!=='granted'&&await handle.requestPermission({mode:'readwrite'})!=='granted')throw Error('Schreibzugriff auf die Bestandsdatei wurde nicht erteilt.');
 return true;
}
async function persist() {
 if(saving||!workspace()||!handle)throw Error('Bestandsdatei ist gerade nicht beschreibbar.');
 saving=true;
 const owner=project,snapshot=JSON.stringify(project);
 try {
   const encrypted=await blob(snapshot,password);
   if(owner!==workspace())throw Error('Die geöffnete Bestandsdatei hat gewechselt.');
   await writeProjectFile(handle,encrypted);
   if(owner!==workspace())throw Error('Die geöffnete Bestandsdatei hat gewechselt.');
   saved(snapshot);
   if(dirty)throw Error('Das Projekt wurde während des Schreibens geändert. Bitte nochmals speichern.');
 } finally {saving=false;}
}
function validateSignatureData(data) {
 if(data.signatureJobs!==undefined&&(!Array.isArray(data.signatureJobs)||data.signatureJobs.length>500||
   !data.signatureJobs.every(validSignatureJob)))throw Error('Ungültige Unterschriftsaufträge.');
 if(data.historicalDrafts!==undefined&&(!Array.isArray(data.historicalDrafts)||data.historicalDrafts.length>500||
   !data.historicalDrafts.every(validHistoricalDraft)||new Set(data.historicalDrafts.map(value=>value.id)).size!==data.historicalDrafts.length))
   throw Error('Ungültige Nachträge.');
}
async function load(raw,supplied,quiet=false){
 let p=JSON.parse(raw),pw=null;
 if(p.format==='km-encrypted'){
   if(!supplied)throw Object.assign(Error('Projektpasswort erforderlich.'),{projectPasswordRequired:true});
   const importing=importProjectKey(supplied);
   supplied=undefined;
   pw=await importing;
   try {p=await decryptProject(p,pw);}
   catch(error) {
     throw Object.assign(Error('Passwort falsch oder Datei beschädigt.'),{projectPasswordMismatch:error.name==='OperationError'});
   }
 }
 if(p.format!=='km-inventory'||p.version!==1||p.organization!==profile().name||typeof p.name!=='string'||
   !Array.isArray(p.people)||!Array.isArray(p.records)||p.people.some(q=>typeof q.name!=='string'||!Array.isArray(q.items)||!Array.isArray(q.departments)))
   throw Error('Ungültige Projektdatei oder andere Gliederung.');
 if(!pw&&(p.signatureJobs!==undefined||p.historicalDrafts!==undefined||p.signatureRecoveryId!==undefined))
   throw Error('Unterschriftsaufträge benötigen eine verschlüsselte Projektdatei.');
 validateSignatureData(p);
 if(p.signatureRecoveryId!==undefined&&(!validRecoveryId(p.signatureRecoveryId)||!validRecoveryVersion(p.signatureRecoveryRevision)))
   throw Error('Ungültige Kennung der lokalen Unterschriftssicherung.');
 const digest=await projectDigest(new Blob([raw]));
 let recovered=false,stored=null;
 if(pw){
   const id=p.signatureRecoveryId??digest;
   try {
     stored=localStorage.getItem(recoveryKey(location.pathname,id));
     const data=await readRecovery(stored,pw,id);
     if(data&&data.revision>(p.signatureRecoveryRevision??0)){
       validateSignatureData(data);
       const booked=new Set(p.records.map(record=>record.id));
       p.signatureJobs=data.signatureJobs.filter(job=>job.historical||!booked.has(job.draft.id));
       p.historicalDrafts=data.historicalDrafts;
       p.signatureRecoveryId=id;p.signatureRecoveryRevision=data.revision;
       recovered=true;
     }
   } catch {
     show('Lokale Unterschriftssicherung konnte nicht gelesen werden. Bitte bei Bedarf den zuletzt heruntergeladenen Projektstand öffnen.',true);
   }
 }
 project=p;password=pw;dirty=recovered;handle=null;fileDigest=digest;recoverySeen=stored;
 savedIds=new Set(p.records.map(r=>r.id));
 if(!quiet)draw();
 return recovered;
}
function requireSignatureProject() {
 if(!workspace()||!password)throw Error('Bitte eine passwortgeschützte Bestandsdatei öffnen oder unter Bestandsverwaltung → Projektdatei verschlüsseln.');
}
async function signatureCheckpoint(){
 requireSignatureProject();
 if(recoveryBusy||saving)throw Error('Die Projektdatei wird gerade gespeichert.');
 recoveryBusy=true;
 const owner=workspace(),pw=password;
 try {
   const id=owner.signatureRecoveryId??fileDigest??Array.from(crypto.getRandomValues(new Uint8Array(32)),byte=>byte.toString(16).padStart(2,'0')).join('');
   const label=recoveryKey(location.pathname,id),revision=(owner.signatureRecoveryRevision??0)+1;
   const pending=JSON.stringify([owner.signatureJobs??[],owner.historicalDrafts??[]]);
   const direct=!!handle?.createWritable&&typeof handle.queryPermission==='function'&&
     await handle.queryPermission({mode:'readwrite'}).catch(()=>null)==='granted';
   const sealed=await writeRecovery(pw,id,revision,...JSON.parse(pending));
   const saveRecovery=()=>{
     if(owner!==workspace()||pw!==password||pending!==JSON.stringify([owner.signatureJobs??[],owner.historicalDrafts??[]]))
       throw Error('Der Unterschriftsstand wurde während des Sicherns verändert. Bitte erneut versuchen.');
     let current;
     try {current=localStorage.getItem(label);}
     catch {if(!direct)throw Error('Der Browser hat den lokalen Speicher gesperrt. Der Link bleibt gesperrt.');}
     if(current!==undefined&&current!==recoverySeen)throw Error('Die Unterschriftssicherung wurde in einem anderen Fenster geändert. Bitte die Projektdatei erneut öffnen.');
     try {
       localStorage.setItem(label,sealed);
       if(localStorage.getItem(label)!==sealed)throw Error('Lokale Sicherung fehlgeschlagen.');
       recoverySeen=sealed;
       return true;
     } catch {
       if(!direct)throw Error('Die verschlüsselte Sicherung konnte nicht im Browser gespeichert werden. Der Link bleibt gesperrt.');
       return false;
     }
   };
   const secured=navigator.locks?.request?await navigator.locks.request(label,saveRecovery):saveRecovery();
   if(owner!==workspace())throw Error('Die Bestandsdatei hat gewechselt.');
   owner.signatureRecoveryId=id;owner.signatureRecoveryRevision=revision;
   mark();
   if(direct){
     await persist();
     return {direct:true,secured};
   }
   return {direct:false,secured};
 } finally {recoveryBusy=false;}
}
async function signatureDownload(){
 requireSignatureProject();
 const owner=workspace(),snapshot=JSON.stringify(owner),pw=password;
 const data=await blob(snapshot,pw);
 if(owner!==workspace()||JSON.stringify(owner)!==snapshot)throw Error('Der Projektstand wurde geändert. Bitte den Download erneut vorbereiten.');
 return {data,name:filename(),current:()=>owner===workspace()&&JSON.stringify(owner)===snapshot};
}
function draw(){const controls=[el('p','Projektdatei bleibt lokal. Nur eine Person gleichzeitig bearbeiten.'),button('Neues Projekt',()=>{if(!guard())return;let name='Schließanlagenumstellung',protect=true,chosen='',repeat='';
 const secret=field('Projektpasswort','',v=>chosen=v,{type:'password'});
 const verify=field('Passwort wiederholen','',v=>repeat=v,{type:'password'});
 const warning=el('p','Unverschlüsselte Projekte legen personenbezogene Daten und Zutrittsinformationen im Klartext ab.');
 warning.hidden=true;
 modal('Neues Projekt',field('Projektname',name,v=>name=v),
   checkbox('Projekt verschlüsseln (empfohlen)',true,v=>{protect=v;secret.hidden=verify.hidden=!v;warning.hidden=v;}),
   secret,verify,warning,button('Projekt anlegen',()=>{
     if(!name.trim()||(protect&&(chosen.length<12||chosen!==repeat))){
       alert('Projektname und bei Verschlüsselung ein übereinstimmendes Passwort mit mindestens 12 Zeichen sind erforderlich.');return;
     }
     project={format:'km-inventory',version:1,name:name.trim(),organization:profile().name,target:'transponder',people:[],records:[]};
     handle=null;fileDigest=null;recoverySeen=null;password=protect?chosen:null;chosen=repeat='';savedIds.clear();mark();draw();
   },false));}),fileField('Projekt öffnen','.json',async f=>{await openProject(f);draw();})];if(!project){modal('Bestandsverwaltung',...controls);return;}const stats=project.people.map(p=>state(p,project.target));controls.push(el('h3',project.name+(dirty?' • Ungespeichert':'')),el('p',`${stats.filter(s=>s.done).length}/${stats.length} abgeschlossen · ${stats.filter(s=>s.issueOpen).length} Transponder offen · ${stats.filter(s=>s.old.length).length} Rückgabe offen · ${project.people.filter(p=>!p.known).length} Altbestand unbekannt`),select('Neues Schließmedium',profile().types.map(t=>[t.id,t.name]),project.target,v=>{project.target=v;mark();draw();}),group(button('Projekt speichern',()=>showWhile(document.querySelector('.inventory-workspace .dialog-body'),'Projekt wird gespeichert …',()=>save()),false),button('Person hinzufügen',newPerson)),fileField('Personalliste CSV importieren','.csv',async f=>{const [header,...rows]=parseCSV(await f.text());const h=header.map(norm);const col=(...names)=>h.findIndex(x=>names.includes(x));const full=col('name','vollständiger name'),first=col('vorname'),last=col('nachname','familienname'),arno=col('arno-id','arno id','arno'),emp=col('personalnummer','personal-nr.');if(full<0&&(first<0||last<0))throw Error('CSV benötigt Name oder Vorname und Nachname.');const incoming=rows.map(r=>fresh(full>=0?r[full]:[r[first],r[last]].join(' '),r[arno]??'',r[emp]??'')).filter(p=>p.name.trim()).map(p=>({...p,known:true}));if(!confirm(incoming.length+' Personen aus CSV übernehmen? Bei neuen Personen wird der Altbestand als vollständig erfasst markiert. Bereits bekannte Namen/IDs werden übersprungen.'))return;for(const p of incoming){if(!project.people.some(q=>norm(q.name)===norm(p.name)||p.arno&&q.arno===p.arno||p.employee&&q.employee===p.employee))project.people.push(p);}mark();draw();}),fileField('Vorgangs-PDF mit Datenanhang importieren','.pdf',async f=>{const r=await readKeyManagerPDF(f);if(r.reissue){modal('Nachträglich erstelltes Übergabeprotokoll',
      el('p',[r.id,dateLabel(r.date),r.people.person?.name].filter(Boolean).join(' · ')),
      el('p','Der Nachtrag dient als Dokumentation. Der Bestand bleibt unverändert.'),
      ...r.movements.map(item=>el('p',[item.typeName,item.label,item.serial,item.identifier].filter(Boolean).join(' · '))));return;}
    if(await importDialog('Vorgang übernehmen',(b,f,choose)=>{b.append(el('strong',r.people.person.name),el('p',dateLabel(r.date)+' · '+modeLabel(r.mode)));f.append(group(button('Übernehmen',()=>choose(true),false),button('Abbrechen',()=>choose(null))));})){const target=project;const result=await importRecord(target,r);if(project!==target)return;if(result===true)mark();else if(result===false)await importDialog('Vorgang bereits vorhanden',(b,f,choose)=>{b.append(el('p','Dieser Vorgang wurde bereits importiert.'));f.append(button('Schließen',()=>choose(null)));});draw();}}),button('Excel-kompatible CSV exportieren',()=>{const rows=[['Name','ARNO-ID','Neuausgabe erforderlich','Transponder erhalten','Altbestand bekannt','Offene Schlüssel','Verlust','Status'],...project.people.map(p=>{const s=state(p,project.target);return [p.name,p.arno,s.required?'Ja':'Nein',s.received?'Ja':'Nein',p.known?'Ja':'Nein',s.old.map(i=>i.label||i.serial).join(', '),s.lost.map(i=>i.label||i.serial).join(', '),s.done?'Fertig':'Offen'];})];download(new Blob(['\uFEFF'+rows.map(r=>r.map(csvCell).join(';')).join('\r\n')],{type:'text/csv'}),'Bestandsuebersicht.csv');}));let filter='',statusFilter=selectedStatus,department='';const list=el('div');function paint(){list.replaceChildren();for(const p of project.people.filter(p=>searchMatch(filter,p.name,p.id,p.arno,p.employee,p.items.map(i=>[i.label,i.serial,i.identifier,i.typeName]))&&(!department||p.departments.includes(department))&&(!statusFilter||(statusFilter==='done'?state(p,project.target).done:statusFilter==='issue'?state(p,project.target).issueOpen:statusFilter==='return'?state(p,project.target).old.length>0:!p.known)))){const s=state(p,project.target);const row=el('section');row.className='inv-person';row.dataset.status=s.done?'done':s.received?'partial':'open';row.append(el('strong',p.name+' – '+(s.done?'Abgeschlossen':'Offen')),el('p',`Transponder: ${!s.required?'Nicht erforderlich':s.received?'Ja':'Nein'} · Altbestand: ${p.known?'bekannt':'unbekannt'} · Rückgabe offen: ${s.old.length} · Verlust: ${s.lost.length}`),el('p',s.old.map(i=>i.label||i.serial).join(', ')),button('Bestand bearbeiten',()=>edit(p)));list.append(row);}if(!list.childElementCount)list.append(el('p','Keine passenden Personen oder Bestände.'));}const search=searchField('Person oder Medium suchen',v=>{filter=v;paint();});
const filters=group(select('Status',[['','Alle'],['done','Abgeschlossen'],['issue','Ausgabe offen'],['return','Rückgabe offen'],['unknown','Altbestand unbekannt']],statusFilter,v=>{statusFilter=v;selectedStatus=v;paint();}),select('Dienstbereich',[['','Alle'],...[...new Set(project.people.flatMap(p=>p.departments))].map(d=>[d,d])],'',v=>{department=v;paint();}));
paint();
const nav=el('nav');nav.className='inv-nav';const previousNav=document.querySelector('.inventory-workspace nav.inv-nav');if(previousNav)animateTabs(nav,previousNav);for(const [id,label] of [['overview','Übersicht'],['people','Personen & Bestände'],['open','Offene Vorgänge'],['signatures','Offene Unterschriften'],['files','Import & Export'],['settings','Projekt']]){const b=button(label,()=>{tab=id;selectedStatus=id==='open'?'return':'';draw();});b.setAttribute('aria-current',String(tab===id));nav.append(b);}
const saved=el('span',dirty?'Ungespeichert':'Gespeichert');saved.className=dirty?'':'inv-completed';const header=group(el('strong',project.name),saved,button('Projekt speichern',()=>showWhile(document.querySelector('.inventory-workspace .dialog-body'),'Projekt wird gespeichert …',()=>save()),false));header.className='inv-actions';
const cards=el('div');cards.className='inv-stats';const done=stats.filter(s=>s.done).length;for(const [label,n] of [['Personen',stats.length],['Abgeschlossen',done],['Ausgabe offen',stats.filter(s=>s.issueOpen).length],['Rückgabe offen',stats.filter(s=>s.old.length).length],['Altbestand unbekannt',project.people.filter(p=>!p.known).length]]){const key={'Personen':'','Abgeschlossen':'done','Ausgabe offen':'issue','Rückgabe offen':'return','Altbestand unbekannt':'unknown'}[label];const c=button('',()=>{tab='people';selectedStatus=key;draw();});c.className='inv-stat secondary';c.dataset.kind=key;c.append(el('strong',String(n)),el('span',label));if(key==='return')c.append(el('small',stats.reduce((n,s)=>n+s.old.length,0)+' Schließmedien')); cards.append(c);}const progress=el('progress');progress.className='inv-progress';progress.max=Math.max(1,stats.length);progress.value=done;
const panel=el('section');panel.className='inv-panel';if(tab==='overview'){panel.append(cards,progress,el('p',stats.length?`${Math.round(done/stats.length*100)}% abgeschlossen`:'Noch keine Personen erfasst'));if(!stats.length)panel.append(button('Person hinzufügen',newPerson),button('Personalliste importieren',()=>{tab='files';draw();}));}else if(tab==='people'||tab==='open'){
 if(tab==='open'){
   const pending=project.records.filter(r=>r.kleverkey?.intent?.mode==='production'&&!bookingClosed(r.kleverkey));
   panel.append(el('h3','Offene KleverKey-Buchungen'));
   if(!pending.length)panel.append(el('p','Keine offenen KleverKey-Buchungen.'));
   if(pending.length)panel.append(searchableList('Offene Vorgänge suchen',pending.map(record=>group(el('strong',record.id+' · '+record.person),bookingView(record)))));
 }
 panel.append(button('Person hinzufügen',newPerson),search,filters,list);
 if(tab==='people'){
   const archived=project.records.filter(record=>!project.people.some(person=>historyBelongsTo(record,person)));
   if(archived.length)panel.append(section('Vorgangshistorie ohne zugeordnete Person',...archived.map(record=>
     group(el('span',[record.person,record.id,printDate(record.date)].filter(Boolean).join(' · ')||'Historischer Vorgang'),
       button('PDF erneut erstellen',()=>recreate(record))))));
 }
}else if(tab==='signatures')panel.append(signaturePanel());else if(tab==='files')panel.append(...controls.slice(7),button('Excel-Datei (.xlsx) exportieren',()=>download(xlsx([['Name','ARNO-ID','Personalnummer','Dienstbereiche','Neuausgabe erforderlich','Neues Medium erhalten','Altbestand bekannt','Offene Rückgaben','Status'],...project.people.map(p=>{const s=state(p,project.target);return [p.name,p.arno,p.employee,p.departments.join(', '),s.required?'Ja':'Nein',s.received?'Ja':'Nein',p.known?'Ja':'Nein',s.old.map(i=>i.label||i.serial).join(', '),s.done?'Abgeschlossen':'Offen'];})]),'Bestandsuebersicht.xlsx')));else panel.append(...controls.slice(0,3),controls[5],button(password?'Projektpasswort ändern / entfernen':'Projektdatei verschlüsseln',()=>{const pw=prompt('Passwort eingeben (leer = unverschlüsselt)');if(pw===null)return;if(pw&&pw!==prompt('Passwort wiederholen'))return alert('Passwörter stimmen nicht überein.');if(!pw&&(project.signatureJobs?.length||project.historicalDrafts?.length))return alert('Dieses Projekt enthält Unterschriftsaufträge und muss verschlüsselt bleiben.');if(!pw&&!confirm('Projekt künftig unverschlüsselt speichern?'))return;if(password!==pw){delete project.signatureRecoveryId;delete project.signatureRecoveryRevision;recoverySeen=null;fileDigest=null;}if(!pw){delete project.signatureJobs;delete project.historicalDrafts;}password=pw||null;handle=null;mark();draw();}));
modal('Bestandsverwaltung / Umstellung',header,nav,panel);}function edit(p){
const cfg=profile();const status=state(p,project.target);
const nodes=[el('h3',p.name),el('p',p.departments.join(' · ')||'Keine Dienstbereiche'),Object.assign(el('p',status.done?'Abgeschlossen':'Umstellung offen'),{className:status.done?'inv-completed':''}),button('Personendaten bearbeiten',()=>personData(p)),checkbox('Altbestand vollständig erfasst',p.known,v=>{p.known=v;mark();edit(p);}),select('Neuausgabe',[['yes','Neuausgabe erforderlich'],['no','Keine Neuausgabe erforderlich']],p.issueRequired===false?'no':'yes',v=>{p.issueRequired=v==='yes';mark();edit(p);}),el('h3','Aktueller Bestand')];
for(const i of p.items.filter(i=>i.state==='held')){const row=el('section');row.className='inv-person';row.dataset.status=i.old?'open':'done';row.append(el('strong',`${i.typeName}: ${i.label||i.serial||'Ohne Nummer'}`),el('p',[i.system,norm(i.label||i.serial)===norm(i.serial)?'':i.serial,...(i.permissions||[])].filter(Boolean).join(' · ')),el('p',i.old?'Rückgabe offen':'Im Bestand'),button('Bestand korrigieren',()=>correct(p,i)));nodes.push(row);}
if(!p.items.some(i=>i.state==='held'))nodes.push(el('p','Kein aktueller Bestand erfasst.'));
const blocked=deletionBlock(project,p);
if(!blocked)nodes.push(button('Person löschen',async()=>{if(!await confirmCritical(p.name+' aus der lokalen Benutzerverwaltung löschen? Historie bleibt erhalten. KleverKey wird nicht verändert.'))return;try{deleteLocalPerson(project,p);plan=null;mark();draw();}catch(e){alert(e.message);}}));
else nodes.push(el('p','Person löschen: '+blocked));
const history=[...project.records.filter(r=>historyBelongsTo(r,p)).map(r=>{const box=el('section');box.className='inv-person';box.append(el('strong',`${printDate(r.date)||'Datum nicht erfasst'} · ${({swap:'Tausch',issue:'Ausgabe',return:'Rückgabe',loss:'Verlustmeldung',correction:'Bestandskorrektur',change:'Berechtigungsänderung',transfer:'Weitergabe',confirm:'Bestandsbestätigung'})[r.mode]||r.mode}`),el('p',r.id));for(const i of r.movements||[])box.append(el('p',`${i.typeName||i.type}: ${i.label||i.serial||'ohne Nummer'} – ${({issue:'Ausgegeben',return:'Zurückgegeben',loss:'Verloren',correction:'Korrigiert',transfer:'Übergeben',change:'Berechtigung geändert',confirm:'Bestätigt',missing:'Nicht zurückgegeben'})[i.movement]||'Unbekannte Bewegung'}`));if(r.reason)box.append(el('p',r.reason));if(r.kleverkey?.intent?.old?.implicit)box.append(el('p','Elektronisch ersetztes Medium: '+r.kleverkey.intent.old.serial));box.dataset.search=[box.textContent,p.name,(r.movements??[]).map(i=>[i.serial,i.identifier]).flat().join(' ')].join(' ');box.append(bookingView(r),button('PDF erneut erstellen',()=>recreate(r)));return box;}),...legacyHistory(p,project.records).map(i=>section(i.state==='lost'?'Historischer Verlust':'Historische Rückgabe',el('p',[i.typeName||i.type,i.label,i.serial].filter(Boolean).join(' · ')),button('PDF erneut erstellen',()=>recreate({personId:p.id,person:p.name,mode:i.state==='lost'?'loss':'return',movements:[{...i,movement:i.state==='lost'?'loss':'return'}]}))))];
nodes.push(button('Bestand hinzufügen',()=>addStock(p)),el('h3','Vorgangshistorie'),history.length?searchableList('Vorgangshistorie suchen',history):el('p','Keine Vorgänge.'),group(...[['issue','Ausgabe'],['return','Rückgabe'],['swap','Tausch'],['loss','Verlustmeldung']].map(([m,t])=>button(t,()=>start(m,p)))),button('Zur Übersicht',draw));modal('Bestandsverwaltung / Person',...nodes);}
function correct(p,i){const draft=copy(i);let reason='';modal('Bestandsverwaltung / Bestandskorrektur',field('Bezeichnung',draft.label,v=>draft.label=v),field('Seriennummer',draft.serial,v=>draft.serial=v),checkbox('Altbestand / zurückzufordern',draft.old,v=>draft.old=v),field('Grund der Korrektur',reason,v=>reason=v),button('Fehleintrag entfernen',()=>commit(true)),button('Korrektur übernehmen',()=>commit(false),false));async function commit(remove){if(!reason.trim())return alert('Bitte Korrekturgrund eingeben.');const t=profile().types.find(t=>t.id===i.type);if(!remove){const error=t?serialError(draft.serial,t):'';if(error)return alert(error);if(serial(draft)&&project.people.some(q=>q.items.some(a=>a!==i&&a.state==='held'&&same(a,draft))))return alert('Seriennummer bereits im Bestand.');}if(remove?!await confirmCritical('Fehleintrag entfernen und Bestandskorrektur dokumentieren?'):!confirm('Bestandskorrektur dokumentieren?'))return;const before=copy(i);if(remove)i.state='corrected';else Object.assign(i,draft);project.records.push({id:'KOR-'+crypto.randomUUID(),date:new Date().toISOString().slice(0,10),mode:'correction',person:p.name,personId:p.id,reason:reason.trim(),before,after:copy(i),movements:[{...copy(i),movement:'correction'}]});mark();edit(p);}}
function personData(p,isNew=false){const cfg=profile();const draft=copy(p);const parts=draft.name.trim().split(/\s+/);draft.firstName??=parts.length>1?parts.slice(0,-1).join(' '):'';draft.lastName??=parts.at(-1)||'';modal('Bestandsverwaltung / Personendaten',field('Vorname',draft.firstName,v=>draft.firstName=v),field('Nachname',draft.lastName,v=>draft.lastName=v),details('Weitere Identifikationsdaten',field('ARNO-ID',draft.arno,v=>draft.arno=v),field('Personalnummer',draft.employee,v=>draft.employee=v)),el('strong','Dienstbereiche'),multi([...new Set([...cfg.departments,...draft.departments])].map(v=>[v,v]),draft.departments,(v,on)=>draft.departments=updateList(draft.departments,v,on)),button('Abbrechen',()=>isNew?draw():edit(p)),button('Übernehmen',()=>{draft.name=[draft.firstName.trim(),draft.lastName.trim()].filter(Boolean).join(' ');if(!draft.name.trim())return alert('Name erforderlich.');const oldName=p.name;if(oldName!==draft.name&&project.people.filter(q=>q.name===oldName).length===1)for(const r of project.records)if(r.person===oldName)r.person=draft.name;Object.assign(p,draft);if(isNew)project.people.push(p);mark();edit(p);},false));}
function addStock(p){const cfg=profile();let type=cfg.types[0]?.id,label='',num=cfg.types[0]?.defaultValue||'',old=true,system='',permissions=[],custom=false;function form(){const t=cfg.types.find(t=>t.id===type);if(!t)return;const choices=systemsFor(cfg,t);system=matchingSystem(cfg,t,system);const nodes=[select('Schließmedium',cfg.types.map(t=>[t.id,t.name]),type,v=>{type=v;label='';num=cfg.types.find(t=>t.id===v)?.defaultValue||'';system='';permissions=[];custom=false;form();})];const presets=t.labelPresets||[];const labels=group(...presets.map(v=>{const b=button(v,()=>{label=v;custom=false;form();});b.setAttribute('aria-current',String(!custom&&label===v));return b;}));labels.classList.add('inv-nav');if(t.allowCustomLabel!==false&&presets.length){const b=button('Andere Bezeichnung',()=>{custom=true;label='';form();});b.setAttribute('aria-current',String(custom));labels.append(b);}if(presets.length&&t.fields.label!=='hidden')nodes.push(el('strong','Bezeichnung'),labels);if(t.fields.label!=='hidden'&&t.allowCustomLabel!==false&&(!presets.length||custom))nodes.push(field('Freie Bezeichnung',label,v=>label=v));if(choices.length)nodes.push(select('Schließanlage',[['','Bitte wählen'],...choices.map(v=>[v,v])],system,v=>{system=v;permissions=[];form();}));if(t.fields.serial!=='hidden')nodes.push(field('Seriennummer',num,v=>num=v));const scan=raw=>{try{if(!raw||raw.startsWith('KM4'))throw Error('Bitte Gegenstandskennung scannen.');const value=t.format==='kleverkey'?kleverKey(raw,()=>confirm('Zwei Nullen an UID anhängen?')):raw;const error=serialError(value,t);if(error)throw Error(error);num=value;form();}catch(e){alert(e.message);}};if(t.scan)nodes.push(button('QR mit Kamera',async()=>{const {startQR}=await import('./capture.mjs');await startQR(scan);}));if(t.nfc&&isSecureContext&&'NDEFReader' in window)nodes.push(button('NFC lesen',async()=>{try{const {nfcRead}=await import('./terminal.mjs');scan(await nfcRead());}catch(e){alert(e.message);}}));const rights=cfg.permissions.filter(r=>permitted(r,{system,site:''})).map(r=>r.name);if(rights.length&&t.fields.permissions!=='hidden')nodes.push(el('strong','Berechtigungen'),multi(rights.map(v=>[v,v]),permissions,(v,on)=>permissions=updateList(permissions,v,on)));nodes.push(checkbox('Altbestand / zurückzufordern',old,v=>old=v),button('Abbrechen',()=>edit(p)),button('Bestand übernehmen',()=>{if(!num&&t.without)num='ohne Nummer';if(t.systemIds?.length&&!system)return alert('Schließanlage auswählen.');const error=t.fields.serial==='hidden'?'':serialError(num,t);if(error)return alert(error);const item={...makeItem(t,'issue',cfg),label,serial:num,system,permissions,state:'held',old};for(const [k,r] of Object.entries(t.fields))if(k!=='serial'&&r==='required'&&!(Array.isArray(item[k])?item[k].length:String(item[k]||'').trim()))return alert(ITEM_FIELDS[k]+' fehlt.');if(serial(item)&&project.people.some(q=>q.items.some(i=>i.state==='held'&&same(i,item))))return alert('Seriennummer bereits im Bestand.');p.items.push(item);mark();edit(p);},false));modal('Bestandsverwaltung / Bestand hinzufügen',...nodes);}form();}
let plan=null;
async function checkBooking(record,id,giverId,reuseSerial){
 if(!project)return true;
 if(!workspace()){show('Bitte eine zur Gliederung passende Bestandsdatei öffnen.',true);return false;}
 const snapshot=JSON.stringify(project), key=JSON.stringify([record.movements,record.people,record.id,record.mode,id,giverId,reuseSerial]);
 if(plan?.snapshot===snapshot&&plan.key===key)return true;
 plan=null;const decisions=[], additions=[], ids={person:id,giver:giverId};
 const owner=project, base=copy(project);
 for(const role of record.mode==='transfer'?['person','giver']:['person']){
   const p=record.people[role];
   if(ids[role]){try{matchPerson(base,p,ids[role]);}catch(e){show(e.message,true);return false;}continue;}
   const matches=personMatches(base,p);
   if(matches.length===1){ids[role]=matches[0].id;continue;}
   const choice=await resolveImportedPerson(base,p);
   if(!choice||project!==owner||JSON.stringify(project)!==snapshot)return false;
   if(choice.person){const q=choice.person;if(norm(q.name)!==norm(p.name)||norm(q.arno)!==norm(p.arno)||norm(q.employee)!==norm(p.employee)){show('Bitte geänderte Personendaten zuerst im Vorgang übernehmen.',true);return false;} additions.push(copy(q));base.people.push(copy(q));ids[role]=q.id;}
   else {const q=matchPerson(base,p,choice.id);if(norm(q.name)!==norm(p.name)){show('Bitte die vorhandene Person direkt im Formular auswählen.',true);return false;}ids[role]=q.id;}
 }
 if(ids.giver&&ids.giver===ids.person){show('Abgebende und empfangende Person sind identisch.',true);return false;}
 for(;;){let index=0,pending;const pause={};const draft=copy(base);
 try{applyRecord(draft,record,ids.person,(...args)=>{if(index<decisions.length)return decisions[index++];pending=args;throw pause;},ids.giver,reuseSerial);
 if(project!==owner||JSON.stringify(project)!==snapshot)throw Error('Projekt wurde verändert. Bitte erneut prüfen.');
 plan={snapshot,key,decisions,additions,ids};return true;
 }catch(e){if(e!==pause){show('Bestand NICHT aktualisiert: '+e.message,true);return false;}const choice=await resolveImportedReturn(...pending);if(choice===null)return false;decisions.push(choice);if(JSON.stringify(project)!==snapshot)return false;}
 }
}
return {open:draw, saveDirect:after=>save({direct:true,after}), ensureWrite,persist,requireSignatureProject,signatureCheckpoint,signatureDownload,mark,hasHandle:()=>!!handle,encrypted:()=>!!password, workspace,isLost,booking,isSaved:id=>!dirty&&savedIds.has(id),
 updateBooking(owner,id,value){if(workspace()!==owner)return;const row=owner.records.find(r=>r.id===id);if(row){row.kleverkey=copy(value);mark();}},
 status:()=>project?.organization===profile().name?project.name:'Nicht geöffnet', loadWorkspace:async(f,pw,h)=>{if(!guard())throw Error('Projektwechsel abgebrochen.');if(f.size>64*1024*1024)throw Error('Die Bestandsdatei ist zu groß.');const loading=load(await f.text(),pw,true);pw=undefined;const recovered=await loading;handle=h||null;onChange();return recovered;}, closeWorkspace:()=>{if(dirty)throw Error('Bitte Projekt zuerst speichern.');project=null;password=null;handle=null;fileDigest=null;recoverySeen=null;},dirty:()=>dirty,people:()=>project?.organization===profile().name?project.people:[],checkBooking,async complete(record,id,giverId,kleverkey,quiet=false,documentOptions){if(!project)return true;const reuseSerial=kleverkey?.intent?.next?.assigned?kleverkey.intent.next.serial:undefined;if(!await checkBooking(record,id,giverId,reuseSerial))return false;try{let index=0;const draft=copy(project);draft.people.push(...copy(plan.additions));if(applyRecord(draft,record,plan.ids.person,()=>plan.decisions[index++],plan.ids.giver,reuseSerial)){Object.assign(project,draft);project.records.at(-1).kleverkey=copy(kleverkey||{status:'none'});if(documentOptions)project.records.at(-1).documentOptions=copy(documentOptions);plan=null;mark();if(!quiet)saveNotice("Bestand aktualisiert","✓ Bestand erfolgreich aktualisiert. Möchtest du die Projektdatei jetzt speichern?",button("Jetzt speichern",save,false),button("Später speichern",closeSave));}else {
 const existing=project.records.find(r=>r.id===record.id);
 if(kleverkey?.intent&&JSON.stringify(existing?.kleverkey?.intent)!==JSON.stringify(kleverkey.intent)){
   show('Diese Vorgangsnummer ist bereits mit anderen KleverKey-Daten gebucht.',true);
   return false;
 }
 show('Vorgang bereits im Bestand erfasst.');
 }return true;}catch(e){show("Bestand NICHT aktualisiert: "+e.message,true);return false;}}};}
