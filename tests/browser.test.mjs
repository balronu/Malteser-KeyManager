import test,{before,after} from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {createServer} from 'node:net';
import {spawn,execFileSync} from 'node:child_process';
import {mkdir,mkdtemp,writeFile,readFile,rm,readdir,stat,utimes} from 'node:fs/promises';
import {join,resolve} from 'node:path';
import {tmpdir} from 'node:os';
import {configKey,migrate} from '../js/model-core.mjs';
import {encryptProject,decryptProject} from '../js/project-files.mjs';

const require=createRequire(import.meta.url);
const fixture=migrate(null,null),profile=fixture.profiles[0];
profile.features.mobile=true;
profile.operations.issue.roles.official='hidden';
const project={format:'km-inventory',version:1,name:'Testbestand',organization:profile.name,target:'key',
  people:[{id:'p',name:'Test Person',arno:'',employee:'',known:true,items:[],departments:[]}],records:[]};
const password='Projekt-Test-Passwort';
let origin,php,browser,temp,encrypted;
const root=resolve(process.env.KM_INSTALLATION??'.');
before(async()=>{
  temp=await mkdtemp(join(process.env.KM_RELAY_TEST_TEMP??tmpdir(),'km-install-test-'));
  const server=createServer();await new Promise(r=>server.listen(0,'127.0.0.1',r));
  origin='http://127.0.0.1:'+server.address().port;
  await new Promise(r=>server.close(r));
  const router=join(temp,'router.php');
  await writeFile(router,`<?php
    $path=parse_url($_SERVER['REQUEST_URI'],PHP_URL_PATH);
    $active=is_file(__DIR__.'/prior')? ${JSON.stringify(process.env.KM_PRIOR_INSTALLATION??root)}:${JSON.stringify(root)};
    $file=realpath($active.($path==='/'||substr($path,-1)==='/'?$path.'index.html':$path));
    if(!$file||strpos($file,$active.'/')!==0){http_response_code(404);return;}
    $extension=pathinfo($file,PATHINFO_EXTENSION);
    if($extension==='php'){if(basename($file)==='kleverkey.php'){http_response_code(500);return;}require $file;return;}
    $types=['html'=>'text/html','js'=>'text/javascript','mjs'=>'text/javascript','webmanifest'=>'application/manifest+json','css'=>'text/css','png'=>'image/png','jpg'=>'image/jpeg'];
    header('Content-Type: '.($types[$extension]??'application/octet-stream'));header('Cache-Control: no-store');readfile($file);
  `);
  php=spawn(process.env.KM_PHP,['-n','-S',origin.slice(7),'-t',root,router],{env:{...process.env,TMPDIR:temp},stdio:'ignore'});
  for(let i=0;i<80;i++){
    try {if((await fetch(origin)).ok)break;}catch {}
    if(i===79)throw Error('PHP-Testserver nicht erreichbar.');
    await new Promise(r=>setTimeout(r,50));
  }
  const engine=process.env.KM_ENGINE??'chromium';
  browser=await require(process.env.KM_PLAYWRIGHT)[engine].launch(engine==='chromium'?{executablePath:process.env.KM_CHROMIUM,headless:true,args:['--disable-dev-shm-usage']}:{headless:true});
  encrypted=await encryptProject(project,password);
});
after(async()=>{await browser?.close();php?.kill();if(temp)await rm(temp,{recursive:true,force:true});});

async function app(context,path='/'){
  const page=await context.newPage();
  page.setDefaultTimeout(7500);
  page.on('dialog',dialog=>dialog.accept());
  page.on('pageerror',error=>console.error('Browser:',error.message));
  await page.addInitScript(({key,fixture})=>{
    if(location.pathname==='/')localStorage.setItem(key,localStorage.getItem(key)??JSON.stringify(fixture));
    window.showOpenFilePicker=async()=>[await (await navigator.storage.getDirectory()).getFileHandle('projekt.json')];
    window.showDirectoryPicker=()=>navigator.storage.getDirectory();
  },{key:configKey('/'),fixture});
  await page.goto(origin+path);
  return page;
}
const click=(page,name)=>page.getByRole('button',{name,exact:true}).click();
async function openProject(page,seed=false){
  if(seed)await page.evaluate(async data=>{
    const dir=await navigator.storage.getDirectory();
    const handle=await dir.getFileHandle('projekt.json',{create:true});
    const writer=await handle.createWritable();await writer.write(JSON.stringify(data));await writer.close();
  },seed===true?encrypted:seed);
  await click(page,'Arbeitsbereich öffnen');
  await page.getByRole('button',{name:'Datei auswählen / ändern',exact:true}).first().click().catch(async error=>{
    const diagnostic=await page.evaluate(()=>({open:document.querySelector('#workDialog').open,
      text:document.querySelector('#workDialog').textContent,picker:typeof window.showOpenFilePicker}));
    throw Error(JSON.stringify(diagnostic),{cause:error});
  });
  await page.locator('#workDialog input[type=password]').first().fill(password);
  await click(page,'Arbeitsbereich öffnen und synchronisieren');
  await page.locator('#workDialog').waitFor({state:'hidden'});
}
async function configureFolder(page){
  await click(page,'Einstellungen');
  await click(page,'PDF und Datenschutz');
  await click(page,'PDF-Zielordner wählen');
  await page.getByText('PDF-Zielordner:',{exact:false}).first().waitFor();
  await click(page,'Schließen');
}
async function draft(page){
  await page.locator('#form .field-grid input[type=text]').first().fill('Test Person');
  await page.getByLabel('Gegenstandsart zum Hinzufügen').selectOption({label:'Schlüssel'});
  await click(page,'+ Gegenstand');
  const item=page.locator('#form fieldset').last();
  await item.getByLabel(/^Seriennummer/).fill('Schlüssel-4711');
}
async function pad(page){
  const area=page.locator('#pad');await area.waitFor();
  const box=await area.boundingBox();
  await page.mouse.move(box.x+30,box.y+30);await page.mouse.down();
  await page.mouse.move(box.x+130,box.y+52,{steps:10});await page.mouse.up();
  await click(page,'Unterschrift übernehmen');
}
async function sign(page){
  await click(page,'Auf diesem Gerät unterschreiben');
  await click(page,'Zur Unterschrift').catch(async error=>{throw Error(await page.locator('#status').textContent(),{cause:error});});await pad(page);
}
async function savedProject(page){
  return page.evaluate(async password=>{
    const {decryptProject}=await import('./js/project-files.mjs');
    const file=await (await (await navigator.storage.getDirectory()).getFileHandle('projekt.json')).getFile();
    return decryptProject(JSON.parse(await file.text()),password);
  },password);
}
async function inventory(page){
  await click(page,'Werkzeuge');await click(page,'Bestandsverwaltung');
}

test('Browser bucht lokal, speichert PDF und Projekt, erstellt danach ein historisches PDF ohne Buchung',{timeout:45000},async()=>{
  const context=await browser.newContext({acceptDownloads:true});
  try{
    const page=await app(context);
    assert.equal(await page.title(),'Malteser KeyManager');
    await page.getByText('Version 5.0.2',{exact:true}).waitFor();
    await configureFolder(page);await openProject(page,true);await draft(page);
    await page.getByLabel(/^Vorgangsdatum/).fill('13.02.2025');await sign(page);
    await click(page,'Buchen und speichern');
    await page.getByText(/Vorgang abgeschlossen. PDF gespeichert/).waitFor();
    const persisted=await savedProject(page);
    assert.equal(persisted.records.length,1);assert.equal(persisted.people[0].items.length,1);
    assert.equal(persisted.records[0].document.movements[0].serial,'Schlüssel-4711');
    assert.equal(persisted.records[0].document.date,'2025-02-13');
    assert.ok(!JSON.stringify(persisted).includes('data:image/png'));
    await inventory(page);await click(page,'Personen & Bestände');await click(page,'Bestand bearbeiten');
    await click(page,'PDF erneut erstellen');await click(page.locator('#workDialog'),'Auf diesem Gerät unterschreiben');await pad(page);
    await click(page,'PDF speichern');
    await page.getByText(/Nachträgliches PDF gespeichert/).waitFor();
    const pdfs=await page.evaluate(async()=>{
      const {readKeyManagerPDF}=await import('./js/formats.mjs');
      const files=[];for await(const [name,handle] of (await navigator.storage.getDirectory()).entries()){
        if(name.endsWith('.pdf')){
          const file=await handle.getFile(),document=await readKeyManagerPDF(file);
          files.push({name,size:file.size,date:document.date,signed:document.signers.person.date,id:document.id});
        }
      }return files;
    });
    assert.equal(pdfs.length,2);assert.ok(pdfs.every(f=>f.size>1000&&f.id===persisted.records[0].id&&f.date==='2025-02-13'));
    assert.equal(pdfs.find(f=>f.name.endsWith(' (2).pdf')).signed,new Date().toLocaleDateString('sv-SE'));
    assert.deepEqual(await savedProject(page),persisted);
  } finally {await context.close();}
});

