import {isCapabilityCode} from './model-core.mjs';
import {operatorCredential,operatorState,serverHeaders} from './server-account.mjs';
import {idleMinutes,idleOptions,observeActivity} from './idle-policy.mjs';
import {reviewView,validSigningReview} from './signing-review.mjs';
import {VERSION} from './model-core.mjs';
import {relay,hex,unhex,b64,unb64} from './relay.mjs';
import {qrMatrix,QR_PREFIX} from './formats.mjs';
import {initSig,clearSig,openPad,closePad,startQR,stopQR} from './capture.mjs';
import {byId,el,button,group,field,notice as setNotice,animateTabs} from './ui.mjs';

const remote=byId('remoteDialog'), status=byId('remoteStatus'), display=byId('pairQR');
const wait=ms=>new Promise(resolve=>setTimeout(resolve,ms));
const generate=n=>hex(crypto.getRandomValues(new Uint8Array(n)));
const textEncoder=new TextEncoder();
const textDecoder=new TextDecoder('utf-8',{fatal:true});
const importKey=raw=>crypto.subtle.importKey('raw',unhex(raw),'AES-GCM',false,['encrypt','decrypt']);
const call=(session,action,data)=>relay(action,session.id,session.auth,data);
// Actual use renews the server-authoritative terminal connection. Empty
// status/get/result/freeget polls never renew it. Each peer tracks its own
// throttling, not an independent competing expiration clock.
function activityFor(session,isCurrent,onError){
 if(!session||session.once||session.idleTimeout===0)return;
 clearTimeout(session.activityTimer);
 session.activityTimer=setTimeout(async()=>{
   if(!isCurrent(session))return;
   if(session.activityBusy){session.activityTimer=setTimeout(()=>activityFor(session,isCurrent,onError),250);return;}
   session.activityBusy=true;session.activitySent=Date.now();
   try{await call(session,'activity');}
   catch(e){if(isCurrent(session)&&e.status===410)onError(e);}
   finally{session.activityBusy=false;}
 },Math.max(0,5000-(Date.now()-(session.activitySent??0))));
}
const context=(session,channel,job,seq)=>textEncoder.encode([session.id,channel,job,seq].join(':'));
const jobToken=job=>typeof job==='string'&&/^[a-f0-9]{24}$/.test(job);
async function pack(session,channel,payload) {
  const iv=crypto.getRandomValues(new Uint8Array(12));
  const ct=await crypto.subtle.encrypt({name:'AES-GCM',iv,additionalData:context(session,channel,payload.job,payload.seq)},session.key,textEncoder.encode(JSON.stringify(payload)));
  return {iv:b64(iv),ct:b64(ct),job:payload.job,seq:payload.seq};
}
async function unpack(session,channel,data) {
  if(typeof data?.iv!=='string'||typeof data?.ct!=='string'||data.iv.length!==16||data.ct.length>330000||!jobToken(data.job)||!Number.isInteger(data.seq)||data.seq<1) throw Error('Ungültige Terminalnachricht.');
  const plaintext=await crypto.subtle.decrypt({name:'AES-GCM',iv:unb64(data.iv),additionalData:context(session,channel,data.job,data.seq)},session.key,unb64(data.ct));
  const value=JSON.parse(textDecoder.decode(plaintext));
  if(value.job!==data.job||value.seq!==data.seq)throw Error('Auftragsbezug der Terminalnachricht unzulässig.');
  return value;
}
function drawPair(url) {
  const matrix=qrMatrix(url,73),unit=5;
  display.width=display.height=(matrix.size+8)*unit;
  const ctx=display.getContext('2d');
  ctx.fillStyle='#fff';ctx.fillRect(0,0,display.width,display.height);
  ctx.fillStyle='#000';
  for(let row=0;row<matrix.size;row++) for(let col=0;col<matrix.size;col++) if(matrix.dark(row,col)) ctx.fillRect((col+4)*unit,(row+4)*unit,unit,unit);
  display.hidden=false;
}
async function nfcRead() {
  if(!('NDEFReader' in window)||!window.isSecureContext) throw Error('Web-NFC ist in diesem Browser nicht verfügbar.');
  const controller=new AbortController();
  const timer=setTimeout(()=>controller.abort(),20000);
  try {
    const reader=new NDEFReader();
    const result=new Promise((resolve,reject)=>{
      controller.signal.addEventListener('abort',()=>reject(Error('Kein kompatibles NFC-Medium gelesen.')),{once:true});
      reader.addEventListener('reading',event=>event.serialNumber?resolve(event.serialNumber):reject(Error('Das Medium stellt keine lesbare UID bereit.')),{once:true});
      reader.addEventListener('readingerror',()=>reject(Error('NFC-Medium konnte nicht gelesen werden.')),{once:true});
    });
    try {await reader.scan({signal:controller.signal});return await result;}
    catch(error) {result.catch(()=>{});throw error;}
  } finally {clearTimeout(timer);controller.abort();}
}
export {nfcRead};

