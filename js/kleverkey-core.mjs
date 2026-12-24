import {operatorCredential,operatorState,remember,serverAccount,serverHeaders} from './server-account.mjs';
import {idleMinutes,observeActivity} from './idle-policy.mjs';
import {planKleverKey,groupIds,groupLabel,collectPages,executeBooking} from './kk-plan.mjs';
import {el,button,field,select,dialogLayout,group,label,confirmCritical,searchField,searchMatch,loadingNotice,animateTabs} from './ui.mjs';
import {decryptProject} from './project-files.mjs';
const storage='km5-kleverkey:'+location.pathname;
let snapshots=new Map(), activeProfile='', secret=null, timer, generation=0;
let operatorToken='', controller=new AbortController(), executing=false;
let deadline=0, inFlight=0, activityTimer, activitySent=0, activityBusy=false;
const resources=[['organization','Organisation'],['users','Benutzer'],['access-groups','Zutrittsgruppen'],['locks','Schlösser'],['devices/smart-cards','Transponder und Zutrittskarten'],['permissions','Einzelberechtigungen']];
export const kkMode = profile => secret && activeProfile===profile.id && operatorToken ? 'production' : 'test';
export const kkModeLabel = profile => kkMode(profile)==='production' ? 'PRODUKTIVMODUS · echte KleverKey-Buchung' : 'Testmodus · Simulation';
function lock(){
 const token=operatorToken;
 operatorToken='';generation++;controller.abort();controller=new AbortController();
 secret=null;snapshots.clear();clearTimeout(timer);clearTimeout(activityTimer);deadline=0;inFlight=0;activitySent=0;activityBusy=false;
 if(token)server({action:'lock',token},{keepalive:true}).catch(()=>{});
 document.dispatchEvent(new Event('kk-locked'));
}
let minutes=15;
function expired(){return !!secret && !executing && !inFlight && Date.now()>=deadline;}
function checkIdle(){
 if(!secret)return;
 if(expired()){lock();return;}
 clearTimeout(timer);
 timer=setTimeout(checkIdle,executing||inFlight?1000:Math.max(1,deadline-Date.now()));
}
function touch(){if(!secret)return;deadline=Date.now()+minutes*60000;checkIdle();}
export function setLockMinutes(v){
 if(expired())lock();
 minutes=idleMinutes(v);
 if(secret){touch();queueActivity(true);}
}
// A trailing activity update preserves the last actual interaction even when
// input events arrive in bursts. No periodic keepalive while nobody is using it.
function queueActivity(immediate=false){
 if(!operatorToken||!secret)return;
 clearTimeout(activityTimer);
 const g=generation;
 activityTimer=setTimeout(async()=>{
   if(g!==generation||!operatorToken||!secret)return;
   if(expired()){lock();return;}
   if(activityBusy){activityTimer=setTimeout(()=>queueActivity(),250);return;}
   activityBusy=true;activitySent=Date.now();
   const token=operatorToken,selected=minutes;
   try{await api({action:'activity',token,idleMinutes:selected},{activity:true});}
   catch(e){if(g===generation&&token===operatorToken&&e.sessionExpired)lock();}
   finally{if(g===generation){activityBusy=false;if(minutes!==selected)queueActivity(true);}}
 },immediate?0:Math.max(0,5000-(Date.now()-activitySent)));
}
observeActivity(document,event=>{if(!secret||event.target?.closest?.('#remoteDialog'))return;if(expired()){lock();return;}touch();queueActivity();});
document.addEventListener('visibilitychange',()=>{if(!document.hidden)checkIdle();});
addEventListener('pageshow',checkIdle);
export const lockKleverKey=lock;
export function kkStatus(profile){return secret&&activeProfile===profile.id?'Entsperrt · Organisation '+secret.organization+' · '+kkModeLabel(profile)+' · '+rows(snapshots.get('users')).length+' Benutzer · '+rows(snapshots.get('devices/smart-cards')).length+' Medien':'Gesperrt';}
export async function importApiFile(file,password,confirmPassword) {
 if(!file||file.size>16384)throw Error('Ungültige API-Datei.');
 const v=JSON.parse(await file.text());
 if(v.format!=='km-api-encrypted'||v.version!==1)throw Error('Keine API-Datei.');
 const data=validate(await decryptProject(v,password));
 await serverAccount('api',{organization:data.organization,apiKey:data.apiKey,confirmPassword});
}
export async function unlockWorkspace(profile,file,password,confirmPassword){
 if(!operatorState())await operatorCredential();
 if(file)await importApiFile(file,password,confirmPassword);
 const start=generation;
 const connection=await server({action:'connection'},{signal:AbortSignal.timeout(15000)});
 if(start!==generation)throw Error('Schnittstelle gesperrt.');
 if(!connection?.organization)throw Error('KleverKey zuerst in den Schnittstellen auf dem Server einrichten.');
 lock();activeProfile=profile.id;secret=connection;touch();
 const g=generation;
 try {
   for(const [resource] of resources){
     const result=await readResource(resource);
     if(g!==generation)throw Error('Schnittstelle gesperrt.');
     snapshots.set(resource,result);
   }
 }catch(e){if(g===generation)lock();throw e;}
}
export async function deactivateKleverKey() {
 if(executing)throw Error('Bitte die laufende Buchung zuerst abschließen.');
 const token=operatorToken;
 clearTimeout(activityTimer);
 if(token)await server({action:'lock',token},{signal:AbortSignal.timeout(15000)});
 if(operatorToken===token)operatorToken='';
}
export async function activateKleverKey(profile){
 if(!globalThis.isSecureContext)throw Error('Für den Produktivmodus ist eine sichere HTTPS-Verbindung erforderlich.');
 await operatorCredential();
 if(!secret||activeProfile!==profile.id)await unlockWorkspace(profile);
 if(secret.role==='reader')throw Error('Leser dürfen keine KleverKey-Buchungen ausführen.');
 if(operatorToken)return;
 const g=generation;
 const body={action:'activate',idleMinutes:minutes};
 const data=await api(body);
 if(g!==generation)throw Error('Schnittstelle gesperrt.');
 if(!isGrant(data?.token))throw Error('Betreibersitzung wurde nicht bestätigt.');
 operatorToken=data.token;
 activitySent=Date.now();
 touch();
 if(body.idleMinutes!==minutes)queueActivity(true);
}