test('Externe Unterschrift übersteht geschlossene Betreiberseite und wird erst nach Übernahme quittiert',{timeout:45000},async()=>{
  let operator=await browser.newContext();
  const signer=await browser.newContext();
  try{
    let page=await app(operator);await openProject(page,true);await draft(page);
    const calls=[];page.on('request',req=>{if(req.url().endsWith('schluessel-signatur.php'))calls.push(req.postDataJSON().action);});
    await click(page,'Unterschriftslink erstellen');await page.getByLabel('Auftrag in der verschlüsselten Projektdatei verwalten').check();await click(page,'Link erstellen und Auftrag speichern');
    const link=page.getByRole('textbox',{name:'Unterschriftslink',exact:true});
    await link.waitFor();const url=await link.inputValue();
    const pending=await savedProject(page);assert.equal(pending.signatureJobs[0].status,'pending');
    assert.equal(pending.records.length,0);
    const directories=(await readdir(temp)).filter(name=>name.startsWith('malteser-signatur-'));
    assert.equal(directories.length,1);
    const storage=join(temp,directories[0],pending.signatureJobs[0].id+'.json');
    const state=await readFile(storage,'utf8');
    assert.doesNotMatch(state,/Test Person|Schlüssel-4711/);
    assert.equal((await stat(storage)).mode&0o077,0);
    const savedFile=await page.evaluate(async()=>JSON.parse(await (await (await (await navigator.storage.getDirectory()).getFileHandle('projekt.json')).getFile()).text()));
    await operator.close();
    const recipient=await signer.newPage();await recipient.goto(url);
    await recipient.getByText('Test Person',{exact:true}).first().waitFor();
    await click(recipient,'Unterschreiben');await pad(recipient);await click(recipient,'Unterschrift senden');
    await recipient.getByText(/Unterschrift übermittelt/).waitFor();await stat(storage);
    await recipient.goto(url);await recipient.getByText(/bereits verwendet/).waitFor();
    operator=await browser.newContext();
    page=await app(operator);await openProject(page,savedFile);await inventory(page);await click(page,'Offene Unterschriften');
    await click(page,'Status prüfen und Unterschrift übernehmen');
    await page.getByText(/^Unterschrieben ·/).waitFor();
    assert.equal((await savedProject(page)).signatureJobs[0].status,'signed');
    await assert.rejects(stat(storage),{code:'ENOENT'});
    await click(page,'Vorgang öffnen');await page.getByText(/mit übernommenen Unterschriften/).waitFor();
    assert.equal(await page.locator('#form canvas[data-ink="1"]').count(),1);
    assert.equal((await savedProject(page)).records.length,0);
    const downloaded=page.waitForEvent('download');
    await click(page,'Buchen und speichern');
    assert.match((await downloaded).suggestedFilename(),/\.pdf$/);
    await page.getByText(/Vorgang abgeschlossen/).waitFor();
    assert.equal((await savedProject(page)).records.length,1);
    assert.ok(calls.includes('signature-create'));
  } finally {await signer.close();await operator.close();}
});

test('PHP-Relay begrenzt Fristen, widerruft und räumt abgelaufene Aufträge auf',async()=>{
  const {createHash,randomBytes}=await import('node:crypto');
  const hex=length=>randomBytes(length).toString('hex');
  const auth=hex(32),recipient=hex(32),cipher={iv:randomBytes(12).toString('base64'),ct:randomBytes(24).toString('base64')};
  const action=(operation,id,key,data)=>fetch(origin+'/schluessel-signatur.php',{method:'POST',
    headers:{'Content-Type':'application/json'},body:JSON.stringify({action:'signature-'+operation,id,auth:key,data})});
  const create=(id,hours,expires=Math.floor(Date.now()/1000)+hours*3600)=>action('create',id,auth,{
    hours,expires,recipient:createHash('sha256').update(recipient).digest('hex'),request:cipher
  });
  assert.equal((await create(hex(16),12)).status,400);
  const revoked=hex(16);assert.equal((await create(revoked,24)).status,201);
  assert.equal((await action('open',revoked,auth)).status,403);
  assert.equal((await action('revoke',revoked,recipient)).status,403);
  assert.equal((await action('ack',revoked,auth)).status,409);
  assert.equal((await action('revoke',revoked,auth)).status,200);
  assert.equal((await action('open',revoked,recipient)).status,410);
  const expired=hex(16);assert.equal((await create(expired,72)).status,201);
  const directory=(await readdir(temp)).find(name=>name.startsWith('malteser-signatur-'));
  const file=join(temp,directory,expired+'.json');
  const past=new Date(Date.now()-10000);
  await utimes(file,past,past);
  assert.equal((await action('open',expired,recipient)).status,410);
  await assert.rejects(stat(file),{code:'ENOENT'});
});

async function transponder(page){
  await page.evaluate(id=>localStorage.setItem('km5-kleverkey:/',JSON.stringify({[id]:{bindings:{transponder:'kleverkey'}}})),profile.id);
  await page.reload();
  await page.locator('#form .field-grid input[type=text]').first().fill('Test Person');
  await page.getByLabel('Gegenstandsart zum Hinzufügen').selectOption({label:'Transponder'});
  await click(page,'+ Gegenstand');
  await page.locator('#form fieldset').last().getByLabel(/^Seriennummer/).fill('0011223344556677');
}

test('Browser ignoriert KleverKey bei Nein und kann eine fehlgeschlagene PDF-Ablage erneut versuchen',{timeout:30000},async()=>{
  const context=await browser.newContext();
  try{
    const page=await app(context);
    const calls=[];page.on('request',req=>{if(req.url().endsWith('/kleverkey.php'))calls.push(req.url());});
    await configureFolder(page);
    await transponder(page);await openProject(page,true);await sign(page);
    await page.evaluate(()=>{
      const original=FileSystemFileHandle.prototype.createWritable;
      let fail=true;
      FileSystemFileHandle.prototype.createWritable=function(...args){
        if(fail&&this.name.endsWith('.pdf')){fail=false;throw Error('Simulierter PDF-Schreibfehler');}
        return original.apply(this,args);
      };
    });
    await click(page,'Buchen und speichern');await click(page,'Nein');
    await page.getByText(/PDF-Speicherung fehlgeschlagen/).waitFor();
    assert.equal((await savedProject(page)).records.length,0);
    await click(page,'Buchen und speichern');
    await page.getByText(/Vorgang abgeschlossen. PDF gespeichert/).waitFor();
    const stored=await savedProject(page);
    assert.equal(stored.records.length,1);assert.equal(stored.records[0].kleverkey.status,'none');
    assert.equal(calls.length,0);
  } finally {await context.close();}
});