export function desktopTerminal({state,onScan,policy,organization}) {
  let session=null,pending=null,generation=0,jobPending=null,cancelInFlight=null;
  const timeoutKey='km-terminal-idle-minutes:'+location.pathname;
  const linkField=byId('terminalOneTimeLink');
  const copyLink=byId('terminalOneTimeCopy');
  const pairLink=byId('terminalPairLink');
  const copyPair=byId('terminalPairCopy');
  function clearLink() {linkField.hidden=copyLink.hidden=true;linkField.value=pairLink.value='';display.hidden=true;}
  copyPair.onclick=async()=>{
    try {await navigator.clipboard.writeText(pairLink.value);status.textContent='Verbindungslink kopiert.';}
    catch {pairLink.focus();pairLink.select();}
  };
  copyLink.onclick=async()=>{
    try {await navigator.clipboard.writeText(linkField.value);status.textContent='Einmal-Link kopiert. Nur der vorgesehenen Person übergeben.';}
    catch {linkField.focus();linkField.select();}
  };
  const watchers=[];
  const signal=text=>{state(text,!!session);for(const fn of watchers)fn(!!session);};
  function show(title,message) {
    clearLink();
    remote.querySelector('h2').textContent=title;
    byId('terminalAppHelp').hidden=true;
    status.textContent=message;
    if(!remote.open) remote.showModal();
  }
  async function disconnect() {
    generation++;
    const previous=[session,pending].filter(Boolean);
    session=null;pending=null;
    for(const old of previous)clearTimeout(old.activityTimer);
    clearLink();
    if(remote.open) remote.close();
    signal('Terminal nicht verbunden');
    for(const old of previous)await call(old,'close').catch(()=>{});
  }
  async function cancel() {
    generation++;
    const activeJob=jobPending,opening=pending;
    jobPending=null;pending=null;
    if(remote.open)remote.close();
    clearLink();
    if(!activeJob&&!opening)return cancelInFlight;
    if(activeJob)activeJob.cancelled=true;
    const cleanup=(async()=>{
      await cancelInFlight;
      await activeJob?.inFlight?.catch(()=>{});
      if(opening)await closeSession(opening);
      else if(activeJob)await call(activeJob.session,'cancel',{job:activeJob.job}).catch(()=>{});
    })();
    cancelInFlight=cleanup;
    try {await cleanup;}
    finally {if(cancelInFlight===cleanup)cancelInFlight=null;}
  }
  byId('remoteCancel').onclick=cancel;
  remote.oncancel=event=>{event.preventDefault();cancel();};
  addEventListener('offline',()=>{if(session||pending){disconnect();signal('Mobil-Terminal offline. Bitte bei Verbindung erneut koppeln.');}});
  addEventListener('pagehide',()=>{
    for(const old of [session,pending].filter(Boolean))fetch('schluessel-signatur.php',{method:'POST',headers:serverHeaders,
      keepalive:true,cache:'no-store',body:JSON.stringify({action:'close',id:old.id,auth:old.auth})}).catch(()=>{});
  });
  async function watch(current) {
    while(session===current) {
      await wait(1400);
      if(session!==current||jobPending)continue;
      try {
        const {data}=await call(current,'freeget');
        if(!data)continue;
        const scan=await unpack(current,'scan',data);
        if(scan.seq<=current.scanSeq||!validScan(scan.value,scan.source))continue;
        current.scanSeq=scan.seq;
        if(session!==current) return;
        try {await onScan(scan.value,scan.source);} catch(error) {signal(error.message);}
      } catch(error) {
        if(session===current&&error.status===401){
          signal('Bitte erneut anmelden, um das gekoppelte Terminal weiter zu nutzen.');
          await wait(4000);
        }else if(session===current){await disconnect();signal(error.message);}
      }
    }
  }
  async function createSession(current,once) {
    const secret=generate(32),mobile=generate(32);
    current.key=await importKey(secret);
    const verifier=await crypto.subtle.digest('SHA-256',textEncoder.encode(mobile));
    const name=organization?.()??'';
    const meta=await pack(current,'organization',{job:generate(12),seq:1,name});
    await call(current,'create',{protocol:2,mobile:hex(new Uint8Array(verifier)),once,idleTimeout:once?300:(current.idleTimeout??300),policy:policy(),meta});
    const url=new URL(location.pathname,location.origin);
    url.hash=(once?'terminal4once=':'terminal4=')+[current.id,mobile,secret].join('.');
    return url.href;
  }
  function closeSession(current) {
    clearTimeout(current.activityTimer);
    current.closing??=Promise.resolve(current.creating).then(()=>call(current,'close')).catch(()=>{});
    return current.closing;
  }
  function newSession() {
    if(!isSecureContext||!crypto.subtle||navigator.onLine===false) throw Error('Mobil-Terminal benötigt HTTPS und eine Serververbindung.');
    return {id:generate(16),auth:generate(32),key:null,requestSeq:0,scanSeq:0};
  }
  async function chooseTimeout() {
    show('Mobil-Terminal koppeln','Wie lange soll das Terminal ohne Aktivität verbunden bleiben?');
    const area=el('div'), label=el('label','Verbindungsdauer'), select=el('select');
    select.id='terminalIdleTimeout';label.htmlFor=select.id;
    for(const [value,text] of idleOptions(true)) {
      const option=el('option',text);option.value=String(value*60);select.append(option);
    }
    try{select.value=String((operatorState()?.personal.terminalMinutes??idleMinutes(localStorage.getItem(timeoutKey),5,true))*60);}catch{}
    const chosen=await new Promise(resolve=>{
      const finish=value=>{remote.removeEventListener('close',closed);area.remove();resolve(value);};
      const closed=()=>finish(null);
      remote.addEventListener('close',closed,{once:true});
      area.append(label,select,button('Kopplung starten',()=>finish(Number(select.value)),false));
      status.after(area);
    });
    return chosen;
  }
  async function connect() {
    if(session) return session;
    if(pending||remote.open) return null;
    const choice=await chooseTimeout();
    if(choice===null)return null;
    try{localStorage.setItem(timeoutKey,String(choice/60));}catch{}
    const run=++generation,current=newSession();
    current.idleTimeout=choice;
    pending=current;
    show('Mobil-Terminal koppeln','Verbindung wird aufgebaut …');
    try {
      current.creating=createSession(current,false);
      const url=await current.creating;
      if(run!==generation)return null;
      drawPair(url);pairLink.value=url;byId('terminalAppHelp').hidden=false;
      status.textContent='QR-Code am Smartphone öffnen. '+(choice===0?'Ohne Inaktivitätsgrenze. Nach spätestens acht Stunden erneut koppeln.':`Automatische Trennung nach ${choice/60} Minuten ohne Aktivität.`);
      const end=Date.now()+120000;
      while(run===generation&&Date.now()<end) {
        await wait(1000);
        if(run!==generation)break;
        const result=await call(current,'status',{protocol:2});
        if(result.ready&&run===generation) {
          session=current;pending=null;clearLink();remote.close();signal('Terminal verbunden · '+(choice===0?'dauerhaft':choice/60+' Minuten Inaktivität'));watch(current);return session;
        }
      }
      if(run===generation)throw Error('Zeit für die Kopplung abgelaufen.');
      return null;
    } catch(error) {
      if(run===generation) {remote.close();throw error;}
      return null;
    } finally {
      if(pending===current)pending=null;
      if(session!==current)await closeSession(current);
    }
  }
  async function request(spec,once=false) {
    if(cancelInFlight)await cancelInFlight;
    if(jobPending||pending||(once&&spec.kind!=='sign'))return null;
    await operatorCredential();
    const current=once?newSession():await connect();
    if(!current||jobPending)return null;
    const run=++generation,job=generate(12),seq=++current.requestSeq;
    let consumed=false;
    const activeJob={session:current,job};
    jobPending=activeJob;
    if(once)pending=current;
    show(once?'Einmal-Link zur Unterschrift':spec.kind==='sign'?'Mit Smartphone unterschreiben':'Mit Smartphone scannen',
      'Warte auf Bestätigung am Mobil-Terminal …');
    try {
      if(once)current.creating=createSession(current,true);
      const url=once?await current.creating:null;
      if(run!==generation)return null;
      const payload=await pack(current,'request',{...spec,job,seq});
      if(run!==generation)return null;
      activeJob.inFlight=call(current,'request',payload);
      await activeJob.inFlight;
      if(once&&run===generation) {
        drawPair(url);linkField.value=url;linkField.hidden=copyLink.hidden=false;
        status.textContent='Einmal-Link nur der vorgesehenen Person übergeben. Er gilt für diese Rolle und einen Unterschriftsauftrag.';
      }
      const end=Date.now()+295000;
      while(run===generation&&Date.now()<end) {
        await wait(1100);
        if(run!==generation)break;
        activeJob.inFlight=call(current,'result',{job});
        let data;
        try {({data}=await activeJob.inFlight);}
        catch(error){
          if(error.status!==401)throw error;
          await operatorCredential();
          continue;
        }
        if(!data)continue;
        consumed=true;
        const result=await unpack(current,'result',data);
        if(run===generation&&result.seq===seq&&result.job===job&&result.kind===spec.kind&&result.role===spec.role)return result;
      }
      if(run===generation)throw Error('Zeit für den Terminal-Auftrag abgelaufen.');
      return null;
    } finally {
      if(!consumed&&!activeJob.cancelled) {
        if(once)await closeSession(current);
        else await call(current,'cancel',{job}).catch(()=>{});
      }
      if(jobPending===activeJob)jobPending=null;
      if(pending===current)pending=null;
      if(run===generation){clearLink();remote.close();}
    }
  }
  return {connect,disconnect,request,cancel,connected:()=>!!session,busy:()=>!!pending||!!jobPending||!!cancelInFlight,
    observe:fn=>watchers.push(fn)};
}

