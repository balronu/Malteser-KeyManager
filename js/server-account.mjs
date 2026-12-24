import {button,details,dialogLayout,download,el,group,label,select,loadingNotice,showWhile,confirmCritical,searchField,searchMatch,animateTabs} from './ui.mjs';

const protocolHeader='X-KeyManager-Protocol';
const legacyProtocol='5.0.4';
const legacyTransportError='Eine sichere Anfrage aus diesem Installationsordner ist erforderlich.';
// Keep the request contract independent of the app and cache versions.
export const serverHeaders={'Content-Type':'application/json',[protocolHeader]:'5.0.5'};
let current=null, pending;
export const operatorState=()=>current;

async function requestAccount(action,data,headers=serverHeaders) {
  let response;
  try {
    response=await fetch(new URL('../server-settings.php',import.meta.url),{
      method:'POST',credentials:'same-origin',cache:'no-store',redirect:'error',
      headers,body:JSON.stringify({action,...data}),signal:AbortSignal.timeout(15000)
    });
  } catch {
    throw Error('Server nicht erreichbar. Lokales Arbeiten bleibt verfügbar.');
  }
  const result=await response.json().catch(()=>({}));
  if(!response.ok) {
    if(response.status===401&&current)remember(null);
    throw Object.assign(Error(result.error||'Geschützte Serverfunktion ist momentan nicht verfügbar.'),{status:response.status,storageIssue:result.storageIssue});
  }
  return result;
}

export function serverAccount(action,data={}) {
  return requestAccount(action,data);
}

export function remember(value) {
  current=value;
  document.dispatchEvent(new CustomEvent('km-account-state',{detail:value}));
  return value;
}

export async function accountStatus() {
  let result;
  try {
    result=await serverAccount('status');
  } catch(error) {
    if(error.status!==403||error.message!==legacyTransportError||serverHeaders[protocolHeader]===legacyProtocol)throw error;
    // Only the read-only status call may retry. The older server still checks
    // HTTPS, Origin, fetch metadata and any credentials for each request.
    try {
      result=await requestAccount('status',{}, {...serverHeaders,[protocolHeader]:legacyProtocol});
    } catch(retry) {
      if(retry.status!==403||retry.message!==legacyTransportError)throw retry;
      throw Object.assign(Error('Der Server hat die sichere Verbindung abgelehnt. Bitte öffne den KeyManager direkt über seine HTTPS-Adresse und prüfe, ob das Update vollständig eingespielt wurde.'),{status:403});
    }
    serverHeaders[protocolHeader]=legacyProtocol;
  }
  if(result.settings||current) remember(result.settings);
  return result;
}

function formInput(type,autocomplete) {
  const node=el('input');node.type=type;if(autocomplete)node.autocomplete=autocomplete;return node;
}