test('Browser verbindet KleverKey separat und bucht automatisch mit simuliertem Anbieter',{timeout:40000},async()=>{
  const context=await browser.newContext({serviceWorkers:'block'});
  const api={...(await encryptProject({provider:'kleverkey',organization:'101',apiKey:'synthetisch'},password)),format:'km-api-encrypted'};
  const user={id:1,type:2,firstName:'Test',lastName:'Person'};
  const card={id:2,deviceHexId:'0011223344556677',name:'Testgerät',user:null,isSynced:true};
  const calls=[];
  try{
    await context.route('**/kleverkey.php',async route=>{
      const data=route.request().postDataJSON();calls.push(data.action??data.resource);
      let result={};
      if(data.action==='activate')result={token:'a'.repeat(64)};
      else if(data.action==='assign'){card.user=user;}
      else if(data.resource==='organization')result={id:101};
      else if(data.resource){const list=({'users':[user],'devices/smart-cards':[card]})[data.resource]??[];result={items:list,totalItems:list.length};}
      await route.fulfill({json:{data:result}});
    });
    const page=await app(context);await configureFolder(page);await transponder(page);
    await openProject(page,true);await sign(page);
    await page.evaluate(async data=>{
      const root=await navigator.storage.getDirectory(),handle=await root.getFileHandle('api.json',{create:true});
      const writer=await handle.createWritable();await writer.write(JSON.stringify(data));await writer.close();
      window.showOpenFilePicker=async()=>[handle];
    },api);
    await click(page,'Buchen und speichern');await click(page,'Ja');
    await page.getByRole('heading',{name:'KleverKey neu verbinden',exact:true}).waitFor();
    await click(page,'Datei auswählen / ändern');
    await page.locator('#workDialog input[type=password]').first().fill(password);
    await click(page,'KleverKey verbinden und synchronisieren');
    await page.getByText(/Ergebnis in der Bestandsdatei gespeichert/).waitFor({timeout:15000});
    const result=await savedProject(page);
    assert.equal(result.records.length,1);assert.equal(result.records[0].kleverkey.status,'success');
    assert.equal(calls.filter(action=>action==='assign').length,1);
    assert.ok(!calls.some(action=>action==='groups'||action==='detach'));
  } finally {await context.close();}
});

test('Browser übernimmt bereits zugeordneten Transponder und speichert Bestand sowie PDF',{timeout:40000},async()=>{
  const context=await browser.newContext({serviceWorkers:'block'});
  const api={...(await encryptProject({provider:'kleverkey',organization:'101',apiKey:'synthetisch'},password)),format:'km-api-encrypted'};
  const user={id:1,type:2,firstName:'Test',lastName:'Person'};
  const card={id:2,deviceHexId:'0011223344556677',name:'Testgerät',user,isSynced:true};
  const calls=[];
  try{
    await context.route('**/kleverkey.php',async route=>{
      const data=route.request().postDataJSON();calls.push(data.action??data.resource);
      let result={};
      if(data.action==='activate')result={token:'a'.repeat(64)};
      else if(data.action==='assign'){card.user=user;}
      else if(data.resource==='organization')result={id:101};
      else if(data.resource){const list=({'users':[user],'devices/smart-cards':[card]})[data.resource]??[];result={items:list,totalItems:list.length};}
      await route.fulfill({json:{data:result}});
    });
    const page=await app(context);await configureFolder(page);await transponder(page);
    const seed=structuredClone(project);
    seed.people[0].items=[{id:'vorhandener-transponder',type:'transponder',typeName:'Transponder',
      serial:card.deviceHexId,permissions:[],state:'held',old:false}];
    await openProject(page,await encryptProject(seed,password));await sign(page);
    await page.evaluate(async data=>{
      const root=await navigator.storage.getDirectory(),handle=await root.getFileHandle('api.json',{create:true});
      const writer=await handle.createWritable();await writer.write(JSON.stringify(data));await writer.close();
      window.showOpenFilePicker=async()=>[handle];
    },api);
    await click(page,'Buchen und speichern');await click(page,'Ja');
    await page.getByRole('heading',{name:'KleverKey neu verbinden',exact:true}).waitFor();
    await click(page,'Datei auswählen / ändern');
    await page.locator('#workDialog input[type=password]').first().fill(password);
    await click(page,'KleverKey verbinden und synchronisieren');
    await page.getByText(/Ergebnis in der Bestandsdatei gespeichert/).waitFor({timeout:15000});
    const result=await savedProject(page);
    assert.equal(result.records.length,1);assert.equal(result.records[0].kleverkey.status,'success');
    assert.equal(calls.filter(action=>action==='assign').length,0);
    assert.equal(result.people[0].items.length,1);
    assert.equal(result.people[0].items[0].id,'vorhandener-transponder');
    assert.equal(await page.evaluate(async()=>{
      const files=[];for await(const name of (await navigator.storage.getDirectory()).keys())files.push(name);
      return files.filter(name=>name.endsWith('.pdf')).length;
    }),1);
    assert.ok(!calls.some(action=>action==='groups'||action==='detach'));
  } finally {await context.close();}
});

test('PWA-Update ersetzt alte Caches und behält die Einstellungen',{timeout:30000,skip:!process.env.KM_PRIOR_INSTALLATION},async()=>{
  const context=await browser.newContext();
  const marker=join(temp,'prior');await writeFile(marker,'1');
  try {
    const page=await app(context);
    await page.getByText('Version '+(process.env.KM_PRIOR_VERSION??'5.0.0-beta.4'),{exact:true}).waitFor();
    const terminal=await app(context,'/terminal/');
    await terminal.waitForFunction(()=>navigator.serviceWorker.controller?.scriptURL.endsWith('/terminal/sw.js'));
    await terminal.getByText('Version '+(process.env.KM_PRIOR_VERSION??'5.0.0-beta.4'),{exact:true}).waitFor();
    await page.waitForFunction(()=>navigator.serviceWorker.controller);
    const cacheNames=await page.evaluate(async()=>{
      const main=location.origin+'/', terminal=main+'terminal/';
      const unrelated='malteser-keymanager-beta5:'+main+'parallel/:5.0.0';
      await caches.open(unrelated);
      return {
        previous:[...await caches.keys()].filter(name=>
          name==='malteser-keymanager:'+main+':5.0.1'||
          name==='malteser-mobil-terminal:'+terminal+':5.0.1'),
        current:['malteser-keymanager:'+main+':5.0.2','malteser-mobil-terminal:'+terminal+':5.0.2'],
        unrelated
      };
    });
    assert.equal(cacheNames.previous.length,2);
    const key=configKey('/');
    const snapshot=await page.evaluate(key=>localStorage.getItem(key),key);
    await rm(marker);
    await page.evaluate(async()=>{await (await navigator.serviceWorker.getRegistration()).update();});
    await Promise.all([page.waitForEvent('framenavigated',{predicate:frame=>frame===page.mainFrame()}),
      click(page,'Anwendung aktualisieren')]);
    await page.getByText('Version 5.0.2',{exact:true}).waitFor();
    await terminal.evaluate(async()=>{await (await navigator.serviceWorker.getRegistration()).update();});
    await Promise.all([terminal.waitForEvent('framenavigated',{predicate:frame=>frame===terminal.mainFrame()}),
      click(terminal,'Terminal aktualisieren')]);
    await terminal.getByText('Version 5.0.2',{exact:true}).waitFor();
    assert.equal(await terminal.title(),'Malteser KeyManager');
    assert.equal(await page.evaluate(key=>localStorage.getItem(key),key),snapshot);
    assert.equal(await page.title(),'Malteser KeyManager');
    await page.waitForFunction(async ({previous,current,unrelated})=>{
      const names=await caches.keys();
      return previous.every(name=>!names.includes(name))&&current.every(name=>names.includes(name))&&names.includes(unrelated);
    },cacheNames);
    assert.deepEqual(await page.evaluate(async ([main,terminal])=>{
      const app=await caches.open(main),mobile=await caches.open(terminal);
      return [!!await app.match('/js/app.mjs'),!!await app.match('/js/kleverkey.mjs'),
        !!await mobile.match('/js/model-core.mjs'),!!await app.match('/js/app-beta4.mjs')];
    },cacheNames.current),[true,true,true,false]);
    await context.setOffline(true);await page.reload();await terminal.reload();
    await page.getByText('Version 5.0.2',{exact:true}).waitFor();
    await terminal.getByText('Version 5.0.2',{exact:true}).waitFor();
  } finally {await rm(marker,{force:true});await context.close();}
});