const pairPattern=/^#terminal4(once)?=([a-f0-9]{32})\.([a-f0-9]{64})\.([a-f0-9]{64})$/;
const installation=new URL('../',import.meta.url);
const terminalPage=new URL('terminal/',installation);
const validScan=(value,source)=>typeof value==='string'&&value.length<=2000&&!!value.trim()&&
  !isCapabilityCode(value)&&!/[\x00-\x1f\x7f]/.test(value)&&['qr','nfc','manual'].includes(source)&&
  (source!=='nfc'||/^[0-9a-f]{2,64}$/i.test(value)&&value.length%2===0);
const pairPaths=[installation.pathname,terminalPage.pathname].flatMap(path=>[path,path+'index.html',path.slice(0,-1)]);

export function pairFragment(raw) {
  if(typeof raw!=='string')throw Error('Ungültiger Kopplungscode.');
  const value=raw.trim();
  if(value.length>1000)throw Error('Der Kopplungslink ist zu lang.');
  if(pairPattern.test(value))return value;
  let url;
  try {url=new URL(value);}catch {}
  if(url&&url.origin===installation.origin&&!url.username&&!url.password&&!url.search&&pairPaths.includes(url.pathname)&&pairPattern.test(url.hash))
    return url.hash;
  throw Error('Ungültiger Kopplungscode. Bitte den Verbindungs-QR dieser Installation verwenden. Gegenstands-QRs dienen der Erfassung.');
}

