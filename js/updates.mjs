import {serverHeaders,operatorState} from './server-account.mjs';
import {VERSION} from './model-core.mjs';
import {el,button,group,label,select,checkbox,details,download,confirmCritical,showWhile} from './ui.mjs';

const endpoint=new URL('../update.php',import.meta.url);
const latestKey='km-update-snooze:'+new URL('../',import.meta.url).pathname;
const date=value=>value?new Date(value).toLocaleString('de-DE'):'Noch nicht erfasst';
const size=bytes=>new Intl.NumberFormat('de-DE',{maximumFractionDigits:1}).format(bytes/1048576)+' MiB';
let automaticPending=false;

export async function updateRequest(action,values={}) {
  const response=await fetch(endpoint,{method:'POST',credentials:'same-origin',cache:'no-store',redirect:'error',
    headers:serverHeaders,body:JSON.stringify({action,...values}),signal:AbortSignal.timeout(90000)});
  const result=await response.json().catch(()=>({}));
  if(!response.ok)throw Error(result.error||'Die Updateverwaltung ist derzeit nicht erreichbar.');
  return result;
}

function uploadPackage(file,progress) {
  return new Promise((resolve,reject)=>{
    if(!file||file.size>24*1048576){reject(Error('Bitte ein vollständiges Installations-ZIP bis 24 MiB auswählen.'));return;}
    const request=new XMLHttpRequest();
    request.open('POST',endpoint);
    request.timeout=90000;
    request.setRequestHeader('X-KeyManager-Protocol',serverHeaders['X-KeyManager-Protocol']);
    request.upload.onprogress=event=>progress(event.lengthComputable?event.loaded/event.total:null);
    request.upload.onload=()=>progress(null);
    request.onload=()=>{
      let result={};
      try{result=JSON.parse(request.responseText);}catch{}
      if(request.status===200&&result.candidate)resolve(result);
      else reject(Error(result.error||'Der Server konnte den ZIP-Upload nicht verarbeiten.'));
    };
    request.onerror=request.ontimeout=()=>reject(Error('Der ZIP-Upload wurde unterbrochen.'));
    const form=new FormData();
    form.set('package',file);
    request.send(form);
  });
}

function recoveryLink() {
  const link=el('a','Notfallseite für die Wiederherstellung öffnen');
  link.href=new URL('../update-recovery.php',import.meta.url);
  return link;
}

function hostOverview(info) {
  const hints=[info.storageIssue,info.writeIssue,info.spaceIssue,
    !info.zip?'PHP-ZIP fehlt. Bitte beim Hoster nachfragen oder das Update manuell hochladen.':'',
    !info.curl?'PHP-cURL fehlt. Der Abruf über GitHub ist nicht verfügbar.':'',
    !info.trust?'PHP kann die Paketsignatur nicht prüfen. Bitte beim Hoster nachfragen oder das Update manuell hochladen.':''
  ].filter(Boolean);
  return group(el('p',info.ready
    ?info.curl?'Unterstützt: GitHub- und ZIP-Updates.':'Eingeschränkt unterstützt: ZIP-Upload verfügbar.'
    :'Manuelles Update erforderlich.'),
    ...(hints.length?[el('ul',...hints.map(text=>el('li',text)))]:[]),
    details('Technische Hosting-Informationen',el('ul',
      el('li','PHP-ZIP: '+(info.zip?'Verfügbar':'Fehlt')),
      el('li','PHP-cURL: '+(info.curl?'Verfügbar':'Fehlt')),
      el('li','Offizieller Prüfschlüssel: '+(info.trust?'Eingerichtet':'Nicht prüfbar')),
      el('li','Programmordner beschreibbar: '+(info.writes?'Ja':'Nicht bestätigt')),
      el('li','Freier Speicher: '+(info.free===null?'Unbekannt':size(info.free))),
      el('li','PHP: Upload '+info.uploadLimit+' · POST '+info.postLimit+' · maximale Ausführungszeit '+info.timeLimit+' s'),
      el('li','open_basedir: '+(info.restricted?'Aktiv':'Nicht aktiv')))));
}