test('Bisheriges Mobil-Terminal koppelt per QR und überträgt einen Scan mit dauerhafter Sitzung',{timeout:25000},async()=>{
  const context=await browser.newContext(),phone=await browser.newContext({hasTouch:true,viewport:{width:390,height:844}});
  try {
    const page=await app(context);
    await click(page,'Mobil-Terminal koppeln');
    const duration=page.getByLabel('Verbindungsdauer');
    assert.deepEqual(await duration.locator('option').allTextContents(),['5 Minuten','15 Minuten','30 Minuten','60 Minuten','120 Minuten','Dauerhaft verbunden']);
    await duration.selectOption('0');await click(page,'Kopplung starten');
    const qr=page.locator('#pairQR');await qr.waitFor();
    const link=await qr.evaluate(canvas=>{
      const bitmap=canvas.getContext('2d').getImageData(0,0,canvas.width,canvas.height);
      return globalThis.jsQR(bitmap.data,bitmap.width,bitmap.height).data;
    });
    const recipient=await phone.newPage();
    await recipient.goto(origin+'/terminal/'+new URL(link).hash);
    await recipient.getByText('Verbunden · dauerhaft',{exact:true}).waitFor();
    await page.getByText('Terminal verbunden · dauerhaft',{exact:true}).waitFor();
    await recipient.getByLabel('Seriennummer oder Vorgangscode').fill('TEST-4711');
    await click(recipient,'Eingabe übertragen');
    await page.getByRole('heading',{name:'Terminal-Scan prüfen',exact:true}).waitFor();
    await click(page,'Scan übernehmen');
    await page.getByText('Scan übernommen.',{exact:true}).waitFor();
  } finally {await phone.close();await context.close();}
});


test('Althistorie ergänzt fehlende Angaben, verlangt frische Unterschriften und erzeugt ein reines Nachtrags-PDF',{timeout:30000},async()=>{
  const context=await browser.newContext({acceptDownloads:true});
  const old=structuredClone(project);
  old.people[0].name='Heutiger Name';
  old.people[0].items=[{id:'current',state:'held',type:'key',typeName:'Schlüssel',label:'Heutiger Bestand',serial:'HEUTE-9',permissions:[]}];
  old.records=[{id:'Altbuch-42',date:'2023-08-14',mode:'swap',person:'Historischer Name',personId:'p',
    notes:'Alte Bemerkung',
    movements:[{type:'key',typeName:'Schlüssel',movement:'return',label:'Alter Schlüssel',permissions:['Historische Gruppe']},
      {type:'transponder',typeName:'Transponder',movement:'issue',serial:'HIST-2',notes:'Alte Mediennotiz'}]},
    {id:'ARCH-7',date:'2025-01-02',mode:'return',person:'Ehemalige Person',personId:'deleted',movements:[]}];
  try {
    const page=await app(context);
    const writes=[];page.on('request',req=>{if(req.url().endsWith('.php'))writes.push(req.url());});
    await openProject(page,await encryptProject(old,password));
    await inventory(page);await click(page,'Personen & Bestände');await click(page,'Bestand bearbeiten');
    await click(page,'PDF erneut erstellen');
    const history=page.locator('#workDialog');
    await history.getByRole('heading',{name:'Historische Angaben ergänzen'}).waitFor();
    assert.equal(await history.getByText('Name: Historischer Name',{exact:true}).count(),1);
    assert.equal(await history.getByRole('textbox',{name:'Ursprüngliche Vorgangsnummer',exact:true}).count(),0);
    await history.getByRole('textbox',{name:'Name',exact:true}).fill('Aussteller Nachtrag');
    await history.getByRole('textbox',{name:'Seriennummer',exact:true}).fill('ERG-1');
    await history.getByText('Vorgangsdetails',{exact:true}).click();
    await history.getByRole('textbox',{name:'Ergänzung zum historischen Eintrag',exact:true}).fill('Nachgetragene Erläuterung');
    await click(history,'Angaben prüfen und unterschreiben');
    await click(history,'PDF speichern');
    await history.getByText('Bitte alle historischen Rollen neu unterschreiben.',{exact:true}).waitFor();
    for(const role of ['Empfangende Person','Ausgebende / annehmende Person']){
      const card=history.locator('section').filter({has:page.getByRole('heading',{name:role,exact:true})})
        .filter({has:page.getByRole('button',{name:'Auf diesem Gerät unterschreiben',exact:true})}).last();
      await click(card,'Auf diesem Gerät unterschreiben');await pad(page);
    }
    const delivered=page.waitForEvent('download');await click(history,'PDF speichern');
    const pdf=await delivered;
    const rendered=execFileSync(process.env.KM_PDFTOTEXT,['-layout',await pdf.path(),'-'],{encoding:'utf8'});
    for(const required of ['Nachträglich erstelltes Übergabeprotokoll','Altbuch-42','14.08.2023','Historischer Name',
      'Aussteller Nachtrag','Alter Schlüssel','Historische Gruppe','Alte Bemerkung','HIST-2','ERG-1',
      'Alte Mediennotiz','Nachgetragene Erläuterung','Rückgaben','Ausgaben']){
      assert.ok(rendered.includes(required),required+' fehlt im PDF.');
    }
    assert.ok(!rendered.includes('Heutiger Bestand'));
    assert.ok(!rendered.includes('Heutiger Name'));
    assert.deepEqual(await savedProject(page),old);
    await inventory(page);await click(page,'Personen & Bestände');
    const archived=page.locator('section').filter({has:page.getByRole('heading',{name:'Vorgangshistorie ohne zugeordnete Person',exact:true})}).last();
    await click(archived,'PDF erneut erstellen');
    await page.getByText('Name: Ehemalige Person',{exact:true}).waitFor();
    await page.getByText('Archivdatum: 02.01.2025',{exact:true}).waitFor();
    assert.deepEqual(writes,[]);
  } finally {await context.close();}
});

async function currentFile(page) {
  return page.evaluate(async()=>JSON.parse(await (await (await (await navigator.storage.getDirectory())
    .getFileHandle('projekt.json')).getFile()).text()));
}