const isGrant=value=>typeof value==='string'&&/^[a-f0-9]{64}$/.test(value);
function validate(v){
 if(v?.provider!=='kleverkey'||!/^\d{1,20}$/.test(v.organization)||typeof v.apiKey!=='string'||
    !/^[!-~]{8,512}$/.test(v.apiKey)||(v.operatorGrant!==undefined&&!isGrant(v.operatorGrant))){
   throw Error('Ungültige Verbindungsdaten.');
 }
 return v;
}
function read(){try{return JSON.parse(localStorage.getItem(storage)||'{}')}catch{return {}}}
let serverBindings=null;
export const exportBindings=local=>structuredClone(local?read():(serverBindings??read()));
export const useBindings=value=>{serverBindings=value?structuredClone(value):null;};
export function binding(profile,item){return (serverBindings??read())[profile.id]?.bindings?.[item.type]||'';}
const rows=v=>Array.isArray(v)?v:Array.isArray(v?.items)?v.items:[];
const complete=v=>Number.isInteger(v?.totalItems)&&rows(v).length===v.totalItems;
const name=u=>[u?.firstName,u?.lastName].filter(Boolean).join(' ')||u?.name||'Unbekannt';
export function liveGroups(profile){
 if(!secret||activeProfile!==profile.id)return null;
 const data=snapshots.get('access-groups');if(!complete(data))return null;
 const groups=rows(data);if(groups.some(g=>g.id==null||typeof g.name!=='string'||!g.name.trim())||new Set(groups.map(g=>String(g.id))).size!==groups.length)return null;
 return groups.map(g=>({id:g.id,name:g.name,users:g.users}));
}
export function existingGroups(profile,person,userId){
 const groups=liveGroups(profile), data=snapshots.get('users');if(!groups||!complete(data))return null;
 const norm=v=>String(v??'').trim().normalize('NFC').toLocaleLowerCase('de');
 const matches=rows(data).filter(u=>norm(name(u))===norm(person.name)&&(!userId||u.id===userId));if(matches.length!==1)return null;
 try{const ids=groupIds(matches[0].id,groups);return groups.filter(g=>ids.includes(g.id)).map(groupLabel);}catch{return null;}
}
export function lookup(profile,item){if(!secret||activeProfile!==profile.id||binding(profile,item)!=='kleverkey'||!item.serial)return '';const data=snapshots.get('devices/smart-cards');if(!data)return '';const found=rows(data).filter(x=>String(x.deviceHexId||'').trim().toUpperCase()===String(item.serial).trim().toUpperCase());return found.length===1?'KleverKey (letzter Abruf): '+(found[0].user?'Zugeordnet: '+name(found[0].user):'Keine Benutzerzuordnung gemeldet'):found.length>1?'KleverKey: Mehrdeutige Kennung':complete(data)?'KleverKey: Nicht in abgerufener Liste':'KleverKey: Liste unvollständig';}
async function server(body,options={}) {
 let r;
 try {
   r=await fetch('kleverkey.php',{method:'POST',cache:'no-store',credentials:'same-origin',redirect:'error',
     headers:serverHeaders,body:JSON.stringify(body),...options});
 } catch {
   throw Error(options.signal?.aborted?'Schnittstelle gesperrt.':'Netzwerkverbindung zu KleverKey unterbrochen.');
 }
 let j;
 try { j=await r.json(); } catch { throw Error('Schnittstelle lieferte keine vollständige Antwort (HTTP '+r.status+').'); }
 if(!r.ok||!j||j.error){
   const error=Error(j?.error||'HTTP '+r.status);
   error.manual=r.status===412;
   error.sessionExpired=j?.sessionExpired===true||r.status===401;
   error.definitive=[400,401,403,404,405,429].includes(j?.upstream)||[400,401,403,405,409,413,415].includes(r.status);
   throw error;
 }
 if(!Object.hasOwn(j,'data'))throw Error('Schnittstelle lieferte keine vollständige Antwort.');
 return j.data;
}
async function api(body,{activity=false}={}) {
 if(expired())lock();
 if(!secret)throw Error('KleverKey zuerst entsperren.');
 const g=generation,token=operatorToken;
 if(!activity){inFlight++;touch();}
 if(operatorToken&&(body.action===undefined||body.action==='read'))body={...body,token:operatorToken};
 try{
   return await server(body,{signal:controller.signal});
 }catch(e){if(g===generation&&token===operatorToken&&e.sessionExpired)lock();throw e;}
 finally{
   if(g===generation&&!activity){inFlight--;touch();}
 }
}
async function readResource(resource) {
 if(resource==='organization'){
   const org=secret?.organization;
   const data=await api({resource});
   if(String(data?.id)!==String(org))throw Error('Die KleverKey-Organisation wurde nicht bestätigt.');
   return {items:[data],totalItems:1};
 }
 return collectPages((page,pageSize)=>api({resource,page,pageSize}));
}
async function freshState(profile) {
 const g=generation;
 if(expired())lock();
 if(!secret||activeProfile!==profile.id)throw Error('KleverKey-Verbindung zuerst entsperren.');
 touch();
 for(const resource of ['users','devices/smart-cards','access-groups','permissions']){
   const data=await readResource(resource);
   if(g!==generation)throw Error('Schnittstelle gesperrt.');
   snapshots.set(resource,data);
 }
 return {users:rows(snapshots.get('users')),cards:rows(snapshots.get('devices/smart-cards')),
   groups:rows(snapshots.get('access-groups')),permissions:rows(snapshots.get('permissions'))};
}
export function openKleverKey(profile,dialog,render){
 if(activeProfile!==profile.id){lock();activeProfile=profile.id;}
 const all=exportBindings(),cfg=all[profile.id]||{bindings:{}};all[profile.id]=cfg;cfg.bindings??={};const save=async()=>{
   const state=(await import('./server-account.mjs')).operatorState();
   if(state?.shared){
     try {
       const next=await serverAccount('save',{revision:state.revision,shared:{...state.shared,bindings:all}});
       useBindings(all);remember(next);
     }catch(error){feedback.textContent=error.message;}
   } else localStorage.setItem(storage,JSON.stringify(all));
 };
 const feedback=el('p',secret?'Verbunden · Organisation '+secret.organization+' · '+kkModeLabel(profile):'KleverKey ist getrennt.');const output=el('div');const password=el('input');password.type='password';password.autocomplete='off';const repeat=el('input');repeat.type='password';repeat.autocomplete='off';const keyInput=el('input');keyInput.type='password';keyInput.autocomplete='off';const org=el('input');org.inputMode='numeric';org.value=secret?.organization||'';const file=el('input');file.type='file';file.accept='.json';
 let current='users',query='',busy=false;
 const paint=()=>{output.replaceChildren();const v=snapshots.get(current);if(!v)return;output.append(el('h3',resources.find(x=>x[0]===current)[1]),el('p',rows(v).length+' geladen / '+(v.totalItems??'?')+' gemeldet'+(complete(v)?' – Anzahl vollständig':' – Vollständigkeit nicht bestätigt')));const list=el('div');for(const x of rows(v)){let t=current==='users'?name(x)+' · ID '+x.id:current==='devices/smart-cards'?String(x.deviceHexId||x.name)+' · '+(x.user?name(x.user):'Keine Zuordnung gemeldet'):current==='permissions'?name(x.lock)+' · Berechtigung '+x.id:name(x)+(current==='access-groups'?' · '+(x.locks?.length??'?')+' Schlösser':'');if(searchMatch(query,t,x.id,x.deviceHexId,x.email,x.user?.id)){
    const line=el('p',t);list.append(line);
    if(current==='users'&&x.type===2&&secret?.role==='admin'&&kkMode(profile)==='production'&&complete(snapshots.get('devices/smart-cards'))&&
      !rows(snapshots.get('devices/smart-cards')).some(card=>card.user?.id===x.id)){
      const remove=button('Benutzer löschen',async()=>{
        if(!await confirmCritical(name(x)+' [#'+x.id+'] aus KleverKey löschen?'))return;
        remove.disabled=true;
        try{
          await api({action:'approveDelete',token:operatorToken,userId:x.id});
          await api({action:'deleteUser',token:operatorToken,userId:x.id});
          await run();
        }
        catch(error){feedback.textContent=error.message;}finally{remove.disabled=false;}
      });line.append(' ',remove);
    }
  }}if(!list.childElementCount)list.append(el('p','Keine passenden Einträge.'));output.append(list);};
 const run=async()=>{if(busy)return;if(!secret){feedback.textContent='Bitte KleverKey verbinden.';return;}busy=true;const g=generation;output.replaceChildren(loadingNotice('KleverKey-Daten werden synchronisiert …'));snapshots.clear();if(expired()){lock();busy=false;return;}touch();try{const organization=secret.organization;for(const [r,n] of resources){if(g!==generation)return;feedback.textContent='Organisation '+organization+': Lade '+n+' …';const result=await readResource(r);if(g!==generation)return;snapshots.set(r,result);}feedback.textContent='Organisation '+organization+' – Abruf abgeschlossen.';}catch(e){if(g===generation)feedback.textContent=e.message;}finally{busy=false;paint();}};
 const saveServer=async()=>{
   if(busy)return;
   busy=true;
   try {
     const actor=await operatorCredential();
     if(actor.role!=='admin')throw Error('Nur Administratoren verwalten API-Zugangsdaten.');
     if(file.files[0])await importApiFile(file.files[0],password.value,repeat.value);
     else await serverAccount('api',{organization:org.value.trim(),apiKey:keyInput.value.trim(),confirmPassword:repeat.value});
     feedback.textContent='API-Zugangsdaten auf dem Server gespeichert. Jetzt die Verbindung prüfen.';
   }catch(error){feedback.textContent=error.message;}finally{busy=false;password.value=repeat.value=keyInput.value='';file.value='';}
 };
 const unlock=async()=>{
   if(busy)return;
   busy=true;
   try{output.replaceChildren(loadingNotice('KleverKey wird verbunden …'));await unlockWorkspace(profile);org.value=secret.organization;}
   catch(error){feedback.textContent=error.message;}
   finally{busy=false;}
   if(secret)await run();else paint();
 };
 const logout=()=>{lock();feedback.textContent='Schnittstelle gesperrt.';};
 document.addEventListener('kk-locked',()=>{output.replaceChildren();feedback.textContent='Schnittstelle gesperrt.';},{signal:(()=>{dialog._kkAbort?.abort();dialog._kkAbort=new AbortController();return dialog._kkAbort.signal;})()});
 const modeStatus=el('p',kkModeLabel(profile));
 modeStatus.className='kk-mode-status';
 modeStatus.setAttribute('role','status');
 document.addEventListener('kk-locked',()=>modeStatus.textContent=kkModeLabel(profile),{signal:dialog._kkAbort.signal});
 const resourceTabs=group();resourceTabs.classList.add('inv-nav');
 const drawTabs=()=>{
   animateTabs(resourceTabs);
   resourceTabs.replaceChildren(...resources.map(([key,title])=>{
     const node=button(title,()=>{current=key;drawTabs();paint();});
     node.setAttribute('aria-current',String(key===current));return node;
   }));
 };
 drawTabs();
 dialogLayout(dialog,'Schnittstellen – KleverKey',[el('p','KleverKey-Zugangsdaten werden geschützt auf dem Server gespeichert. Für den Import einer vorhandenen API-Datei das bisherige Dateipasswort verwenden.'),label('Organisations-ID',org),label('API-Key (bei Änderung neu eingeben)',keyInput),label('API-Dateipasswort',password),label('Administratorpasswort bestätigen',repeat),label('Vorhandene API-Datei',file),button('Zugangsdaten auf dem Server speichern',saveServer),group(button('Verbinden und prüfen',unlock),button('Synchronisieren',run),button('Sperren',logout)),el('h3','Ausführungsmodus'),modeStatus,el('p','Den Modus im Hauptfenster wechseln.'),el('h3','Schließmedien zuordnen'),...profile.types.map(t=>select(t.name,[['','Keine Schnittstelle'],['kleverkey','KleverKey']],cfg.bindings[t.id]||'',v=>{cfg.bindings[t.id]=v;save();})),resourceTabs,searchField('Liste durchsuchen',v=>{query=v;paint();}),feedback,output],{actions:[button('Schließen',()=>{password.value=repeat.value=keyInput.value='';dialog.close();render();})]});dialog.oncancel=null;dialog.classList.remove('compact-save','inventory-workspace');dialog.classList.add('large-dialog');if(!dialog.open)dialog.showModal();paint();
}