export function updatePanel({canInstall,system=false,changes=false}={}) {
  const panel=el('div'), content=el('div'), feedback=el('p'), meter=el('progress');
  panel.className='km-update-panel';
  feedback.setAttribute('role','status');
  meter.hidden=true;meter.setAttribute('aria-label','Fortschritt');
  panel.append(feedback,meter,content);
  let current,candidate,running=false;
  async function load() {
    current=await updateRequest('status');
    candidate=current.candidate;
    draw();
  }
  async function run(action,operation,{progress=false,reload=false}={}) {
    if(running)return;
    running=true;
    const controls=[...content.querySelectorAll('button,input,select')].filter(node=>!node.disabled);
    controls.forEach(node=>node.disabled=true);
    meter.hidden=false;
    meter.removeAttribute('value');
    feedback.textContent=action;
    const poll=progress?setInterval(()=>{
      updateRequest('progress').then(state=>{
        if(state.progress?.phase)feedback.textContent=state.progress.phase;
      }).catch(()=>{});
    },1200):null;
    try{
      await operation();
      feedback.textContent=reload?'Programmdateien geprüft. Bitte die Web-App aktualisieren.':'Vorgang abgeschlossen.';
      await load();
      if(reload) {
        const refresh=async()=>{
          if(canInstall&&!canInstall()){feedback.textContent='Bitte laufende Vorgänge vor der Aktualisierung abschließen.';return;}
          if(!navigator.serviceWorker?.controller){location.reload();return;}
          const registration=await navigator.serviceWorker.getRegistration();
          if(!registration){location.reload();return;}
          await registration.update();
          if(!registration.waiting&&registration.installing){
            const worker=registration.installing;
            await new Promise(resolve=>{
              const timer=setTimeout(done,5000);
              function done(){clearTimeout(timer);worker.removeEventListener('statechange',changed);resolve();}
              function changed(){if(['installed','activated','redundant'].includes(worker.state))done();}
              worker.addEventListener('statechange',changed);
              changed();
            });
          }
          if(!registration.waiting){
            feedback.textContent='Programmdateien installiert. Die Web-App aktualisiert sich, sobald ihr Update bereitsteht.';
            return;
          }
          navigator.serviceWorker.addEventListener('controllerchange',()=>location.reload(),{once:true});
          registration.waiting.postMessage('activate');
        };
        const activate=()=>refresh().catch(()=>{feedback.textContent='Programmdateien installiert. Bitte die Web-App erneut öffnen.';});
        content.prepend(button('Web-App aktualisieren',activate,false));
        void activate();
      }
    }catch(error){feedback.textContent=error.message;}finally{
      if(poll)clearInterval(poll);
      controls.forEach(node=>node.disabled=false);
      meter.hidden=true;
      running=false;
    }
  }
  function draw() {
    const {release,settings,backups,info}=current;
    if(system){content.replaceChildren(hostOverview(info));return;}
    const settingsGroup=group(
      checkbox('Automatische Updateprüfung',settings.interval!=='manual',flag=>{
        settings.interval=flag?'daily':'manual';draw();
      }),
      select('Prüfintervall',[['daily','Täglich'],['weekly','Wöchentlich'],['manual','Manuell']],settings.interval,choice=>{
        settings.interval=choice;draw();
      }),
      checkbox('Update-Benachrichtigungen',settings.notify,flag=>settings.notify=flag),
      select('Anzahl der Sicherungen',[1,3,5,10].map(n=>[n,String(n)]),settings.retain,n=>settings.retain=Number(n)),
      button('Update-Einstellungen speichern',()=>run('Einstellungen werden gespeichert …',()=>updateRequest('settings',settings))));
    const password=el('input');password.type='password';password.autocomplete='current-password';
    const backupPassword=el('input');backupPassword.type='password';backupPassword.autocomplete='new-password';
    async function critical(action,data,text,{reload=false}={}) {
      if(reload&&canInstall&&!canInstall()){feedback.textContent='Bitte laufende Vorgänge abschließen und das Terminal trennen.';return;}
      if(!password.value){feedback.textContent='Bitte das aktuelle Administratorpasswort eingeben.';password.focus();return;}
      if(!await confirmCritical(text))return;
      data.password=password.value;password.value='';
      try {
        await run(text,async()=>{
          const result=await updateRequest(action,data);
          if(action==='export')download(new Blob([JSON.stringify(result)],{type:'application/json'}),'KeyManager-Sicherung-'+data.id+'.json');
          if(action==='install')candidate=null;
        },{progress:reload,reload});
      }finally{delete data.password;}
    }
    const changeDetails=release?details('Änderungsübersicht anzeigen',el('p',release.changes||'Keine Änderungsübersicht vorhanden.')):null;
    if(changeDetails){changeDetails.classList.add('km-update-changes');changeDetails.open=changes;}
    const linkInput=el('input');linkInput.type='url';linkInput.autocapitalize='off';linkInput.placeholder='https://github.com/…';
    const stage=link=>run('Update wird geladen …',async()=>{candidate=(await updateRequest('download',link?{link}:{})).candidate;},{progress:true});
    const zip=el('input');zip.type='file';zip.accept='.zip,application/zip';
    const pick=label('Offizielles Installations-ZIP auswählen oder hier ablegen',zip);
    pick.className='km-update-drop';
    const upload=file=>run('ZIP wird hochgeladen …',async()=>{
      candidate=(await uploadPackage(file,value=>{
        if(value===null)meter.removeAttribute('value');
        else {meter.max=1;meter.value=value;}
      })).candidate;
    },{progress:true});
    zip.onchange=()=>{const file=zip.files[0];if(file)void upload(file);};
    pick.ondragover=event=>event.preventDefault();
    pick.ondrop=event=>{event.preventDefault();const file=event.dataTransfer.files[0];if(file&&!running&&info.ready)void upload(file);};
    zip.disabled=!info.ready;
    const downloadLatest=button('Update herunterladen',()=>stage());
    downloadLatest.disabled=!info.ready||!info.curl||!release||compareVersions(release.version,current.version)<=0;
    const downloadLink=button('GitHub-Link laden',()=>{if(linkInput.reportValidity()&&linkInput.value)stage(linkInput.value);});
    downloadLink.disabled=!info.ready||!info.curl;
    const check=button('Nach Updates suchen',()=>run('GitHub wird geprüft …',()=>updateRequest('check')));
    check.disabled=!info.curl||!!info.storageIssue;
    const install=button('Update installieren',()=>critical('install',{digest:candidate.digest},'Geprüftes Update installieren?',{reload:true}),false);
    install.disabled=!info.ready||!candidate;
    content.replaceChildren(
      el('p','Installiert: '+current.version+' · Neueste verfügbare Stable-Version: '+(release?.version??'Unbekannt')),
      el('p','Veröffentlicht: '+date(release?.published)+' · Letzte Prüfung: '+date(current.checked)+' · Letzte Installation: '+date(current.installed)),
      ...(current.progress?[el('p',current.progress.phase)]:[]),hostOverview(info),group(check,downloadLatest),
      ...(changeDetails?[changeDetails]:[]),pick,group(label('Offizieller GitHub-Link',linkInput),downloadLink),
      ...(candidate?[el('p','Geprüft: Version '+candidate.version+' · '+size(candidate.size)+' · mindestens '+candidate.minimum)]:[]),
      details('Update-Einstellungen',settingsGroup),
      label('Aktuelles Administratorpasswort',password),install,
      el('h3','Sicherungen und Wiederherstellung'),recoveryLink(),
      el('p','Wiederherstellen ersetzt Programmdateien. Seit der Sicherung erfasste Buchungen und Serverdaten bleiben erhalten.'),
      button('Sicherung erstellen',()=>critical('backup',{},'Manuelle Sicherung erstellen?')),
      label('Separates Passwort für den Sicherungsdownload',backupPassword),
      ...backups.map(backup=>group(
        el('p','Version '+backup.version+' · '+date(backup.at)+' · '+size(backup.bytes)+' · '+backup.reason+
          ' · '+(backup.integrity===null?'Nicht geprüft':backup.integrity?'Datei geprüft':'Datei beschädigt')),
        button('Sicherung herunterladen',()=>{
          const value=backupPassword.value;
          if(value.length<12){feedback.textContent='Bitte ein separates Sicherungspasswort mit mindestens zwölf Zeichen eingeben.';return;}
          backupPassword.value='';
          critical('export',{id:backup.id,backupPassword:value},'Verschlüsselte Sicherung herunterladen?');
        }),
        button('Programmversion wiederherstellen',()=>critical('restore',{id:backup.id},'Programmversion aus der Sicherung wiederherstellen?',{reload:true})),
        button('Sicherung löschen',()=>critical('remove',{id:backup.id},'Diese Sicherung dauerhaft löschen?')))));
  }
  void showWhile(panel,'Update-Informationen werden geladen …',load).catch(error=>{feedback.textContent=error.message;});
  return panel;
}