test('Historischer Nachtrag bewahrt lokale Signatur und Vorschläge über Neustart und speichert nach freiem Unterschriftslink als PDF',{timeout:45000},async()=>{
  let operator=await browser.newContext();
  const signer=await browser.newContext({hasTouch:true,viewport:{width:390,height:844}});
  const old=structuredClone(project);
  old.records=[{id:'HIST-EXTERN',person:'Historischer Name',personId:'p',date:'2023-02-04',mode:'issue',
    movements:[{type:'key',typeName:'Schlüssel',movement:'issue',serial:'ALT-299',label:'Bezeichnung aus Altakte'}]}];
  try {
    let page=await app(operator);
    await page.evaluate(key=>{
      const value=JSON.parse(localStorage.getItem(key));
      value.profiles[0].contact='Ansprechpartner Vorschlag';
      value.personal.name='Aussteller Vorschlag';
      localStorage.setItem(key,JSON.stringify(value));
    },configKey('/'));
    await page.reload();await configureFolder(page);
    await openProject(page,await encryptProject(old,password));await inventory(page);
    await click(page,'Personen & Bestände');await click(page,'Bestand bearbeiten');await click(page,'PDF erneut erstellen');
    let history=page.locator('#workDialog');
    const proposedName=history.getByRole('textbox',{name:'Name (Vorschlag)',exact:true});
    const proposedContact=history.getByRole('textbox',{name:'Ansprechpartner (Vorschlag)',exact:true});
    assert.equal(await proposedName.inputValue(),'Aussteller Vorschlag');
    assert.equal(await proposedContact.inputValue(),'Ansprechpartner Vorschlag');
    await proposedName.fill('Aussteller Geprüft');await proposedContact.fill('Ansprechpartner Geprüft');
    await click(history,'Angaben prüfen und unterschreiben');
    const cards=history.locator('.historical-signatures > section');
    assert.equal(await cards.count(),2);
    assert.equal(await cards.getByRole('button',{name:'Mit Mobil-Terminal unterschreiben',exact:true}).count(),2);
    await click(cards.first(),'Auf diesem Gerät unterschreiben');await pad(page);
    await cards.first().getByText(/Unterzeichnet am/).waitFor();
    await click(cards.last(),'Unterschriftslink erstellen');
    assert.deepEqual(await page.getByLabel('Gültigkeit').locator('option').allTextContents(),['24 Stunden','48 Stunden','72 Stunden']);
    await page.getByLabel('Gültigkeit').selectOption('72');
    await page.getByLabel('Auftrag in der verschlüsselten Projektdatei verwalten').check();await click(page,'Link erstellen und Auftrag speichern');
    const input=page.getByRole('textbox',{name:'Unterschriftslink',exact:true});await input.waitFor();
    const link=await input.inputValue(),before=await savedProject(page);
    assert.equal(before.signatureJobs[0].hours,72);
    assert.equal(before.historicalDrafts[0].record.contact,'Ansprechpartner Geprüft');
    assert.ok(before.historicalDrafts[0].signatures.person.png);
    assert.equal(before.historicalDrafts[0].signatures.official,undefined);
    assert.deepEqual(before.records,old.records);
    const file=await currentFile(page);
    await operator.close();
    const phone=await signer.newPage();await phone.goto(link);
    await phone.getByText('Ansprechpartner Geprüft',{exact:true}).waitFor();
    await phone.getByText('Bezeichnung aus Altakte',{exact:true}).waitFor();
    await click(phone,'Unterschreiben');await pad(phone);await click(phone,'Unterschrift senden');
    await phone.getByText(/Unterschrift übermittelt/).waitFor();
    operator=await browser.newContext();
    page=await app(operator);await configureFolder(page);await openProject(page,file);
    const writes=[];page.on('request',req=>{if(req.url().endsWith('kleverkey.php'))writes.push(req.url());});
    await inventory(page);await click(page,'Offene Unterschriften');
    await page.getByText('1 von 2 Unterschriften',{exact:true}).waitFor();
    await click(page,'Nachtrag öffnen');
    history=page.locator('#workDialog');
    await history.getByText('Aussteller Geprüft',{exact:true}).last().waitFor();
    assert.equal(await history.locator('canvas[data-ink="1"]').count(),1);
    await click(history,'Schließen');
    await inventory(page);await click(page,'Offene Unterschriften');
    await click(page,'Status prüfen und Unterschrift übernehmen');
    await page.getByText(/PDF gespeichert: .*\.pdf/).first().waitFor();
    const after=await savedProject(page);
    assert.deepEqual(after.records,old.records);assert.deepEqual(after.people,old.people);
    const saved=after.historicalDrafts[0];
    assert.ok(saved.pdfName&&saved.signatures.person.png&&saved.signatures.official.png);
    assert.equal(operator.pages().length,1);assert.deepEqual(writes,[]);
    const bytes=await page.evaluate(async name=>Array.from(new Uint8Array(await (await (await (await navigator.storage.getDirectory())
      .getFileHandle(name)).getFile()).arrayBuffer())),saved.pdfName);
    const content=execFileSync(process.env.KM_PDFTOTEXT,['-layout','-','-'],{input:Buffer.from(bytes),encoding:'utf8'});
    for(const text of ['Nachträglich erstelltes Übergabeprotokoll','04.02.2023','Ansprechpartner Geprüft','Aussteller Geprüft','ALT-299'])assert.ok(content.includes(text),text);
  } finally {await signer.close();await operator.close();}
});

test('Pflichtfehler sind neutral markiert, markieren und fokussieren das erste Feld in iPhone- und iPad-Viewports',{timeout:30000},async()=>{
  for(const viewport of [{width:390,height:844},{width:820,height:1180}]){
    const context=await browser.newContext({hasTouch:true,isMobile:true,viewport});
    try{
      const page=await app(context);
      await click(page,'Buchen und speichern');
      const status=page.locator('#status');
      await status.getByText(/Name fehlt/,{exact:false}).waitFor();
      assert.equal(await status.getAttribute('role'),'alert');
      const input=page.locator('[data-validation-field="people.person.name"]');
      await page.waitForFunction(()=>document.activeElement?.dataset.validationField==='people.person.name');
      assert.equal(await input.getAttribute('aria-invalid'),'true');
      assert.equal(await input.evaluate(node=>getComputedStyle(node).borderTopColor),'rgb(98, 98, 108)');
      const rect=await input.boundingBox();assert.ok(rect.y>=0&&rect.y+rect.height<viewport.height);
      assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth),viewport.width);
      assert.match(await page.getByLabel(/^Vorgangsdatum/).inputValue(),/^\d{2}\.\d{2}\.\d{4}$/);
      if(process.env.KM_SCREENSHOTS){
        await mkdir(process.env.KM_SCREENSHOTS,{recursive:true});
        await page.screenshot({path:join(process.env.KM_SCREENSHOTS,(process.env.KM_ENGINE??'chromium')+'-'+viewport.width+'.png')});
      }
      await input.fill('Test Person');assert.equal(await input.getAttribute('aria-invalid'),null);
    } finally {await context.close();}
  }
});

test('Historische Eingaben und drei Unterschriftswege passen in iPhone- und iPad-Viewports',{timeout:30000},async()=>{
  const old=structuredClone(project);
  old.records=[{id:'ARCH-7',person:'Historischer Name',personId:'p',date:'2023-02-04',mode:'issue',
    movements:[{type:'key',typeName:'Schlüssel',movement:'issue',serial:'ARCHIV-1'}]}];
  for(const viewport of [{width:390,height:844},{width:820,height:1180}]){
    const context=await browser.newContext({hasTouch:true,isMobile:true,viewport});
    try{
      const page=await app(context);
      await page.evaluate(()=>{window.showOpenFilePicker=undefined;});
      await click(page,'Arbeitsbereich öffnen');
      await page.locator('#workDialog input[type=file]').first().setInputFiles({
        name:'testbestand.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(await encryptProject(old,password)))
      });
      await page.locator('#workDialog input[type=password]').first().fill(password);
      await click(page,'Arbeitsbereich öffnen und synchronisieren');
      await inventory(page);await click(page,'Personen & Bestände');await click(page,'Bestand bearbeiten');await click(page,'PDF erneut erstellen');
      const history=page.locator('#workDialog');
      await history.getByText('Archivdatum: 04.02.2023',{exact:true}).waitFor();
      await history.getByRole('textbox',{name:'Name',exact:true}).fill('Aussteller');
      await history.getByLabel('Ursprüngliches Vorgangsdatum').fill('03.02.2023');
      await click(history,'Angaben prüfen und unterschreiben');
      const buttons=history.locator('.historical-signatures > section').first().getByRole('button');
      assert.deepEqual(await buttons.allTextContents(),['Auf diesem Gerät unterschreiben','Mit Mobil-Terminal unterschreiben','Unterschriftslink erstellen']);
      const sizes=await buttons.evaluateAll(nodes=>nodes.map(node=>{
        const {height,width}=node.getBoundingClientRect();return {height,width};
      }));
      assert.ok(sizes.every(size=>size.height>=44&&Math.abs(size.width-sizes[0].width)<1));
      assert.equal(await history.locator('.dialog-body').evaluate(node=>node.scrollWidth<=node.clientWidth),true);
      if(process.env.KM_SCREENSHOTS){
        await mkdir(process.env.KM_SCREENSHOTS,{recursive:true});
        await buttons.first().scrollIntoViewIfNeeded();
        await page.screenshot({path:join(process.env.KM_SCREENSHOTS,(process.env.KM_ENGINE??'chromium')+'-nachtrag-'+viewport.width+'.png')});
      }
    } finally {await context.close();}
  }
});

async function openSafariProject(page,encryptedProject) {
  await page.evaluate(()=>{
    window.showOpenFilePicker=undefined;
    window.showSaveFilePicker=undefined;
    window.showDirectoryPicker=undefined;
  });
  await click(page,'Arbeitsbereich öffnen');
  await page.locator('#workDialog input[type=file]').first().setInputFiles({
    name:'bestand.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(encryptedProject))
  });
  await page.locator('#workDialog input[type=password]').first().fill(password);
  await click(page,'Arbeitsbereich öffnen und synchronisieren');
  await page.locator('#workDialog').waitFor({state:'hidden'});
}