export async function preflight(profile,tx,options={}) {
 const items=tx.items.filter(i=>binding(profile,i)==='kleverkey');
 if(!items.length)return {errors:[],actions:[]};
 try {
   const state=await freshState(profile);
   return planKleverKey(tx,items,state,{...options,organization:String(secret?.organization),mode:kkMode(profile)});
 } catch(e){return {errors:[e.message],actions:[]};}
}

export async function runKleverKey(profile,booking,save,lost,workspace,attest,onStage=()=>{}) {
 if(executing)throw Error('Eine KleverKey-Buchung läuft bereits.');
 if(expired())lock();
 const g=generation;
 const notifyStage=step=>{try{onStage(step);}catch(error){console.warn('Buchungsanzeige:',error.message);}};
 const allowed=intent=>g===generation && kkMode(profile)==='production' &&
   String(secret?.organization)===intent.organization && workspace();
 if(!allowed(booking.intent))throw Error('Produktivmodus, passende Organisation und geöffnetes Projekt erforderlich.');
 executing=true;
 try {
   const run=async()=>{
     const actor=operatorState();
     const submit=operation=>{
       if(!allowed(booking.intent))throw Error('KleverKey-Buchung wurde gesperrt.');
       return api({...operation,mode:'production',token:operatorToken,transaction:booking.intent.transaction,pdfDigest:booking.pdfDigest});
     };
     if(typeof booking.pdfDigest!=='string'||!/^[a-f0-9]{64}$/.test(booking.pdfDigest))throw Error('Prüfwert des unterschriebenen PDF fehlt.');
     const intent={intent:booking.intent,proof:booking.proof};
     notifyStage('approval');
     const pending=await submit({action:'prepareApproval',...intent});
     if(pending?.attested===true)await submit({action:'approve',...intent});
     else {
       if(!isGrant(pending?.challenge)||pending.transaction!==booking.intent.transaction||pending.digest!==booking.pdfDigest||
         !Array.isArray(pending.roles))throw Error('Die persönliche Buchungsfreigabe konnte nicht vorbereitet werden.');
       let password=await attest(pending);
       if(!password)throw Error('KleverKey-Freigabe abgebrochen. Der gespeicherte Vorgang kann später fortgesetzt werden.');
       try {await submit({action:'approve',...intent,challenge:pending.challenge,password});}
       finally {password='';}
     }
     notifyStage('recover');
     const history=await submit({action:'recover',groupIds:booking.intent.automaticGroups?[...new Set([...booking.intent.prior,...booking.intent.desired])]:[]});
     if(!history||typeof history!=='object'||Array.isArray(history))throw Error('Früherer Ausführungsstatus konnte nicht gelesen werden.');
     const progress={...booking.progress};
     for(const [operation,status] of Object.entries(history)){
       const step=['generic','claim'].includes(operation)?'register':operation;
       if(status==='manual')progress[step]='manual';
       else if(status==='done'&&['assign','detach'].includes(step))progress[step]='done';
       else if(!progress[step])progress[step]='attempted';
     }
     return executeBooking({...booking,progress},{read:()=>freshState(profile),save:next=>save({
       ...next,operator:actor?.user??null,organization:booking.intent.organization
     }),lost,allowed,write:submit,onStage:notifyStage});
   };
   if(navigator.locks?.request) {
     return await navigator.locks.request('km-kk-'+booking.intent.organization,{ifAvailable:true},lock=>{
       if(!lock)throw Error('KleverKey wird bereits in einem anderen Tab bearbeitet.');
       return run();
     });
   }
   return await run();
 } finally {executing=false;if(g===generation&&secret){touch();queueActivity(true);}}
}