function compareVersions(left,right) {
  const a=left.split('.').map(Number),b=right.split('.').map(Number);
  return a[0]-b[0]||a[1]-b[1]||a[2]-b[2];
}

export async function automaticUpdateNotice(parent,open) {
  if(automaticPending||navigator.onLine===false||operatorState()?.role!=='admin')return;
  automaticPending=true;
  try{
    const state=await updateRequest('summary');
    const {settings}=state;
    let {release}=state;
    const delay=(settings.interval==='weekly'?7:1)*86400000;
    if(state.canCheck&&settings.interval!=='manual'&&(!state.checked||Date.now()-Date.parse(state.checked)>=delay)){
      release=(await updateRequest('check')).release??release;
    }
    const snooze=localStorage.getItem(latestKey)?.split('|');
    const suppressed=snooze?.[0]===release?.version&&Number(snooze?.[1])>Date.now();
    if(!settings.notify||!release||compareVersions(release.version,VERSION)<=0||suppressed||parent.querySelector('.km-update-notice'))return;
    const message=group(el('p','Eine neue Version des Malteser KeyManagers ist verfügbar.'),
      button('Update anzeigen',()=>open(false)),
      button('Später erinnern',()=>{localStorage.setItem(latestKey,release.version+'|'+(Date.now()+86400000));message.remove();}),
      button('Änderungsübersicht anzeigen',()=>open(true)));
    message.classList.add('km-update-notice');
    parent.append(message);
  }catch{}finally{automaticPending=false;}
}