async function downloadProject(page){
  const download=page.waitForEvent('download');
  await click(page,'Verschlüsselte Projektdatei herunterladen');
  const file=await download;
  assert.match(file.suggestedFilename(),/\.json$/);
  const sealed=JSON.parse(await readFile(await file.path(),'utf8'));
  assert.equal(sealed.format,'km-encrypted');
  return decryptProject(sealed,password);
}

test('Safari ohne Dateisystem koppelt reguläre und historische Unterschriftsaufträge mit Download und Neustart',{timeout:110000},async()=>{
  for(const [viewport,historical] of [[{width:390,height:844},false],[{width:820,height:1180},true]]){
    const options={acceptDownloads:true,isMobile:true,hasTouch:true,viewport};
    let operator=await browser.newContext(options);
    const signer=await browser.newContext(options);
    const old=structuredClone(project);
    if(historical)old.records=[{id:'HIST-SAFARI',person:'Historischer Name',personId:'p',date:'2023-02-04',mode:'issue',
      movements:[{type:'key',typeName:'Schlüssel',movement:'issue',serial:'SAFARI-299'}]}];
    const original=await encryptProject(old,password);
    try {
      let page=await app(operator);await openSafariProject(page,original);
      if(historical){
        await inventory(page);await click(page,'Personen & Bestände');await click(page,'Bestand bearbeiten');await click(page,'PDF erneut erstellen');
        const panel=page.locator('#workDialog');
        await panel.getByRole('textbox',{name:'Name',exact:true}).fill('Ausgeber Safari');
        await click(panel,'Angaben prüfen und unterschreiben');
        const cards=panel.locator('.historical-signatures > section');
        await click(cards.first(),'Auf diesem Gerät unterschreiben');await pad(page);
        await cards.first().getByText(/Unterzeichnet am/).waitFor();
        await click(cards.last(),'Unterschriftslink erstellen');
      }else{
        await draft(page);await click(page,'Unterschriftslink erstellen');
      }
      await page.getByLabel('Auftrag in der verschlüsselten Projektdatei verwalten').check();await click(page,'Link erstellen und Auftrag speichern');
      await page.getByRole('heading',{name:'Verschlüsselte Projektdatei sichern',exact:true}).waitFor({timeout:12000}).catch(async error=>{throw Error(await page.locator('#workDialog').innerText(),{cause:error});});
      assert.equal(await page.getByRole('textbox',{name:'Unterschriftslink',exact:true}).count(),0);
      assert.equal(await page.getByRole('button',{name:'Projektdatei gespeichert – Link anzeigen',exact:true}).isEnabled(),false);
      const storage=await operator.storageState();
      const checkpoint=storage.origins.flatMap(origin=>origin.localStorage).find(entry=>entry.name.startsWith('km-signature-recovery:'));
      assert.ok(checkpoint);assert.equal(JSON.parse(checkpoint.value).format,'km-encrypted');
      assert.doesNotMatch(checkpoint.value,/Test Person|Historischer Name|SAFARI-299|owner|recipient/);
      await operator.close();
      operator=await browser.newContext({...options,storageState:storage});
      page=await app(operator);await openSafariProject(page,original);
      await page.getByText(/Lokal gesicherte Unterschriftsaufträge wiederhergestellt/).waitFor();
      await inventory(page);await click(page,'Offene Unterschriften');await click(page,'Link anzeigen');
      const portable=await downloadProject(page);
      assert.equal(portable.signatureJobs[0].status,'pending');
      assert.deepEqual(portable.records,old.records);
      if(historical)assert.ok(portable.historicalDrafts[0].signatures.person.png);
      await click(page,'Projektdatei gespeichert – Link anzeigen');
      const field=page.getByRole('textbox',{name:'Unterschriftslink',exact:true});
      await field.waitFor();const link=await field.inputValue();
      const phone=await signer.newPage();await phone.goto(link);
      await click(phone,'Unterschreiben');await pad(phone);await click(phone,'Unterschrift senden');
      await phone.getByText(/Unterschrift übermittelt/).waitFor();
      const writes=[];page.on('request',req=>{if(req.url().endsWith('kleverkey.php'))writes.push(req.url());});
      await click(page,'Schließen');await inventory(page);await click(page,'Offene Unterschriften');
      const pdf=historical?page.waitForEvent('download'):null;
      await click(page,'Status prüfen und Unterschrift übernehmen');
      await page.getByText(/^Unterschrieben ·/).waitFor();
      if(pdf)assert.match((await pdf).suggestedFilename(),/\.pdf$/);
      const relayHome=(await readdir(temp)).find(name=>name.startsWith('malteser-signatur-'));
      const relayFile=join(temp,relayHome,portable.signatureJobs[0].id+'.json');
      assert.ok(JSON.parse(await readFile(relayFile,'utf8')).result);
      await click(page,'Übernahme abschließen');
      const signed=await downloadProject(page);
      assert.deepEqual(signed.records,old.records);assert.deepEqual(signed.people,old.people);
      assert.ok(!signed.signatureJobs[0].acknowledged);
      await click(page,'Speicherung bestätigen und Serverkopie entfernen');
      await page.getByText(/^Unterschrieben ·/).waitFor();
      await assert.rejects(stat(relayFile),{code:'ENOENT'});
      assert.ok(signed.signatureJobs[0].png);
      assert.deepEqual(writes,[]);
      if(historical){
        assert.ok(signed.historicalDrafts[0].pdfName);
        assert.ok(signed.historicalDrafts[0].signatures.official.png);
      }else{
        await click(page,'Vorgang öffnen');
        await page.locator('#form canvas[data-ink="1"]').waitFor();
      }
    } finally {await signer.close();await operator.close();}
  }
});

test('Safari gibt bei gesperrtem Browserspeicher keinen ungesicherten Link frei',{timeout:25000},async()=>{
  const context=await browser.newContext({hasTouch:true,isMobile:true,viewport:{width:390,height:844}});
  try {
    const page=await app(context);await openSafariProject(page,encrypted);await draft(page);
    await page.evaluate(()=>{
      const save=Storage.prototype.setItem;
      Storage.prototype.setItem=function(key,value){
        if(key.startsWith('km-signature-recovery:'))throw new DOMException('Speicher gesperrt','QuotaExceededError');
        return save.call(this,key,value);
      };
    });
    const calls=[];page.on('request',req=>{if(req.url().endsWith('schluessel-signatur.php'))calls.push(req.url());});
    await click(page,'Unterschriftslink erstellen');await page.getByLabel('Auftrag in der verschlüsselten Projektdatei verwalten').check();await click(page,'Link erstellen und Auftrag speichern');
    await page.getByText(/verschlüsselte Sicherung konnte nicht im Browser gespeichert werden/).waitFor();
    assert.equal(await page.getByRole('textbox',{name:'Unterschriftslink',exact:true}).count(),0);
    assert.deepEqual(calls,[]);
  } finally {await context.close();}
});