export function openStorageSetup(error,ready,local) {
  const box=el('dialog'),message=el('p',error.message);
  box.setAttribute('aria-label','Server einrichten – Privater Speicher');
  message.setAttribute('role','status');
  const path=formInput('text','off');
  path.placeholder='/home/mein-konto/keymanager-privat';
  function downloadLocation() {
    const value=path.value.trim().replace(/\/+$/,'');
    if(!value.startsWith('/')||value.length>1024||/[\x00-\x1f\x7f\\]|\/\/|\/(?:\.|\.\.)(?:\/|$)/.test(value)){
      message.textContent='Bitte den vollständigen absoluten Ordnerpfad aus dem Hosting-Dateimanager eingeben.';
      path.focus();return;
    }
    const encoded=btoa(String.fromCharCode(...new TextEncoder().encode(value)));
    download(new Blob(['<?php /* KM-PRIVATE-DIR:'+encoded+' */\n'],{type:'text/plain'}),'storage-location.php');
    message.textContent='storage-location.php neben index.html hochladen. Danach „Erneut prüfen“ wählen.';
  }
  const manual=error.storageIssue!=='runtime'&&error.storageIssue!=='webroot';
  const advanced=details('Erweiterte Einrichtung',message,...(manual?[
    el('p','Bei einer bestehenden Installation den bisherigen privaten Ordner verwenden. KM_PRIVATE_DIR hat Vorrang.'),
    el('p','Der Ordner muss dauerhaft beschreibbar sein, dem PHP-Benutzer gehören und Rechte 0700 haben. Falls open_basedir aktiv ist, muss der Hoster den Ordner für PHP freigeben.'),
    label('Absoluter Pfad zum privaten Ordner',path),button('Pfaddatei herunterladen',downloadLocation)
  ]:[]),el('p','Die Einzelheiten stehen in der Datei INSTALLATION.md im Installationspaket.'));
  const explanation=el('p','Die Servereinrichtung braucht einen geschützten Speicher. Du kannst den KeyManager lokal für Projekte und PDFs nutzen.');
  const help=el('p',manual
    ?'Für zentrale Einstellungen und KleverKey bitte den Hostinganbieter um einen privaten, für PHP beschreibbaren Ordner außerhalb der Website bitten.'
    :'Wenn du zentrale Einstellungen und KleverKey nutzen möchtest, sende dem Hostinganbieter den Hinweis unter „Erweiterte Einrichtung“.');
  const retry=button('Erneut prüfen',async()=>{
    retry.disabled=true;
    try{
      const status=await accountStatus();
      box.close();
      await ready(status);
    }catch(next){
      if(box.open){
        message.textContent=next.message;
        explanation.textContent='Der geschützte Speicher ist weiterhin nicht verfügbar. Lokales Arbeiten ist möglich.';
      }
    }finally{retry.disabled=false;}
  });
  const continueLocal=button('Lokal weiterarbeiten',()=>{box.close();local?.();},false);
  dialogLayout(box,'Server einrichten – Privater Speicher',[explanation,help,advanced],{actions:[group(continueLocal,retry)]});
  document.body.append(box);
  box.addEventListener('close',()=>box.remove(),{once:true});
  box.showModal();
}

export async function operatorCredential(options={}) {
  if(pending)return pending;
  pending=(async()=>{
    const result=options.status??await accountStatus();
    if(result.settings)return result.settings;
    if(!result.configured&&!options.initial)throw Error('Zuerst den Serverzugang über „Anmelden“ einrichten.');
    const setup=!result.configured;
    const dialog=el('dialog');
    dialog.setAttribute('aria-label',setup?'Server einrichten':'Betreiberanmeldung');
    const user=formInput('text','username'), password=formInput('password',setup?'new-password':'current-password'),
      message=el('p');
    message.setAttribute('role','status');
    user.required=password.required=true;
    if(setup)password.minLength=12;
    const content=[label('Benutzername',user),label('Passwort',password)];
    let migration=options.initial,code='';
    if(setup) {
      const modern=result.setupProofFormat===2;
      const filename=modern?'KeyManager-Freigabe.txt':'setup-authorization.php';
      const generated=[...crypto.getRandomValues(new Uint8Array(32))].map(byte=>byte.toString(16).padStart(2,'0')).join('');
      const instruction=el('p','Lade die Freigabedatei herunter und lege sie über den Dateimanager deines Hostings in denselben Ordner wie den KeyManager. Lass dieses Fenster dabei offen.');
      const downloadProof=button('Freigabedatei herunterladen',async()=>{
        const digest=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(generated));
        const hex=[...new Uint8Array(digest)].map(byte=>byte.toString(16).padStart(2,'0')).join('');
        const value=modern?'KM-SETUP:'+hex+'\n':'<?php /* KM-SETUP:'+hex+' */\n';
        download(new Blob([value],{type:'text/plain'}),filename);
        code=generated;
        instruction.textContent=filename+' in den KeyManager-Ordner hochladen. Dann hier deinen Benutzernamen und dein Passwort eingeben.';
      });
      content.unshift(el('h3','Einmalig freigeben'),instruction,downloadProof,el('h3','Administrator einrichten'));
      const summary=el('p',options.initial.summary);
      const legacy=formInput('file');legacy.accept='.json,application/json';
      legacy.onchange=async()=>{
        try {
          const file=legacy.files[0];
          if(!file||file.size>5*1024*1024)throw Error('Bitte eine gültige Einstellungsdatei auswählen.');
          migration=options.initial.importLocal(JSON.parse(await file.text()));
          summary.textContent=migration.shared.profiles.length+' Gliederungsprofile aus der ausgewählten Datei übernehmen.';
        }catch(error){migration=options.initial;summary.textContent=error.message+' Die bisherigen Browser-Einstellungen bleiben die Grundlage.';}
      };
      content.push(label('Vorhandene Einstellungen importieren (optional)',legacy),summary);
    }
    const form=el('form');form.method='dialog';
    form.append(...content,message);
    const submit=el('button',setup?'Server einrichten':'Anmelden');submit.type='submit';submit.value='login';submit.className='primary';
    const cancel=button('Abbrechen',()=>dialog.close());
    form.append(group(cancel,submit));
    dialogLayout(dialog,setup?'Server einrichten':'Betreiberanmeldung',[form],{actions:[]});
    document.body.append(dialog);
    return await new Promise((resolve,reject)=>{
      let completed=false;
      dialog.addEventListener('close',()=>{
        password.value='';code='';dialog.remove();
        if(!completed)reject(Error('Betreiberanmeldung abgebrochen.'));
      },{once:true});
      form.onsubmit=async event=>{
        event.preventDefault();
        if(submit.disabled)return;
        if(setup&&!code){message.textContent='Bitte zuerst die Freigabedatei herunterladen und hochladen.';return;}
        submit.disabled=true;
        let submittedPassword=password.value;
        const indicator=loadingNotice('Anmeldung wird geprüft …');form.append(indicator);
        try {
          const value=await serverAccount(setup?'setup':'login',{
            user:user.value,password:submittedPassword,
            ...(setup?{code,shared:migration.shared,personal:migration.personal}:{})
          });
          if(!dialog.open)return;
          completed=true;
          if(!setup&&value.personal?.reuseLoginPassword!==false)options.onLoginPassword?.(submittedPassword);
          resolve(remember(value));
          dialog.close();
        } catch(error) {
          message.textContent=error.message;
          password.value='';
          password.focus();
        } finally {submittedPassword=password.value='';indicator.remove();submit.disabled=false;}
      };
      dialog.showModal();
    });
  })();
  try{return await pending;}finally{pending=null;}
}