export async function mobileTerminal(hash,{standalone=false}={}) {
  if(!standalone&&!pairPattern.test(hash))return false;
  if(hash)history.replaceState(null,'',location.pathname);
  const workspace=byId('workspace');
  if(workspace)workspace.hidden=true;
  const panel=el('main'),heading=el('h1',standalone?'Malteser Mobil-Terminal':'KeyManager – Mobil-Terminal');
  const notice=el('p'),connection=el('p'),org=el('p'),modeStatus=el('p');
  const notify=(message,error=false)=>setNotice(notice,message,error);
  notice.className='dialog-message';
  notice.setAttribute('role','status');
  connection.className='terminal-connection';
  connection.setAttribute('role','status');
  const review=el('div');review.id='tmReview';
  const canvas=el('canvas');canvas.className='sig';initSig(canvas);
  const cacheKey='malteser-terminal:session:'+installation.pathname;
  let active=null,current=null,mode='scan',idleMode='scan',connecting=false,busy=false,completed='',pairScanning=false;
  const nfcAvailable=isSecureContext&&'NDEFReader' in window;
  const linkField=field('Verbindungslink','',()=>{}, {max:1000});
  const linkInput=linkField.querySelector('input');
  linkInput.autocomplete='off';linkInput.autocapitalize='off';linkInput.spellcheck=false;
  const pairScan=button('QR-Code zur Verbindung scannen',scanPair,false);
  const reconnect=button('Neu verbinden',scanPair);
  const pairManual=button('Mit Link verbinden',()=>acceptLink(linkInput.value));
  const pasteLink=button('Link aus Zwischenablage',async()=>{
    try {await acceptLink(await navigator.clipboard.readText());}
    catch {notify('Zwischenablage nicht verfügbar. Bitte den Verbindungslink manuell eingeben.',true);linkInput.focus();}
  });
  const pairing=el('section');pairing.className='terminal-pairing';
  const alternative=el('details');
  alternative.append(el('summary','Mit Verbindungslink koppeln'),linkField,group(pairManual,pasteLink));
  pairing.append(pairScan,alternative);
  const newScan=button(standalone?'QR-Code scannen':'QR-Kamera',()=>startQR(value=>sendScan(value,'qr')),false);
  const manual=field('Seriennummer oder Vorgangscode','',()=>{}, {max:2000});
  const sendManual=button('Eingabe übertragen',()=>sendScan(manual.querySelector('input').value,'manual'));
  const nfc=button(standalone?'NFC-Transponder einlesen':'NFC lesen',async()=>{
    const session=active;
    try {
      const value=await nfcRead();
      if(session===active)await sendScan(value,'nfc');
    }catch(error){if(session===active)notify(error.message,true);}
  });
  const scanActions=el('div');scanActions.className='terminal-entry';scanActions.append(group(newScan,nfc),manual,sendManual);
  const sign=button('Unterschreiben',()=>{if(active&&current?.kind==='sign'&&!busy)openPad(canvas);},false);
  canvas.onclick=sign.onclick;
  const send=button('Unterschrift übertragen',sendSignature,false);
  const signActions=group(sign,send);
  const scanTab=button('Scannen',()=>selectMode('scan'));
  const signTab=button('Unterschrift',()=>selectMode('sign'));
  const close=button(standalone?'Verbindung trennen':'Trennen',stop);
  const tabs=group(scanTab,signTab,reconnect,close);tabs.classList.add('km-admin-tabs');
  const head=el('header');head.className='km-header';
  const headingText=el('div');headingText.className='km-header-text';headingText.append(heading,el('div','Version '+VERSION));
  const logo=el('img');logo.className='terminal-logo';logo.src=new URL('malteser-logo.jpg',installation);logo.alt='Malteser';
  head.append(headingText,logo);
  const top=el('div'),body=el('div'),foot=el('div');
  panel.className='terminal-panel';
  top.className='terminal-head';body.className='terminal-body';foot.className='terminal-footer';
  top.append(head,connection,org,modeStatus,notice,tabs);
  body.append(pairing,review,scanActions,canvas);
  foot.append(signActions);
  panel.append(top,body,foot);
  document.body.append(panel);

  function remembered() {
    try {return standalone?sessionStorage.getItem(cacheKey):null;}catch{return null;}
  }
  function remember(fragment) {
    if(!standalone)return;
    try {
      if(fragment)sessionStorage.setItem(cacheKey,fragment);
      else sessionStorage.removeItem(cacheKey);
    }catch {}
  }
  function paint() {
    const policy=active?.policy;
    const scanAllowed=!!(policy&&(policy.qr||policy.nfc&&nfcAvailable));
    const signing=!!(active&&current?.kind==='sign');
    connection.textContent=active?'Verbunden'+(active.once?' · Einmal-Link':active.idleTimeout===0?' · dauerhaft':Number.isInteger(active.idleTimeout)?' · '+active.idleTimeout/60+' Minuten Inaktivität':''):'Nicht verbunden';
    connection.classList.toggle('connected',!!active);
    org.textContent=active?.organization??'';
    org.hidden=!org.textContent;
    modeStatus.hidden=!active;
    modeStatus.textContent=mode==='scan'?'Modus: Scanner':'Modus: Unterschrift';
    pairing.hidden=!standalone;
    pairScan.hidden=!!active;
    tabs.hidden=!active;
    scanActions.hidden=mode!=='scan'||!scanAllowed;
    scanTab.hidden=!scanAllowed;
    signTab.hidden=!policy?.sign;
    reconnect.hidden=!standalone;
    newScan.hidden=!policy?.qr;
    nfc.hidden=!policy?.nfc||!nfcAvailable;
    review.hidden=!signing;
    panel.classList.toggle('terminal-signing',signing);
    canvas.hidden=signActions.hidden=!signing;
    if(scanTab.getAttribute('aria-pressed')!==String(mode==='scan'))animateTabs(tabs);
    scanTab.setAttribute('aria-pressed',String(mode==='scan'));
    signTab.setAttribute('aria-pressed',String(mode==='sign'));
    for(const node of scanActions.querySelectorAll('button,input'))node.disabled=!active||busy||connecting;
    sign.disabled=send.disabled=!signing||busy||connecting;
    close.disabled=connecting;
    reconnect.disabled=busy||connecting;
    scanTab.disabled=signTab.disabled=busy||connecting;
    pairScan.disabled=pairManual.disabled=pasteLink.disabled=connecting||busy;
  }
  function readyMessage() {
    if(mode==='scan')return 'Mehrfachscan: Jeden Scan einzeln übertragen und am PC bestätigen.';
    if(!active?.policy.sign)return 'Für dieses Gerät ist keine unterstützte Terminal-Funktion freigegeben.';
    return 'Bereit für einen Unterschriftsauftrag.';
  }
  function selectMode(next) {
    if(current) {
      notify('Bitte zuerst den laufenden Auftrag abschließen oder am PC abbrechen.');
      return;
    }
    mode=idleMode=next;notify(readyMessage());paint();
  }
  function clearJob({stopCamera=true}={}) {
    if(stopCamera&&!pairScanning)stopQR();
    if(byId('sigDialog').open)closePad(false);
    clearSig(canvas);review.replaceChildren();current=null;
  }
  function leave(message,{keep=false,error=false}={}) {
    const previous=active;
    clearTimeout(previous?.activityTimer);
    active=null;completed='';
    pairScanning=false;clearJob();
    manual.querySelector('input').value='';
    linkInput.value='';
    if(!keep)remember(null);
    notify(message,error);
    paint();
    return previous;
  }
  async function stop() {
    const previous=leave('Verbindung getrennt.');
    if(previous)await call(previous,'close').catch(()=>{});
  }
  function failedSession(session,error) {
    if(session!==active)return;
    const transient=!error.status;
    leave(error.message,{keep:standalone&&!session.once&&transient,error:true});
  }
  async function acceptLink(raw,{resume=false}={}) {
    if(connecting||busy)return;
    linkInput.value='';
    let fragment,match;
    try {
      fragment=pairFragment(raw);
      match=fragment.match(pairPattern);
    } catch(error) {
      notify(error.message,true);
      return;
    }
    if(navigator.onLine===false) {
      notify('Offline. Zum Koppeln ist eine Verbindung zum KeyManager-Server erforderlich.',true);
      return;
    }
    const candidate={id:match[2],auth:match[3],once:!!match[1],key:null};
    if(active?.id===candidate.id) {
      notify('Dieses Terminal ist bereits mit dieser Sitzung verbunden.');
      return;
    }
    connecting=true;notify('Verbindung wird geprüft …');paint();
    try {
      if(!isSecureContext||!crypto.subtle)throw Error('Das Mobil-Terminal benötigt eine sichere HTTPS-Verbindung.');
      candidate.key=await importKey(match[4]);
      const info=await call(candidate,'ready',{protocol:2});
      if(info.protocol!==2||!info.policy||!Number.isInteger(info.scanSeq))throw Error('Ungültige Antwort des Terminaldienstes.');
      candidate.policy=info.policy;candidate.scanSeq=info.scanSeq;candidate.idleTimeout=info.idleTimeout;
      if(info.meta) {
        const meta=await unpack(candidate,'organization',info.meta).catch(()=>{
          throw Error('Der Kopplungscode konnte nicht geprüft werden. Bitte einen aktuellen Code verwenden.');
        });
        if(typeof meta.name==='string'&&meta.name.length<=300)candidate.organization=meta.name;
      }
      if(navigator.onLine===false)throw Error('Offline. Die Verbindung zum KeyManager-Server ist unterbrochen.');
      const previous=active;
      active=candidate;completed='';
      clearJob();manual.querySelector('input').value='';
      remember(candidate.once?null:fragment);
      mode=idleMode=candidate.policy.qr||candidate.policy.nfc&&nfcAvailable?'scan':'sign';
      notify(readyMessage());
      if(previous){clearTimeout(previous.activityTimer);void call(previous,'close').catch(()=>{});}
      void poll(candidate);
    } catch(error) {
      if(resume&&error.status)remember(null);
      notify(error.status===409?'Dieser Einmal-Link wurde bereits verwendet. Bitte neu koppeln.'
        :error.status===403?'Der Kopplungscode ist ungültig. Bitte einen aktuellen Code verwenden.':error.message,true);
    } finally {connecting=false;paint();}
  }
  observeActivity(document,()=>{if(active)activityFor(active,s=>s===active,e=>failedSession(active,e));});
  function scanPair() {
    if(connecting||busy||byId('qrDialog').open)return;
    if(navigator.onLine===false) {
      notify('Offline. Zum Koppeln ist eine Verbindung zum KeyManager-Server erforderlich.',true);
      return;
    }
    pairScanning=true;
    byId('qrDialog').addEventListener('close',()=>{pairScanning=false;},{once:true});
    return startQR(acceptLink,{title:'QR-Code zur Verbindung scannen',fallback:'Alternativ den Verbindungslink eingeben.'});
  }
  async function sendScan(value,source) {
    const session=active;
    if(!session||busy||connecting||session.once||mode!=='scan'||current?.kind==='sign')return;
    const allowed=session.policy;
    if(!(source==='qr'?allowed.qr:source==='nfc'?allowed.nfc:allowed.qr||allowed.nfc))return;
    if(!validScan(value,source)) {
      notify('Scan ist leer oder zu lang.',true);return;
    }
    if(/#terminal4(?:once)?=/.test(value)) {
      notify('Das ist ein Kopplungscode. Zum Wechseln „Neu verbinden“ wählen.',true);return;
    }
    if(source==='nfc'&&value.startsWith(QR_PREFIX)) {
      notify('Vorgangscodes mit der QR-Kamera oder manuell erfassen.',true);return;
    }
    const job=current;
    busy=true;paint();
    try {
      const encrypted=await pack(session,job?'result':'scan',{kind:'scan',job:job?.job??generate(12),
        seq:job?.seq??++session.scanSeq,value,source});
      if(session!==active||job!==current)return;
      await call(session,job?'send':'freesend',encrypted);
      if(session!==active)return;
      if(job){completed=job.job;clearJob();mode=idleMode;}
      manual.querySelector('input').value='';
      notify('Scan gesendet. Bitte am PC prüfen.');
    }catch(error) {
      if(error.status===410)failedSession(session,error);
      else if(session===active)notify(error.message,true);
    }finally{busy=false;paint();}
  }
  async function sendSignature() {
    const session=active,job=current;
    if(!session||busy||connecting||job?.kind!=='sign'||canvas.dataset.ink!=='1') {
      notify('Bitte zuerst unterschreiben.',true);return;
    }
    busy=true;paint();
    try {
      const blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/png'));
      if(session!==active||job!==current||!blob)return;
      const payload=await pack(session,'result',{kind:'sign',job:job.job,seq:job.seq,role:job.role,png:b64(await blob.arrayBuffer())});
      if(payload.ct.length>330000)throw Error('Unterschriftsbild zu groß. Bitte erneut unterschreiben.');
      if(session!==active||job!==current)return;
      await call(session,'send',payload);
      if(session!==active)return;
      if(session.once)leave('Unterschrift übertragen.');
      else {
        completed=job.job;clearJob();mode=idleMode;
        notify('Unterschrift übertragen. '+readyMessage());
      }
    }catch(error) {
      if(error.status===410)failedSession(session,error);
      else if(session===active)notify(error.message,true);
    }finally{busy=false;paint();}
  }
  async function poll(session) {
    try {
      while(session===active) {
        const {data}=await call(session,'get');
        if(session!==active)break;
        if(!busy&&data) {
          const job=await unpack(session,'request',data);
          if(session!==active)break;
          if(!busy&&job.job!==current?.job&&job.job!==completed) {
            if(!['sign','scan'].includes(job.kind)||(job.kind==='sign'&&(!session.policy.sign||!['person','giver','official'].includes(job.role)))||
              (job.kind==='scan'&&(!session.policy.qr||session.once))||typeof job.label!=='string'||job.label.length>500||
              (job.kind==='sign'&&(typeof job.review==='string'?job.review.length>100000:!validSigningReview(job.review))))
              throw Error('Ungültiger Terminal-Auftrag.');
            clearJob();current=job;mode=job.kind==='sign'?'sign':'scan';
            if(job.kind==='sign') {
              canvas.setAttribute('aria-label',job.label);
              review.append(el('h2',job.label),typeof job.review==='string'?el('p',job.review):reviewView(job.review));
              body.scrollTop=0;
            }
            notify(job.label);paint();
          }
        } else if(!busy&&current&&!data) {
          clearJob();mode=idleMode;notify(readyMessage());paint();
        }
        await wait(1100);
      }
    }catch(error){failedSession(session,error);}
  }

  if(standalone)addEventListener('hashchange',()=>{
    const fragment=location.hash;
    if(!pairPattern.test(fragment))return;
    history.replaceState(null,'',location.pathname);
    void acceptLink(fragment);
  });
  addEventListener('offline',()=>leave('Offline. Die Verbindung zum KeyManager-Server ist unterbrochen.',{keep:true,error:true}));
  addEventListener('online',()=>{
    if(!active) {
      const previous=remembered();
      if(previous)void acceptLink(previous,{resume:true});
      else notify('Zum Koppeln den Verbindungs-QR scannen.');
    }
  });
  paint();
  const previous=hash||remembered();
  if(previous)void acceptLink(previous,{resume:!hash});
  else if(navigator.onLine===false)notify('Offline. Zum Koppeln ist eine Verbindung zum KeyManager-Server erforderlich.',true);
  return true;
}