test('Nachtrags-PDF liefert decodierbare Gegenstands- und mehrteilige Vollcodes sowie einen buchungssicheren PDF-Anhang',{timeout:60000},async()=>{
  const context=await browser.newContext({acceptDownloads:true});
  const old=structuredClone(project);
  let seed=381599;
  const notes=Array.from({length:1400},()=>{seed=(1664525*seed+1013904223)>>>0;return 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789'[seed%36];}).join('');
  old.records=[{id:'Altbuch-QR-42',date:'2026-12-17',mode:'swap',person:'Marcus Hoffmann',personId:'p',
    people:{person:{name:'Marcus Hoffmann',firstName:'Marcus',lastName:'Hoffmann'},official:{name:'Aussteller Test'}},
    movements:[
      {type:'key',typeName:'Schlüssel',movement:'return',serial:'OLD-991',qr:'serial'},
      {type:'transponder',typeName:'Transponder',movement:'issue',serial:'NEW-182',identifier:'ID-182',qr:'identifier',notes}
    ]}];
  try {
    const page=await app(context);
    const writes=[];page.on('request',req=>{if(req.url().endsWith('.php'))writes.push(req.url());});
    await page.evaluate(key=>{
      const settings=JSON.parse(localStorage.getItem(key)),profile=settings.profiles[0];
      profile.pdf.qr='full';profile.pdf.qrConsent=false;profile.pdf.qrPeople=false;
      profile.features.multipart=true;profile.features.attachment=true;
      localStorage.setItem(key,JSON.stringify(settings));
    },configKey('/'));
    const usesDownloads=process.env.KM_ENGINE==='webkit';
    const inputProject=await encryptProject(old,password);
    await page.reload();
    if(usesDownloads)await openSafariProject(page,inputProject);
    else await openProject(page,inputProject);
    await inventory(page);await click(page,'Personen & Bestände');await click(page,'Bestand bearbeiten');await click(page,'PDF erneut erstellen');
    const history=page.locator('#workDialog');
    await click(history,'Angaben prüfen und unterschreiben');
    const roles=history.locator('.historical-signatures > section');
    for(let n=0;n<2;n++){
      await click(roles.nth(n),'Auf diesem Gerät unterschreiben');await pad(page);
      await roles.nth(n).getByText(/Unterzeichnet am/).waitFor();
    }
    const delivered=page.waitForEvent('download');await click(history,'PDF speichern');
    const pdf=await delivered,file=await pdf.path();
    assert.equal(pdf.suggestedFilename(),'Hoffmann_Marcus_Tausch_2026-12-17.pdf');
    const fileBytes=await readFile(file);
    const record=await page.evaluate(async data=>{
      const {readKeyManagerPDF}=await import('./js/formats.mjs');
      return readKeyManagerPDF(new Blob([Uint8Array.from(data)]));
    },Array.from(fileBytes));
    assert.equal(record.id,'Altbuch-QR-42');assert.equal(record.date,'2026-12-17');assert.ok(record.reissue);
    assert.equal(record.movements[0].qr,'serial');assert.equal(record.movements[1].qr,'identifier');
    assert.ok(record.signers.person.date);assert.equal(record.movements[1].notes,notes);
    const prefix=join(temp,'nachtrag-raster');
    execFileSync(process.env.KM_PDFTOPPM,['-r','150','-png',file,prefix]);
    const pages=(await readdir(temp)).filter(name=>name.startsWith('nachtrag-raster-'));
    const scanned=new Set();
    for(const entry of pages){
      const png=await readFile(join(temp,entry));
      const detected=await page.evaluate(async encoded=>{
        const image=new Image();image.src='data:image/png;base64,'+encoded;await image.decode();
        const canvas=document.createElement('canvas');canvas.width=image.width;canvas.height=image.height;
        const ctx=canvas.getContext('2d',{willReadFrequently:true});ctx.drawImage(image,0,0);
        const codes=[];
        const scan=(left,top,right,bottom)=>{
          const x=Math.floor(left*image.width/595),y=Math.floor(top*image.height/842);
          const width=Math.ceil((right-left)*image.width/595),height=Math.ceil((bottom-top)*image.height/842);
          const data=ctx.getImageData(x,y,width,height),code=globalThis.jsQR(data.data,data.width,data.height,{inversionAttempts:'dontInvert'});
          if(code)codes.push(code.data);
        };
        for(const [left,right] of [[35,225],[220,413]])for(let top=0;top<842;top+=25)scan(left,top,right,Math.min(top+218,842));
        for(const [left,right] of [[465,575],[197,317]])for(let top=0;top<842;top+=40)scan(left,top,right,Math.min(top+150,842));
        return codes;
      },png.toString('base64'));
      detected.forEach(code=>scanned.add(code));
    }
    assert.ok(scanned.has('OLD-991'),[...scanned].map(code=>code.slice(0,20)).join(', '));assert.ok(scanned.has('ID-182'));
    const parts=[...scanned].filter(code=>code.startsWith('KM4:2:P:'));
    assert.ok(parts.length>1);
    assert.equal(parts.length,Number(parts[0].split(':')[5]),parts.map(part=>part.split(':').slice(4,6).join('/')).join(', '));
    const transaction=await page.evaluate(async parts=>{
      const {qrCollector}=await import('./js/formats.mjs'),collector=qrCollector();
      let result;
      for(const part of parts)result=await collector.add(part);
      return result.record;
    },parts);
    assert.equal(transaction.id,record.id);assert.ok(transaction.reissue);
    assert.deepEqual(transaction.people,{});
    assert.equal(transaction.movements[1].notes,notes);
    await click(page,'Werkzeuge');await page.getByRole('button',{name:/Protokoll importieren/}).click();
    await page.getByLabel('KeyManager-PDF auswählen').setInputFiles(file);
    await page.getByRole('heading',{name:'Nachträglich erstelltes Übergabeprotokoll',exact:true}).waitFor();
    assert.equal(await page.getByRole('button',{name:'Auswahl übernehmen',exact:true}).count(),0);
    await click(page,'Schließen');
    await click(page,'Werkzeuge');await page.getByRole('button',{name:/Protokoll importieren/}).click();
    for(const part of parts){
      await page.getByLabel('KM4-Vorgangscode einfügen').fill(part);await click(page,'Code prüfen');
    }
    await page.getByRole('heading',{name:'Nachträglich erstelltes Übergabeprotokoll',exact:true}).waitFor();
    assert.equal(await page.getByRole('button',{name:'Auswahl übernehmen',exact:true}).count(),0);
    assert.deepEqual(writes,[]);
    if(!usesDownloads)assert.deepEqual(await savedProject(page),old);
  } finally {await context.close();}
});

test('Unabhängige Unterschriftsaufträge mit und ohne Projekt, verschlüsselter Transfer und bewusster Abschluss',{timeout:90000},async()=>{
  for(const withProject of [false,true]){
    const options={acceptDownloads:true,hasTouch:true,isMobile:true,viewport:{width:withProject?820:390,height:900}};
    const operator=await browser.newContext(options),other=await browser.newContext(options),signer=await browser.newContext(options);
    try{
      let page=await app(operator);
      const projectCopy=structuredClone(project);
      if(withProject)await openSafariProject(page,projectCopy);
      else await page.evaluate(()=>{window.showOpenFilePicker=window.showSaveFilePicker=window.showDirectoryPicker=undefined;});
      await draft(page);
      await click(page,'Unterschriftslink erstellen');
      assert.equal(await page.getByLabel('Auftrag in der verschlüsselten Projektdatei verwalten').count(),0);
      await page.getByLabel('Gültigkeit').selectOption('48');await click(page,'Link erstellen und Auftrag speichern');
      const link=page.getByRole('textbox',{name:'Unterschriftslink',exact:true});await link.waitFor();
      const url=await link.inputValue();
      await page.locator('#workDialog').getByRole('button',{name:'Schließen',exact:true}).click();
      await click(page,'Werkzeuge');await page.locator('#workDialog').getByRole('button',{name:'Offene Unterschriften',exact:true}).click();
      await click(page,'Aufträge exportieren');
      await page.getByLabel('Exportpasswort',{exact:true}).fill('Test-Ablage-Passwort-2026');
      await page.getByLabel('Passwort wiederholen').fill('Test-Ablage-Passwort-2026');
      const [backup]=await Promise.all([page.waitForEvent('download'),click(page,'Verschlüsselte Auftragsdatei herunterladen')]);
      const secured=await readFile(await backup.path());
      assert.equal(JSON.parse(secured.toString()).format,'km-encrypted');assert.doesNotMatch(secured.toString(),/Test Person|Schlüssel-4711|recipient/);
      await page.close();
      const recipient=await signer.newPage();await recipient.goto(url);
      await click(recipient,'Unterschreiben');await pad(recipient);await click(recipient,'Unterschrift senden');
      await recipient.getByText(/Unterschrift übermittelt/).waitFor();
      await recipient.goto(url);await recipient.getByText(/bereits verwendet/).waitFor();
      page=await app(operator);await click(page,'Werkzeuge');
      await page.locator('#workDialog').getByRole('button',{name:'Offene Unterschriften',exact:true}).click();
      await page.getByText(/Ausstehend · Erstellt/).waitFor();
      const recovery=await app(other);
      await click(recovery,'Werkzeuge');await recovery.locator('#workDialog').getByRole('button',{name:'Offene Unterschriften',exact:true}).click();
      if(!withProject){
        const tampered=await decryptProject(JSON.parse(secured.toString()),'Test-Ablage-Passwort-2026');
        tampered.jobs[0].draft.people.person.name='Andere Testperson';
        const resealed=await encryptProject(tampered,'Test-Ablage-Passwort-2026');
        await recovery.getByLabel('Aufträge importieren').setInputFiles({
          name:'manipuliert.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(resealed))
        });
        await recovery.getByLabel('Exportpasswort',{exact:true}).fill('Test-Ablage-Passwort-2026');
        await click(recovery,'Aufträge importieren');
        await recovery.locator('#workDialogError').getByText(/Auftragsinhalt passt nicht/).waitFor();
        await click(recovery,'Schließen');await click(recovery,'Werkzeuge');
        await recovery.locator('#workDialog').getByRole('button',{name:'Offene Unterschriften',exact:true}).click();
      }
      await recovery.getByLabel('Aufträge importieren').setInputFiles({name:'auftraege.json',mimeType:'application/json',buffer:secured});
      await recovery.getByLabel('Exportpasswort',{exact:true}).fill('Test-Ablage-Passwort-2026');
      await click(recovery,'Aufträge importieren');await recovery.getByText(/Ausstehend · Erstellt/).waitFor();
      const calls=[];recovery.on('request',req=>{if(req.url().endsWith('kleverkey.php'))calls.push(req.url());});
      await click(recovery,'Status prüfen und Unterschrift übernehmen');
      await recovery.getByText(/Unterschrieben · Erstellt/).waitFor();
      if(withProject){
        await click(recovery,'Zum Vorgangsabschluss');await recovery.getByText('Bitte das zum Auftrag gehörige Projekt öffnen.',{exact:true}).last().waitFor();
        await recovery.locator('#workDialog').getByRole('button',{name:'Schließen',exact:true}).click();
        await openSafariProject(recovery,projectCopy);
        await click(recovery,'Werkzeuge');await recovery.locator('#workDialog').getByRole('button',{name:'Offene Unterschriften',exact:true}).click();
      }
      await click(recovery,'Zum Vorgangsabschluss');
      await recovery.getByText(/mit übernommenen Unterschriften/).waitFor();
      assert.equal(await recovery.locator('#form canvas[data-ink="1"]').count(),1);
      assert.deepEqual(calls,[]);
      if(!withProject){
        const [pdf]=await Promise.all([recovery.waitForEvent('download'),click(recovery,'Buchen und speichern')]);
        assert.equal(pdf.suggestedFilename().endsWith('.pdf'),true);
      }
    }finally{await signer.close();await other.close();await operator.close();}
  }
});

test('Historische Unterschrift aus unverschlüsseltem Projekt bleibt eigenständig und erzeugt erst auf Wunsch ein PDF',{timeout:45000},async()=>{
  const operator=await browser.newContext({acceptDownloads:true,viewport:{width:390,height:844},hasTouch:true,isMobile:true});
  const signer=await browser.newContext();
  const old=structuredClone(project);
  old.records=[{id:'HIST-PORTABEL',date:'2025-03-19',mode:'issue',personId:'p',
    people:{person:{name:'Marcus Hoffmann',firstName:'Marcus',lastName:'Hoffmann'},official:{name:'Aussteller Test'}},
    movements:[{type:'key',typeName:'Schlüssel',movement:'issue',serial:'HIST-100',qr:'serial'}]}];
  try{
    let page=await app(operator);await openSafariProject(page,old);
    await inventory(page);await click(page,'Personen & Bestände');await click(page,'Bestand bearbeiten');await click(page,'PDF erneut erstellen');
    const history=page.locator('#workDialog');
    await click(history,'Angaben prüfen und unterschreiben');
    const cards=history.locator('.historical-signatures > section');
    await click(cards.first(),'Auf diesem Gerät unterschreiben');await pad(page);
    await cards.first().getByText(/Unterzeichnet am/).waitFor();
    await click(cards.last(),'Unterschriftslink erstellen');await click(page,'Link erstellen und Auftrag speichern');
    const field=page.getByRole('textbox',{name:'Unterschriftslink',exact:true});await field.waitFor();
    const url=await field.inputValue();
    await page.close();
    const phone=await signer.newPage();await phone.goto(url);
    await phone.getByText('Marcus Hoffmann',{exact:true}).first().waitFor();
    await click(phone,'Unterschreiben');await pad(phone);await click(phone,'Unterschrift senden');
    await phone.getByText(/Unterschrift übermittelt/).waitFor();
    page=await app(operator);
    const downloads=[],calls=[];page.on('download',file=>downloads.push(file));page.on('request',req=>{if(req.url().endsWith('kleverkey.php'))calls.push(req.url());});
    await click(page,'Werkzeuge');await page.locator('#workDialog').getByRole('button',{name:'Offene Unterschriften',exact:true}).click();
    await click(page,'Status prüfen und Unterschrift übernehmen');
    await page.getByText(/Unterschrieben · Erstellt/).waitFor();
    assert.deepEqual(downloads,[]);
    await click(page,'Nachtrag zur PDF-Ablage öffnen');
    await page.locator('.historical-signatures canvas[data-ink="1"]').nth(1).waitFor();
    assert.equal(await page.locator('.historical-signatures canvas[data-ink="1"]').count(),2);
    const [pdf]=await Promise.all([page.waitForEvent('download'),click(page,'PDF speichern')]);
    assert.equal(pdf.suggestedFilename(),'Hoffmann_Marcus_Ausgabe_2025-03-19.pdf');
    assert.deepEqual(calls,[]);
  }finally{await signer.close();await operator.close();}
});

test('API-Benutzerverwaltung löscht den ausgewählten verwalteten Benutzer ohne Medium mit seiner ID',{timeout:35000},async()=>{
  const context=await browser.newContext({serviceWorkers:'block'});
  const api={...(await encryptProject({provider:'kleverkey',organization:'101',apiKey:'synthetisch'},password)),format:'km-api-encrypted'};
  const users=[{id:31,type:2,firstName:'Löschbarer',lastName:'Test'},{id:41,type:2,firstName:'Zugeordneter',lastName:'Test'}];
  const cards=[{id:9,deviceHexId:'0102',name:'Testkarte',user:users[1]}];
  const deletes=[];
  try{
    await context.route('**/kleverkey.php',async route=>{
      const input=route.request().postDataJSON();let data=null;
      if(input.action==='activate')data={token:'a'.repeat(64)};
      else if(input.action==='deleteUser'){deletes.push(input.userId);users.splice(users.findIndex(user=>user.id===input.userId),1);}
      else if(input.resource==='organization')data={id:101};
      else if(input.resource){const items=({'users':users,'devices/smart-cards':cards})[input.resource]??[];data={items,totalItems:items.length};}
      await route.fulfill({json:{data}});
    });
    const page=await app(context);
    await page.evaluate(()=>{window.showOpenFilePicker=undefined;});
    await click(page,'Arbeitsbereich öffnen');
    await page.locator('#workDialog input[type=file]').last().setInputFiles({name:'api.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(api))});
    await page.locator('#workDialog input[type=password]').first().fill(password);
    await page.getByLabel('KleverKey im Produktivmodus öffnen').check();
    await click(page,'Arbeitsbereich öffnen und synchronisieren');
    await page.locator('#workDialog').waitFor({state:'hidden',timeout:12000}).catch(async error=>{throw Error(await page.locator('#workDialog').innerText(),{cause:error});});
    await click(page,'Einstellungen');await click(page,'Schnittstellen');await click(page,'KleverKey – Schnittstellen verwalten');
    await click(page,'Benutzer');
    await page.getByText(/Zugeordneter Test/).waitFor();
    assert.equal(await page.getByRole('button',{name:'Benutzer löschen',exact:true}).count(),1);
    await click(page,'Benutzer löschen');
    await page.getByText(/Löschbarer Test/).waitFor({state:'hidden'});
    assert.deepEqual(deletes,[31]);
    assert.equal(users.length,1);assert.equal(cards[0].user.id,41);
  }finally{await context.close();}
});