export async function openServerAdministration(dialog) {
  const actor=await operatorCredential();
  if(actor.role!=='admin')throw Error('Die Serververwaltung erfordert ein Administratorkonto.');
  dialogLayout(dialog,'Serververwaltung',[loadingNotice('Benutzerkonten werden geladen …')],{actions:[button('Schließen',()=>dialog.close())]});
  if(!dialog.open)dialog.showModal();
  let admin;
  try {admin=await serverAccount('admin');}
  catch(error){if(dialog.open)dialogLayout(dialog,'Serververwaltung',[el('p',error.message)],{actions:[button('Schließen',()=>dialog.close())]});return;}
  if(!dialog.open)return;
  const message=el('p');message.setAttribute('role','status');
  const pass=formInput('password','current-password'), target=formInput('text'), newPass=formInput('password','new-password');
  let role='reader';
  const enabled=el('input');enabled.type='checkbox';enabled.checked=true;
  const month=formInput('month');month.value=new Date().toISOString().slice(0,7);
  const backupPass=formInput('password','new-password'), backupFile=formInput('file');backupFile.accept='.json';
  const transaction=formInput('text'), organization=formInput('text');
  organization.value=admin.organization??'';
  const retention=formInput('number');retention.min=1;retention.max=60;retention.value=admin.retention;
  const stateField=el('pre');stateField.style.whiteSpace='pre-wrap';
  const controls=el('div');
  const choose=select('Vorhandene Konten',[['','Neues Konto'],...Object.keys(admin.accounts).map(name=>[name,name])],'',name=>{
    target.value=name;
    enabled.checked=admin.accounts[name]?.enabled??true;
    role=admin.accounts[name]?.role??'reader';
    picker.querySelector('select').value=role;
  });
  const picker=select('Rolle',[['admin','Administrator'],['manager','Schlüsselverwalter'],['reader','Leser']],role,value=>role=value);
  const action=(title,run)=>button(title,async event=>{
    const trigger=event.currentTarget;if(trigger)trigger.disabled=true;
    try{await run();message.textContent='Serverfunktion abgeschlossen.';}
    catch(error){message.textContent=error.message;}
    finally{pass.value='';newPass.value='';backupPass.value='';if(trigger)trigger.disabled=false;}
  });
  const request=(name,data)=>showWhile(message.parentElement,'Serverdaten werden verarbeitet …',()=>serverAccount(name,data));
  const authorized=(name,data)=>request(name,{...data,confirmPassword:pass.value});
  const saveFile=(name,value)=>download(new Blob([JSON.stringify(value)],{type:'application/json'}),name);
  const search=searchField('Benutzerkonten suchen',query=>{
    const accounts=choose.querySelector('select');
    const current=accounts.value;
    const matching=Object.keys(admin.accounts).filter(name=>searchMatch(query,name,admin.accounts[name]?.role));
    accounts.replaceChildren(new Option('Neues Konto',''),...matching.map(name=>new Option(name,name)));
    accounts.value=matching.includes(current)?current:'';
  });
  controls.append(el('h3','Benutzerkonten'),search,choose,label('Benutzername',target),picker,label('Aktiv',enabled),
    label('Neues Passwort',newPass),
    group(action('Konto speichern',async()=>{await authorized('account',{user:target.value,role,enabled:enabled.checked,password:newPass.value});dialog.close();}),
      action('Konto löschen',async()=>{if(await confirmCritical('Dieses Benutzerkonto löschen?')){await authorized('account',{user:target.value,delete:true});dialog.close();}})),
    el('h3','Sicherheit und Protokolle'),label('Aufbewahrung in Monaten',retention),
    action('Aufbewahrung speichern',()=>authorized('retention',{months:Number(retention.value)})),
    label('Monat des Protokolls',month),group(action('Protokoll anzeigen',async()=>{stateField.textContent=(await request('audit',{month:month.value})).entries.map(row=>[row.time,row.actor,row.action,row.outcome,row.correlation].filter(Boolean).join(' · ')).join('\n')||'Keine Einträge.';}),
      action('Protokoll exportieren',async()=>{const entries=(await request('audit',{month:month.value})).entries;saveFile('KeyManager-Protokoll-'+month.value+'.json',entries);})),stateField,
    el('h3','Technischer Unterschriftsnachweis'),
    label('KleverKey-Organisation',organization),label('Vorgangsnummer des Nachweises',transaction),
    action('Unterschriftsnachweis löschen',async()=>{
      if(await confirmCritical('Den technischen Unterschriftsnachweis zu diesem Vorgang löschen?'))await authorized('removeEvidence',{organization:organization.value,transaction:transaction.value});
    }),
    el('h3','Verschlüsselte Serversicherung'),label('Sicherungspasswort',backupPass),label('Sicherung wiederherstellen',backupFile),
    group(action('Konfiguration sichern',async()=>{const value=await authorized('backup',{backupPassword:backupPass.value});saveFile('KeyManager-Server-Sicherung.json',value);}),
      action('Sicherung einspielen',async()=>{
        const file=backupFile.files[0];if(!file||file.size>24*1024*1024)throw Error('Bitte eine gültige Sicherung auswählen.');
        if(!confirm('Konten, Einstellungen und KleverKey-Konfiguration aus der Sicherung übernehmen?'))return;
        await authorized('restore',{backupPassword:backupPass.value,backup:JSON.parse(await file.text())});remember(null);dialog.close();
      })));
  const pages=[];
  for(const entry of [...controls.children]){
    if(entry.tagName==='H3'){const panel=el('section');pages.push({title:entry.textContent,panel});}
    pages.at(-1).panel.append(entry);
  }
  const tabs=group();tabs.classList.add('inv-nav','km-admin-tabs');
  let selected=0;
  const draw=()=>{
    animateTabs(tabs);
    tabs.replaceChildren(...pages.map(({title,panel},index)=>{
      panel.hidden=index!==selected;
      const tab=button(title,()=>{selected=index;draw();});
      tab.setAttribute('aria-pressed',String(index===selected));return tab;
    }));
  };
  draw();
  dialogLayout(dialog,'Serververwaltung',[label('Aktuelles Administratorpasswort',pass),message,...pages.map(page=>page.panel)],
    {navigation:[tabs],actions:[button('Schließen',()=>dialog.close())]});
  dialog.classList.add('large-dialog');
  if(!dialog.open)dialog.showModal();
}
