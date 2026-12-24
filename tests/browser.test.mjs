import test,{before,after} from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {createServer} from 'node:net';
import {createServer as httpServer,request as httpRequest} from 'node:http';
import {createServer as httpsServer,request as httpsRequest} from 'node:https';
import {createHash,randomBytes} from 'node:crypto';
import {spawn,execFileSync} from 'node:child_process';
import {copyFile,cp,mkdir,mkdtemp,writeFile,readFile,rm,readdir,stat,utimes} from 'node:fs/promises';
import {dirname,join,resolve} from 'node:path';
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
const operatorPassword='Synthetisches-Betreiberpasswort-2026';
let origin,browserOrigin,php,browser,temp,encrypted,root,operatorCookie,proxy,fallback,startPhp,privateHome;
const loopbackFixture=process.env.KM_WEBKIT_LOOPBACK==='1';
const source=resolve(process.env.KM_INSTALLATION??'.');
const protocol={'Content-Type':'application/json','X-KeyManager-Protocol':'5.0.5'};
function localRequest(path,options={}) {
  return new Promise((resolve,reject)=>{
    const req=httpsRequest(origin+path,{...options,rejectUnauthorized:false},res=>{
      const buffers=[];res.on('data',chunk=>buffers.push(chunk));
      res.on('end',()=>resolve(new Response(Buffer.concat(buffers),{status:res.statusCode,headers:res.headersDistinct})));
      res.on('error',reject);
    });
    req.on('error',reject);req.end(options.body);
  });
}
const endpoint=(name,data,headers={})=>localRequest('/'+name,{method:'POST',
  headers:{...protocol,Origin:origin,...headers},body:JSON.stringify(data)});

before(async()=>{
  await mkdir('.verification',{recursive:true});
  temp=await mkdtemp(resolve('.verification/km-install-test-'));
  root=join(temp,'web');
  await mkdir(root);
  for(const name of (await readFile('tests/package-files.txt','utf8')).trim().split('\n')){
    const target=join(root,name);
    await mkdir(dirname(target),{recursive:true});
    await copyFile(join(source,name),target);
  }
  for(const name of ['update-manifest.json','update-manifest.sig']){
    if(await stat(join(source,name)).catch(()=>null))await copyFile(join(source,name),join(root,name));
  }
  const code=randomBytes(32).toString('hex');
  await writeFile(join(root,'setup-authorization.php'),'<?php /* KM-SETUP:'+createHash('sha256').update(code).digest('hex')+' */\n');
  await mkdir(join(temp,'runtime'));

  const server=createServer();await new Promise(r=>server.listen(0,'127.0.0.1',r));
  const backendPort=server.address().port;
  await new Promise(r=>server.close(r));
  const cert=join(temp,'certificate.pem'), tlsKey=join(temp,'tls-key.pem');
  execFileSync('openssl',['req','-x509','-newkey','rsa:2048','-nodes','-days','1','-subj','/CN=localhost','-keyout',tlsKey,'-out',cert],{stdio:'ignore'});
  const forward=(req,res)=>{
    const headers={...req.headers};
    if(!req.socket.encrypted && headers.cookie)headers.cookie=headers.cookie.replace(/KMFixtureOperator=/g,'__Secure-KMOperator=');

    const forwarded=httpRequest({hostname:'127.0.0.1',port:backendPort,path:req.url,method:req.method,headers},reply=>{
      res.writeHead(reply.statusCode,reply.headers);reply.pipe(res);
    });
    forwarded.on('error',()=>{res.writeHead(502);res.end();});req.pipe(forwarded);
  };
  proxy=httpsServer({cert:await readFile(cert),key:await readFile(tlsKey)},forward);
  await new Promise(resolve=>proxy.listen(0,'127.0.0.1',resolve));
  origin='https://127.0.0.1:'+proxy.address().port;
  browserOrigin=origin;
  if(loopbackFixture){
    fallback=httpServer(forward);
    await new Promise(resolve=>fallback.listen(0,'127.0.0.1',resolve));
    browserOrigin='http://127.0.0.1:'+fallback.address().port;
  }
  const router=join(temp,'router.php');
  await writeFile(router,`<?php
    // Synthetic HTTPS flags for loopback only; no provider transport is available.
    if (!isset($_SERVER['HTTP_X_KM_TEST_NO_HTTPS'])) $_SERVER['HTTPS']='on';
    if (isset($_SERVER['HTTP_ORIGIN']) && $_SERVER['HTTP_ORIGIN']==='http://'.$_SERVER['HTTP_HOST'])
        $_SERVER['HTTP_ORIGIN']='https://'.$_SERVER['HTTP_HOST'];
    $path=parse_url($_SERVER['REQUEST_URI'],PHP_URL_PATH);
    $active=is_file(__DIR__.'/prior')? ${JSON.stringify(process.env.KM_PRIOR_INSTALLATION??root)}:${JSON.stringify(root)};
    if (str_starts_with($path,'/alternate/')) putenv('KM_PRIVATE_DIR='.__DIR__.'/private-alternate');
    if (preg_match('~^/(hosting-auto|hosting-manual|hosting-blocked|hosting-nested)(/.*)$~D',$path,$hosting)) {
      $account=__DIR__.'/'.$hosting[1];
      $active=$account.'/public_html'.($hosting[1]==='hosting-nested'?'/site':'');
      $_SERVER['DOCUMENT_ROOT']=$active;
      putenv('KM_PRIVATE_DIR');
      $paths=match($hosting[1]) {
        'hosting-auto','hosting-nested'=>$account,
        'hosting-manual'=>$active.PATH_SEPARATOR.$account.'/private',
        default=>$active,
      };
      if (ini_set('open_basedir',$paths)===false) {http_response_code(500);return;}
      $path=$hosting[2];
    }
    $file=realpath($active.($path==='/'||substr($path,-1)==='/'?$path.'index.html':$path));
    if(!$file||strpos($file,$active.'/')!==0){http_response_code(404);return;}
    $extension=pathinfo($file,PATHINFO_EXTENSION);
    if($extension==='php'){
      if(basename($file)==='kleverkey.php'){
        if(!isset($_SERVER['HTTP_X_KM_TEST_DENIAL'])){http_response_code(500);return;}
        if(function_exists('curl_init')){http_response_code(503);return;}
        require ${JSON.stringify(resolve('tests/provider-transport.php'))};
      }
      require $file;return;
    }
    $types=['html'=>'text/html','js'=>'text/javascript','mjs'=>'text/javascript','webmanifest'=>'application/manifest+json','css'=>'text/css','png'=>'image/png','jpg'=>'image/jpeg'];
    if (@is_file(__DIR__.'/wrong-asset') && $path==='/js/app.mjs') {
      header('Content-Type: text/javascript');echo 'export {};';return;
    }
    header('Content-Type: '.($types[$extension]??'application/octet-stream'));header('Cache-Control: no-store');readfile($file);
  `);
  privateHome=join(temp,'private');
  startPhp=()=>spawn(process.env.KM_PHP,['-n','-S','127.0.0.1:'+backendPort,'-t',root,router],{env:{...process.env,TMPDIR:join(temp,'runtime'),KM_PRIVATE_DIR:privateHome,KM_PROVIDER_FIXTURE:join(temp,'provider.json')},stdio:'ignore'});
  php=startPhp();
  for(let i=0;i<80;i++){
    try {if((await localRequest('/')).ok)break;}catch {}
    if(i===79)throw Error('PHP-Testserver nicht erreichbar.');
    await new Promise(r=>setTimeout(r,50));
  }
  const denied=await endpoint('server-settings.php',{action:'setup',user:'synthetic',password:operatorPassword,code:'0'.repeat(64)});
  assert.equal(denied.status,403);
  const proof=await localRequest('/setup-authorization.php');
  assert.equal(await proof.text(),'');
  const setup=await endpoint('server-settings.php',{action:'setup',user:'synthetic',password:operatorPassword,code});
  assert.equal(setup.status,200,await setup.text());
  operatorCookie=setup.headers.getSetCookie().find(value=>value.startsWith('__Secure-KMOperator=')).split(';')[0];
  const api=await endpoint('server-settings.php',{action:'api',organization:'101',apiKey:'fixture-access-key',confirmPassword:operatorPassword},{Cookie:operatorCookie});
  assert.equal(api.status,200);
  const engine=process.env.KM_ENGINE??'chromium';
  browser=await require(process.env.KM_PLAYWRIGHT??'playwright')[engine].launch(engine==='chromium'?{executablePath:process.env.KM_CHROMIUM,headless:true,args:['--disable-dev-shm-usage','--ignore-certificate-errors']}:{headless:true});
  const context=browser.newContext.bind(browser);
  browser.newContext=options=>context({ignoreHTTPSErrors:true,...options});
  encrypted=await encryptProject(project,password);
});
after(async()=>{await browser?.close();php?.kill();proxy?.close();fallback?.close();if(temp)await rm(temp,{recursive:true,force:true});});

async function app(context,path='/'){
  const page=await context.newPage();
  page.setDefaultTimeout(7500);
  page.on('dialog',dialog=>dialog.accept());
  page.on('pageerror',error=>console.error('Browser:',error.message));
  const cookieName=loopbackFixture?'KMFixtureOperator':'__Secure-KMOperator';
  if(!await context.cookies(browserOrigin).then(cookies=>cookies.some(cookie=>cookie.name===cookieName))){
    await context.addCookies([{name:cookieName,value:operatorCookie.split('=')[1],url:browserOrigin,secure:!loopbackFixture,httpOnly:true,sameSite:'Strict'}]);
  }
  await page.addInitScript(({key,fixture})=>{
    if(location.pathname==='/')localStorage.setItem(key,localStorage.getItem(key)??JSON.stringify(fixture));
    window.showOpenFilePicker=async()=>[await (await navigator.storage.getDirectory()).getFileHandle('projekt.json')];
    window.showDirectoryPicker=()=>navigator.storage.getDirectory();
  },{key:configKey('/'),fixture});
  await page.goto(browserOrigin+path);
  return page;
}
const click=(page,name)=>page.getByRole('button',{name,exact:true}).click();
async function openProject(page,seed=false,projectPassword=password){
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
  await click(page,'Arbeitsbereich öffnen und synchronisieren');
  await page.waitForFunction(()=>!document.querySelector('#workDialog').open||[...document.querySelectorAll('#workDialog input[type=password]')].some(n=>n.getClientRects().length));
  if(await page.getByLabel('Projektpasswort',{exact:true}).isVisible()){
    await page.getByLabel('Projektpasswort',{exact:true}).fill(projectPassword);
    await click(page,'Arbeitsbereich öffnen und synchronisieren');
  }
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
    await page.getByText('Version 5.1.1',{exact:true}).waitFor();
    await configureFolder(page);await openProject(page,true);await draft(page);
    await page.getByLabel(/^Vorgangsdatum/).fill('13.02.2025');await sign(page);
    await click(page,'Buchen und speichern');
    await page.getByText(/Vorgang abgeschlossen. PDF gespeichert/).waitFor();
    await page.locator('.km-booking-success').waitFor();
    assert.doesNotMatch(await page.locator('.km-booking-progress').innerText(),/KleverKey/);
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
    const directories=(await readdir(join(temp,'runtime'))).filter(name=>name.startsWith('malteser-signatur-'));
    assert.equal(directories.length,1);
    const storage=join(temp,'runtime',directories[0],pending.signatureJobs[0].id+'.json');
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
    await page.locator('#status').filter({hasText:/Vorgang abgeschlossen/}).waitFor();
    assert.equal((await savedProject(page)).records.length,1);
    assert.ok(calls.includes('signature-create'));
  } finally {await signer.close();await operator.close();}
});

test('PHP-Relay begrenzt Fristen, widerruft und räumt abgelaufene Aufträge auf',async()=>{
  const {createHash,randomBytes}=await import('node:crypto');
  const hex=length=>randomBytes(length).toString('hex');
  const auth=hex(32),recipient=hex(32),cipher={iv:randomBytes(12).toString('base64'),ct:randomBytes(24).toString('base64')};
  const action=(operation,id,key,data)=>endpoint('schluessel-signatur.php',{action:'signature-'+operation,id,auth:key,data},
    ['open','submit'].includes(operation)?{}:{Cookie:operatorCookie});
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
  const directory=(await readdir(join(temp,'runtime'))).find(name=>name.startsWith('malteser-signatur-'));
  const file=join(temp,'runtime',directory,expired+'.json');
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

for(const partial of [false,true]) test(partial?'Teilbuchung zeigt offenen Kontrollschritt und bucht nicht doppelt':'Browser verbindet KleverKey separat und bucht automatisch mit simuliertem Anbieter',{timeout:40000},async()=>{
  const context=await browser.newContext({serviceWorkers:'block'});
  const user={id:1,type:2,firstName:'Test',lastName:'Person'};
  const card={id:2,deviceHexId:'0011223344556677',name:'Testgerät',user:null,isSynced:true};
  const calls=[];let assignedReads=0;
  try{
    await context.route('**/kleverkey.php',async route=>{
      const data=route.request().postDataJSON();calls.push(data.action??data.resource);
      if(partial&&card.user&&data.resource==='devices/smart-cards'&&++assignedReads===2){
        await route.fulfill({status:502,json:{error:'Kontrollabruf unterbrochen'}});return;
      }
      let result={};
      if(data.action==='connection')result={organization:'101',role:'admin'};
      else if(data.action==='activate')result={token:'a'.repeat(64)};
      else if(data.action==='prepareApproval')result={challenge:'c'.repeat(64),transaction:data.transaction,digest:data.pdfDigest,roles:['person']};
      else if(data.action==='approve')assert.equal(data.password,operatorPassword);
      else if(data.action==='assign'){card.user=user;}
      else if(data.resource==='organization')result={id:101};
      else if(data.resource){const list=({'users':[user],'devices/smart-cards':[card]})[data.resource]??[];result={items:list,totalItems:list.length};}
      await route.fulfill({json:{data:result}});
    });
    const page=await app(context);await configureFolder(page);await transponder(page);
    await openProject(page,true);await sign(page);
    await click(page,'KleverKey neu verbinden');
    await page.getByLabel('KleverKey-Produktivmodus',{exact:true}).check();
    await page.getByText(/PRODUKTIVMODUS · echte KleverKey-Buchung/).first().waitFor();
    await click(page,'Buchen und speichern');
    await page.getByLabel('Betreiberpasswort',{exact:true}).fill(operatorPassword);
    assert.equal(await page.locator('#actions button').first().isDisabled(),true);
    await page.locator('.km-booking-progress progress').waitFor();
    await click(page,'Geprüft und freigeben');
    await page.getByText(/Ergebnis in der Bestandsdatei gespeichert/).waitFor({timeout:15000});
    const result=await savedProject(page);
    assert.equal(result.records.length,1);assert.equal(result.records[0].kleverkey.status,partial?'partial':'success');
    if(partial){
      await page.locator('.km-booking-progress').getByText(/Offen · KleverKey-Ergebnis kontrollieren/).waitFor();
      assert.equal(await page.locator('.km-booking-success').count(),0);
    }else{
      await page.locator('.km-booking-success').waitFor();
      if(process.env.KM_SCREENSHOTS){
        await mkdir(process.env.KM_SCREENSHOTS,{recursive:true});
        await page.locator('#actions').scrollIntoViewIfNeeded();
        await page.screenshot({animations:'disabled',path:join(process.env.KM_SCREENSHOTS,'buchungsstand.png')});
      }
    }
    assert.equal(calls.filter(action=>action==='assign').length,1);
    assert.ok(!calls.some(action=>action==='groups'||action==='detach'));
  } finally {await context.close();}
});

test('Browser übernimmt bereits zugeordneten Transponder und speichert Bestand sowie PDF',{timeout:40000},async()=>{
  const context=await browser.newContext({serviceWorkers:'block'});
  const user={id:1,type:2,firstName:'Test',lastName:'Person'};
  const card={id:2,deviceHexId:'0011223344556677',name:'Testgerät',user,isSynced:true};
  const calls=[];
  try{
    await context.route('**/kleverkey.php',async route=>{
      const data=route.request().postDataJSON();calls.push(data.action??data.resource);
      let result={};
      if(data.action==='connection')result={organization:'101',role:'admin'};
      else if(data.action==='activate')result={token:'a'.repeat(64)};
      else if(data.action==='prepareApproval')result={challenge:'c'.repeat(64),transaction:data.transaction,digest:data.pdfDigest,roles:['person']};
      else if(data.action==='approve')assert.equal(data.password,operatorPassword);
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
    await click(page,'KleverKey neu verbinden');
    await page.getByLabel('KleverKey-Produktivmodus',{exact:true}).check();
    await page.getByText(/PRODUKTIVMODUS · echte KleverKey-Buchung/).first().waitFor();
    await click(page,'Buchen und speichern');
    await page.getByLabel('Betreiberpasswort',{exact:true}).fill(operatorPassword);
    await click(page,'Geprüft und freigeben');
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
    const cacheNames=await page.evaluate(async priorVersion=>{
      const main=location.origin+'/', terminal=main+'terminal/';
      const unrelated='malteser-keymanager-beta5:'+main+'parallel/:5.0.0';
      await caches.open(unrelated);
      return {
        previous:[...await caches.keys()].filter(name=>
          name==='malteser-keymanager:'+main+':'+priorVersion||
          name==='malteser-mobil-terminal:'+terminal+':'+priorVersion),
        current:['malteser-keymanager:'+main+':5.1.1','malteser-mobil-terminal:'+terminal+':5.1.1'],
        unrelated
      };
    },process.env.KM_PRIOR_CACHE??'5.1.0');
    assert.equal(cacheNames.previous.length,2);
    const key=configKey('/');
    const snapshot=await page.evaluate(key=>localStorage.getItem(key),key);
    await rm(marker);
    await page.evaluate(async()=>{await (await navigator.serviceWorker.getRegistration()).update();});
    await Promise.all([page.waitForEvent('framenavigated',{predicate:frame=>frame===page.mainFrame()}),
      click(page,'Anwendung aktualisieren')]);
    await page.getByText('Version 5.1.1',{exact:true}).waitFor();
    await terminal.evaluate(async()=>{await (await navigator.serviceWorker.getRegistration()).update();});
    await Promise.all([terminal.waitForEvent('framenavigated',{predicate:frame=>frame===terminal.mainFrame()}),
      click(terminal,'Terminal aktualisieren')]);
    await terminal.getByText('Version 5.1.1',{exact:true}).waitFor();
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
    await page.getByText('Version 5.1.1',{exact:true}).waitFor();
    await terminal.getByText('Version 5.1.1',{exact:true}).waitFor();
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
    await recipient.goto(browserOrigin+'/terminal/'+new URL(link).hash);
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
    const writes=[];page.on('request',req=>{if(req.url().endsWith('kleverkey.php'))writes.push(req.url());});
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
      await click(page,'Arbeitsbereich öffnen und synchronisieren');
      await page.getByLabel('Projektpasswort',{exact:true}).fill(password);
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
  await click(page,'Arbeitsbereich öffnen und synchronisieren');
  await page.waitForFunction(()=>!document.querySelector('#workDialog').open||[...document.querySelectorAll('#workDialog input[type=password]')].some(n=>n.getClientRects().length));
  if(await page.getByLabel('Projektpasswort',{exact:true}).isVisible()){
    await page.getByLabel('Projektpasswort',{exact:true}).fill(password);
    await click(page,'Arbeitsbereich öffnen und synchronisieren');
  }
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
      const relayHome=(await readdir(join(temp,'runtime'))).find(name=>name.startsWith('malteser-signatur-'));
      const relayFile=join(temp,'runtime',relayHome,portable.signatureJobs[0].id+'.json');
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
    const writes=[];page.on('request',req=>{if(req.url().endsWith('kleverkey.php'))writes.push(req.url());});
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
  const users=[{id:31,type:2,firstName:'Löschbarer',lastName:'Test'},{id:41,type:2,firstName:'Zugeordneter',lastName:'Test'}];
  const cards=[{id:9,deviceHexId:'0102',name:'Testkarte',user:users[1]}];
  const deletes=[];
  try{
    await context.route('**/kleverkey.php',async route=>{
      const input=route.request().postDataJSON();let data=null;
      if(input.action==='connection')data={organization:'101',role:'admin'};
      else if(input.action==='activate')data={token:'a'.repeat(64)};
      else if(input.action==='deleteUser'){deletes.push(input.userId);users.splice(users.findIndex(user=>user.id===input.userId),1);}
      else if(input.resource==='organization')data={id:101};
      else if(input.resource){const items=({'users':users,'devices/smart-cards':cards})[input.resource]??[];data={items,totalItems:items.length};}
      await route.fulfill({json:{data}});
    });
    const page=await app(context);
    await click(page,'KleverKey verbinden');
    await page.getByLabel('KleverKey-Produktivmodus',{exact:true}).check();
    await page.getByText(/PRODUKTIVMODUS · echte KleverKey-Buchung/).first().waitFor();
    await click(page,'Einstellungen');await click(page,'Schnittstellen');await click(page,'KleverKey – Schnittstellen verwalten');
    await click(page,'Benutzer');
    await page.getByText(/Zugeordneter Test/).waitFor();
    assert.equal(await page.getByRole('button',{name:'Benutzer löschen',exact:true}).count(),1);
    await click(page,'Benutzer löschen');
    await click(page,'Per Dialog bestätigen');
    await page.locator('#workDialog').getByText(/Löschbarer Test · ID 31/).waitFor({state:'hidden'});
    assert.deepEqual(deletes,[31]);
    assert.equal(users.length,1);assert.equal(cards[0].user.id,41);
  }finally{await context.close();}
});

test('PHP-Endpunkte lehnen fehlende Betreiberberechtigung und unsicheren Transport ab',async()=>{
  const request=endpoint;
  assert.equal((await request('schluessel-signatur.php',{action:'signature-create',id:'1'.repeat(32),auth:'2'.repeat(64)})).status,401);
  assert.equal((await request('schluessel-signatur.php',{action:'create',id:'1'.repeat(32),auth:'2'.repeat(64)},
    {'X-KM-Test-No-Https':'1'})).status,403);
  assert.equal((await request('schluessel-signatur.php',{action:'operator-login'},
    {'Origin':'https://example.invalid'})).status,403);
  assert.equal((await request('kleverkey.php',{action:'approve'},
    {'X-KM-Test-Denial':'1'})).status,401);
});

test('Safari-Transport prüft HTTPS, Origin, Fetch-Metadaten und kompatible Kennungen ohne Referer',async()=>{
  const status=async headers=> (await endpoint('server-settings.php',{action:'status'},headers)).status;
  assert.equal(await status({'Sec-Fetch-Site':'same-origin'}),200);
  assert.equal(await status({'X-KeyManager-Protocol':'5.0.4'}),200);
  for(const headers of [
    {Origin:'null',Referer:origin+'/'},
    {Origin:'',Referer:origin+'/'},
    {Origin:'https://example.invalid'},
    {'Sec-Fetch-Site':'cross-site'},
    {'X-KM-Test-No-Https':'1'},
    {'X-KeyManager-Protocol':'unknown'},
    {'X-KeyManager-Protocol':''}
  ]) assert.equal(await status(headers),403);
});

test('Safari-Transport erkennt einen alten PHP-Stand über Status und wiederholt keinen Login',async()=>{
  const context=await browser.newContext({serviceWorkers:'block',viewport:{width:390,height:844},isMobile:false,hasTouch:true});
  const calls=[];
  try{
    await context.route('**/server-settings.php',async route=>{
      const request=route.request(),action=request.postDataJSON().action;
      const identifier=request.headers()['x-keymanager-protocol'];
      calls.push([action,identifier]);
      if(identifier==='5.0.5') {
        await route.fulfill({status:403,json:{error:'Eine sichere Anfrage aus diesem Installationsordner ist erforderlich.'}});
      } else await route.continue();
    });
    const page=await app(context);
    await page.getByRole('button',{name:'synthetic',exact:true}).waitFor();
    assert.deepEqual(calls,[['status','5.0.5'],['status','5.0.4']]);
    assert.equal(await page.evaluate(async()=>{
      const {serverAccount}=await import('/js/server-account.mjs');
      try { await serverAccount('login',{user:'synthetic',password:'incorrect-test-password'}); } catch(error) { return error.status; }
    }),401);
    assert.deepEqual(calls.at(-1),['login','5.0.4']);
    assert.equal(calls.filter(([action])=>action==='login').length,1);
  }finally{await context.close();}
});

test('Serverkonten verweigern fremde Rollen und schützen den letzten Administrator',async()=>{
  const admin={Cookie:operatorCookie};
  const add=await endpoint('server-settings.php',{action:'account',user:'reader-test',role:'reader',enabled:true,
    confirmPassword:operatorPassword,password:operatorPassword},admin);
  assert.equal(add.status,200,await add.text());
  const login=await endpoint('server-settings.php',{action:'login',user:'reader-test',password:operatorPassword});
  assert.equal(login.status,200);
  const reader={Cookie:login.headers.getSetCookie()[0].split(';')[0],'X-KM-Test-Denial':'1'};
  const read=await endpoint('kleverkey.php',{resource:'organization'},reader);
  assert.deepEqual(await read.json(),{data:{id:101}});
  assert.equal((await endpoint('kleverkey.php',{action:'activate',idleMinutes:15},reader)).status,403);
  assert.equal((await endpoint('server-settings.php',{action:'admin'},reader)).status,403);
  assert.equal((await endpoint('server-settings.php',{action:'save',revision:0,shared:{}},reader)).status,403);
  assert.equal((await endpoint('schluessel-signatur.php',{action:'signature-create',id:'1'.repeat(32),auth:'2'.repeat(64)},reader)).status,403);
  assert.equal((await endpoint('server-settings.php',{action:'account',user:'synthetic',delete:true,confirmPassword:operatorPassword},admin)).status,409);
  assert.equal((await endpoint('server-settings.php',{action:'account',user:'reader-test',role:'reader',enabled:false,confirmPassword:operatorPassword},admin)).status,200);
  assert.equal((await endpoint('server-settings.php',{action:'settings'},reader)).status,401);
  assert.equal((await endpoint('server-settings.php',{action:'setup',user:'replacement',password:operatorPassword,code:'0'.repeat(64)})).status,409);
});

test('PHP-Buchungsfreigabe bindet Digest, Ziel, Medium und Gruppe und wiederholt keinen bestätigten Schreibzugriff',async()=>{
  let cookie=operatorCookie;
  const api=async data=>{
    const response=await endpoint('kleverkey.php',data,{Cookie:cookie,'X-KM-Test-Denial':'1'});
    const extra=response.headers.getSetCookie().find(value=>value.startsWith('KM_KLEVERKEY_OPERATOR='));
    if(extra)cookie=operatorCookie+'; '+extra.split(';')[0];
    return {status:response.status,body:await response.json()};
  };
  const enabled=await api({action:'activate',idleMinutes:15});
  assert.equal(enabled.status,200,JSON.stringify(enabled.body));
  const transaction='KM-20261223-1234567890ABCDEF';
  const base={transaction,mode:'production',token:enabled.body.data.token,pdfDigest:'a'.repeat(64)};
  const intent={version:1,organization:'101',transaction,mode:'production',person:{id:1,type:2,firstName:'Test',lastName:'Person'},
    old:null,next:{id:2,serial:'0011223344556677',assigned:false,name:'Fixture'},automaticGroups:true,prior:[],desired:[5]};
  const proof={recordDigest:'b'.repeat(64),signatures:[{role:'person',digest:'c'.repeat(64)}]};
  const assign={action:'assign',deviceId:2,userId:1,managed:true,name:'Fixture'};
  assert.equal((await api({...base,...assign})).status,403);
  assert.equal((await api({...base,action:'approve',intent,proof})).status,403);
  const credentials={intent,proof,password:operatorPassword};
  assert.equal((await api({...base,action:'prepareApproval',intent,proof:{...proof,signatures:[{role:'official',digest:'f'.repeat(64)}]}})).status,400);
  const externalId=randomBytes(16).toString('hex'),owner=randomBytes(32).toString('hex'),recipient=randomBytes(32).toString('hex');
  const enc={iv:randomBytes(12).toString('base64'),ct:randomBytes(24).toString('base64')};
  const linkCall=(action,auth,data,headers)=>endpoint('schluessel-signatur.php',{action,id:externalId,auth,data},headers);
  const commitment='e'.repeat(64);
  assert.equal((await linkCall('signature-create',owner,{hours:24,expires:Math.floor(Date.now()/1000)+86400,
    recipient:createHash('sha256').update(recipient).digest('hex'),commitment,reference:transaction,role:'person',request:enc},{Cookie:operatorCookie})).status,201);
  assert.equal((await linkCall('signature-submit',recipient,{...enc,commitment:'0'.repeat(64)})).status,403);
  assert.equal((await linkCall('signature-submit',recipient,{...enc,commitment})).status,200);
  const {receipt}=await (await linkCall('signature-status',owner,null,{Cookie:operatorCookie})).json();
  assert.ok(receipt);
  const observed={...proof,signatures:[{...proof.signatures[0],receipt}]};
  const invalidReceipt={...proof,signatures:[{...proof.signatures[0],role:'official',receipt}]};
  assert.equal((await api({...base,action:'prepareApproval',intent,proof:observed})).status,200);
  assert.equal((await api({...base,action:'prepareApproval',intent,proof:invalidReceipt})).status,403);
  const prepare=async()=>{
    const ready=await api({...base,action:'prepareApproval',intent,proof});
    assert.equal(ready.status,200);
    return ready.body.data.challenge;
  };
  const replaced=await prepare();
  const current=await prepare();
  assert.notEqual(replaced,current);
  assert.equal((await api({...base,...credentials,action:'approve',challenge:replaced})).status,403);
  assert.equal((await api({...base,...credentials,action:'approve',challenge:current})).status,403);
  const altered=await prepare();
  assert.equal((await api({...base,...credentials,intent:{...intent,desired:[6]},action:'approve',challenge:altered})).status,403);
  const wrongPassword=await prepare();
  assert.equal((await api({...base,...credentials,password:'absichtlich falsch',action:'approve',challenge:wrongPassword})).status,403);
  const confirmed=await prepare();
  assert.equal((await api({...base,...credentials,action:'approve',challenge:confirmed})).status,200);
  assert.equal((await api({...base,pdfDigest:'d'.repeat(64),...assign})).status,403);
  assert.equal((await api({...base,...assign,userId:3})).status,403);
  assert.equal((await api({...base,...assign,deviceId:4})).status,403);
  assert.equal((await api({...base,action:'group',groupId:6,userId:1,member:true})).status,403);
  assert.equal((await api({...base,action:'group',groupId:5,userId:1,member:false})).status,403);
  assert.equal((await api({...base,action:'approve',intent:{...intent,desired:[6]},proof})).status,403);
  assert.equal((await api({...base,...assign})).status,200);
  assert.equal((await api({...base,action:'group',groupId:5,userId:1,member:true})).status,200);
  // Restore a complete private backup at another location without PHP session files.
  await new Promise(resolve=>{php.once('exit',resolve);php.kill();});
  const original=privateHome;
  privateHome=join(temp,'restored-private');
  await cp(original,privateHome,{recursive:true,filter:path=>!path.endsWith('/sessions')});
  for(const name of (await readFile('tests/package-files.txt','utf8')).trim().split('\n'))await copyFile(join(source,name),join(root,name));
  php=startPhp();
  for(let i=0;i<40;i++){
    if((await localRequest('/')).ok)break;
    await new Promise(resolve=>setTimeout(resolve,30));
  }
  const reconnected=await api({action:'activate',idleMinutes:15});
  assert.equal(reconnected.status,200);
  base.token=reconnected.body.data.token;
  assert.deepEqual((await api({...base,action:'prepareApproval',intent,proof})).body.data,{attested:true});
  assert.equal((await api({...base,action:'approve',intent,proof})).status,200);
  assert.equal((await api({...base,...assign})).status,200);
  assert.deepEqual(JSON.parse(await readFile(join(temp,'provider.json'),'utf8')).writes,[['assign',1,2],['group',5,1]]);
  assert.deepEqual((await api({...base,action:'recover',groupIds:[5]})).body.data,{assign:'done','group-5':'done'});
  assert.equal((await api({action:'deleteUser',token:base.token,userId:3})).status,403);
  assert.equal((await api({action:'approveDelete',token:base.token,userId:3})).status,200);
  assert.equal((await api({action:'deleteUser',token:base.token,userId:3})).status,200);
  assert.equal((await api({action:'deleteUser',token:base.token,userId:3})).status,403);
  const audit=await endpoint('server-settings.php',{action:'audit',month:new Date().toISOString().slice(0,7)},{Cookie:operatorCookie});
  const entries=(await audit.json()).entries;
  assert.ok(entries.some(row=>row.correlation===transaction&&row.action==='assign'&&row.outcome==='done'&&row.actor==='account:synthetic'));
  assert.ok(entries.some(row=>row.action==='deleteUser'&&row.outcome==='done'));
  assert.ok(!JSON.stringify(entries).includes(base.token));
  const privateDir=privateHome;
  const snapshot=(await readdir(privateDir)).find(name=>name.startsWith('audit-'));
  const snapshotFile=join(privateDir,snapshot);
  const bytes=await readFile(snapshotFile);
  try {
    await writeFile(snapshotFile,Buffer.concat([Buffer.from(bytes[0]===65?'B':'A'),bytes.subarray(1)]));
    assert.equal((await endpoint('server-settings.php',{action:'audit',month:new Date().toISOString().slice(0,7)},{Cookie:operatorCookie})).status,503);
  }finally{await writeFile(snapshotFile,bytes);}
  assert.equal((await localRequest('/../private/state.enc')).status,404);
});

test('Anmeldung öffnet gemerkten Bestand, synchronisiert lesend und erinnert sich nicht an den Produktivmodus',{timeout:45000,skip:loopbackFixture},async()=>{
  const context=await browser.newContext({serviceWorkers:'block'}),calls=[];
  try{
    await context.route('**/kleverkey.php',async route=>{
      const input=route.request().postDataJSON();calls.push(input.action??input.resource);
      const data=input.action==='connection'?{organization:'101',role:'admin'}:
        input.action==='activate'?{token:'a'.repeat(64)}:
        input.action==='lock'?null:input.resource==='organization'?{id:101}:{items:[],totalItems:0};
      await route.fulfill({json:{data}});
    });
    let page=await app(context);
    await openProject(page,project);
    await page.close();
    page=await app(context);
    await page.getByRole('button',{name:'synthetic',exact:true}).waitFor();
    await context.clearCookies();
    await page.reload();
    await click(page,'Anmelden');
    await page.getByLabel('Benutzername',{exact:true}).fill('synthetic');
    await page.getByLabel('Passwort',{exact:true}).fill(operatorPassword);
    await click(page.getByRole('dialog',{name:'Betreiberanmeldung'}),'Anmelden');
    await page.locator('.km-workspace-status').filter({hasText:/Bestand: Testbestand.*Entsperrt.*Testmodus/}).waitFor();
    assert.ok(calls.includes('access-groups'));
    assert.ok(!calls.includes('activate'));
    const mode=page.getByLabel('KleverKey-Produktivmodus',{exact:true});
    await mode.check();
    await page.locator('.km-workspace-status').filter({hasText:/PRODUKTIVMODUS/}).waitFor();
    await mode.uncheck();
    await page.locator('.km-workspace-status').filter({hasText:/Bestand: Testbestand.*Entsperrt.*Testmodus/}).waitFor();
    assert.ok(calls.includes('lock'));
    await click(page,'KleverKey sperren');
    await click(page,'KleverKey neu verbinden');
    await page.locator('.km-workspace-status').filter({hasText:/Bestand: Testbestand.*Entsperrt.*Testmodus/}).waitFor();
    assert.equal(calls.filter(action=>action==='activate').length,1);
    if(process.env.KM_SCREENSHOTS){
      await mkdir(process.env.KM_SCREENSHOTS,{recursive:true});
      await page.screenshot({path:join(process.env.KM_SCREENSHOTS,'arbeitsbereich.png')});
      await mode.check();
      await page.locator('.km-workspace-status').filter({hasText:/PRODUKTIVMODUS/}).waitFor();
      await page.setViewportSize({width:390,height:844});
      await page.screenshot({path:join(process.env.KM_SCREENSHOTS,'produktivmodus.png')});
    }
  }finally{await context.close();}
});

test('Über Bestandsverwaltung geöffnete Datei aktualisiert den Arbeitsbereich',async()=>{
  const context=await browser.newContext({serviceWorkers:'block'});
  try{
    const page=await app(context);
    await inventory(page);
    await page.locator('#workDialog input[type=file]').first().setInputFiles({
      name:'bestand.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(project))
    });
    await page.locator('#workDialog .inv-actions strong').filter({hasText:'Testbestand'}).waitFor().catch(async error=>{throw Error(await page.locator('#workDialog').innerText(),{cause:error});});
    await click(page,'Schließen');
    await page.locator('.km-workspace-status').filter({hasText:/Bestand: Testbestand/}).waitFor();
  }finally{await context.close();}
});

test('Mobiler Arbeitsbereich lädt bei fehlender Dateiverknüpfung verschlüsselten Bestand per Dateiauswahl',async()=>{
  const context=await browser.newContext({serviceWorkers:'block',viewport:{width:390,height:844},hasTouch:true,isMobile:true});
  try {
    await context.route('**/kleverkey.php',async route=>{
      const op=route.request().postDataJSON();
      await route.fulfill({json:{data:op.action==='connection'?{organization:'101',role:'reader'}:op.resource==='organization'?{id:101}:{items:[],totalItems:0}}});
    });
    const page=await app(context);
    await openSafariProject(page,encrypted);
    await page.locator('.km-workspace-status').filter({hasText:'Bestand: Testbestand'}).waitFor();
    await click(page,'KleverKey neu verbinden');
    await page.locator('.km-workspace-status').filter({hasText:/Entsperrt.*Testmodus/}).waitFor();
    assert.equal(await page.locator('#toolbar').evaluate(node=>node.scrollWidth<=node.clientWidth),true);
    await click(page,'KleverKey sperren');
    await page.locator('.km-workspace-status').filter({hasText:/Testbestand.*Gesperrt/}).waitFor();
  }finally{await context.close();}
});


test('Anmeldung ohne Dateiverknüpfung bleibt benutzbar und sperrt KleverKey bei Inaktivität',{skip:loopbackFixture},async()=>{
  const context=await browser.newContext({serviceWorkers:'block'});
  try{
    await context.route('**/kleverkey.php',async route=>{
      const op=route.request().postDataJSON();
      const data=op.action==='connection'?{organization:'101',role:'admin'}:
        op.resource==='organization'?{id:101}:{items:[],totalItems:0};
      await route.fulfill({json:{data}});
    });
    const page=await app(context);
    await page.getByRole('button',{name:'synthetic',exact:true}).waitFor();
    await context.clearCookies();
    await page.reload();
    await page.clock.install();
    await click(page,'Anmelden');
    const login=page.getByRole('dialog',{name:'Betreiberanmeldung'});
    await login.getByLabel('Benutzername',{exact:true}).fill('synthetic');
    await login.getByLabel('Passwort',{exact:true}).fill(operatorPassword);
    await click(login,'Anmelden');
    await page.getByText('Bestandsdatei über „Arbeitsbereich öffnen“ auswählen oder freigeben.',{exact:true}).waitFor();
    const status=page.locator('.km-workspace-status');
    await status.filter({hasText:/Nicht geöffnet.*Entsperrt.*Testmodus/}).waitFor();
    await page.clock.fastForward(16*60000);
    await status.filter({hasText:/Nicht geöffnet.*Gesperrt/}).waitFor();
  }finally{await context.close();}
});

test('Zentrale Einstellungen synchronisieren zwei Browser und lehnen veraltete Revisionen ab',async()=>{
  const admin={Cookie:operatorCookie};
  const shared={active:profile.id,profiles:[structuredClone(profile)],bindings:{[profile.id]:{bindings:{transponder:'kleverkey'}}}};
  shared.profiles[0].name='Zentrales Profil';
  shared.profiles[0].departments=['Standort Nord'];
  shared.profiles[0].pdf.filename='{name}_{datum}.pdf';
  const personal={...fixture.personal,name:'Eigene Präferenz'};
  const saved=await endpoint('server-settings.php',{action:'save',revision:0,personalRevision:1,shared,personal},admin);
  assert.equal(saved.status,200,await saved.clone().text());
  const stale=await endpoint('server-settings.php',{action:'save',revision:0,shared:{...shared,profiles:fixture.profiles}},admin);
  assert.equal(stale.status,409);
  const device=await browser.newContext();
  try{
    const page=await app(device);
    await page.getByText('Zentrales Profil',{exact:true}).first().waitFor();
    assert.equal(await page.evaluate(key=>JSON.parse(localStorage.getItem(key)).profiles[0].name,configKey('/')),profile.name);
    await device.setOffline(true);
    await page.getByText('Zentrales Profil',{exact:true}).first().waitFor();
  }finally{await device.close();}
  const second=await endpoint('server-settings.php',{action:'login',user:'synthetic',password:operatorPassword});
  const config=await second.json();
  assert.equal(config.personal.name,personal.name);
  assert.equal(config.shared.profiles[0].pdf.filename,shared.profiles[0].pdf.filename);
  assert.ok(!JSON.stringify(config).includes('fixture-access-key'));
  const encrypted=await endpoint('server-settings.php',{action:'backup',backupPassword:operatorPassword,confirmPassword:operatorPassword},admin);
  const backup=await encrypted.json();
  assert.equal(backup.format,'km-server-backup-v1');
  assert.ok(!JSON.stringify(backup).includes('fixture-access-key'));
  const bad={...backup,data:(backup.data[0]==='A'?'B':'A')+backup.data.slice(1)};
  assert.equal((await endpoint('server-settings.php',{action:'restore',backup:bad,backupPassword:operatorPassword,confirmPassword:operatorPassword},admin)).status,400);
  const raw=await readFile(join(privateHome,'state.enc'),'utf8');
  assert.ok(!raw.includes('Zentrales Profil')&&!raw.includes('fixture-access-key'));
  const restored=await endpoint('server-settings.php',{action:'restore',backup,backupPassword:operatorPassword,confirmPassword:operatorPassword},admin);
  assert.equal(restored.status,200,await restored.text());
  assert.equal((await endpoint('server-settings.php',{action:'settings'},admin)).status,401);
  const login=await endpoint('server-settings.php',{action:'login',user:'synthetic',password:operatorPassword});
  assert.equal(login.status,200);
  operatorCookie=login.headers.getSetCookie()[0].split(';')[0];
});

test('PHP-Relay trennt Protokollversion, Rollen und Wiederholungen eines Terminals',async()=>{
  const id=randomBytes(16).toString('hex'), desktop=randomBytes(32).toString('hex'),phone=randomBytes(32).toString('hex');
  const auth={Cookie:operatorCookie};
  const action=(operation,key,data,headers={})=>endpoint('schluessel-signatur.php',{action:operation,id,auth:key,data},headers);
  const policy={qr:true,nfc:true,sign:true};
  const offer={protocol:2,mobile:createHash('sha256').update(phone).digest('hex'),once:false,idleTimeout:900,policy};
  assert.equal((await action('create',desktop,{...offer,protocol:1},auth)).status,426);
  assert.equal((await action('create',desktop,offer,auth)).status,201);
  assert.equal((await action('ready',phone,{protocol:1})).status,426);
  assert.equal((await action('ready',phone,{protocol:2})).status,200);
  assert.equal((await action('status',phone,{protocol:2})).status,403);
  const envelope={iv:randomBytes(12).toString('base64'),ct:randomBytes(24).toString('base64'),seq:1,job:randomBytes(12).toString('hex')};
  assert.equal((await action('freesend',phone,{...envelope,iv:'broken'})).status,400);
  assert.equal((await action('freesend',phone,envelope)).status,200);
  assert.equal((await action('freeget',desktop,null,auth)).status,200);
  assert.equal((await action('freesend',phone,envelope)).status,409);
  assert.equal((await action('close',phone)).status,200);
  assert.equal((await action('ready',phone,{protocol:2})).status,410);
});

test('Installation im Unterordner startet ohne Konto und verweigert ungeeignete Speicherrechte',async()=>{
  const mount=join(root,'alternate');
  for(const name of (await readFile('tests/package-files.txt','utf8')).trim().split('\n')){
    const target=join(mount,name);
    await mkdir(dirname(target),{recursive:true});
    await copyFile(join(source,name),target);
  }
  const {chmod}=await import('node:fs/promises');
  const boot=await endpoint('alternate/server-settings.php',{action:'status'});
  assert.equal(boot.status,200);
  assert.equal((await boot.json()).configured,false);
  const directory=join(temp,'private-alternate');
  await chmod(directory,0o755);
  assert.equal((await endpoint('alternate/server-settings.php',{action:'status'})).status,503);
  const context=await browser.newContext();
  try{
    const page=await app(context,'/alternate/');
    await page.getByText('Version 5.1.1',{exact:true}).waitFor();
    assert.equal(await page.title(),'Malteser KeyManager');
    assert.equal(await page.evaluate(async()=>!!await navigator.serviceWorker.getRegistration()),true);
  }finally{await context.close();}
});

test('PWA aktiviert keinen Cache mit abweichender Ressource',async()=>{
  const marker=join(temp,'wrong-asset');
  await writeFile(marker,'1');
  const context=await browser.newContext();
  try{
    const page=await app(context);
    await page.evaluate(async()=>{
      const reg=await navigator.serviceWorker.register('./sw.js');
      await new Promise(resolve=>{
        const worker=reg.installing;
        if(!worker||worker.state==='redundant'||worker.state==='activated')return resolve();
        worker.addEventListener('statechange',()=>{if(['redundant','activated'].includes(worker.state))resolve();});
      });
    });
    assert.equal(await page.evaluate(()=>navigator.serviceWorker.controller),null);
    assert.ok(!(await page.evaluate(()=>caches.keys())).some(name=>name.endsWith(':5.1.1')));
  }finally{await context.close();await rm(marker,{force:true});}
});

test('Importierte QR-Gruppen werden nicht zu elektronischen Berechtigungen',async()=>{
  const context=await browser.newContext();
  try{
    const page=await app(context);
    const code=await page.evaluate(async()=>{
      const {configKey,makeTransaction,makeItem,documentRecord}=await import('./js/model-core.mjs');
      const {transactionCodes}=await import('./js/formats.mjs');
      const settings=JSON.parse(localStorage.getItem(configKey(location.pathname)));
      const profile=settings.profiles[0];
      localStorage.setItem('km5-kleverkey:'+location.pathname,JSON.stringify({[profile.id]:{bindings:{transponder:'kleverkey'}}}));
      const tx=makeTransaction(profile,'issue',settings.personal),type=profile.types.find(item=>item.id==='transponder');
      tx.people.person.name='Testperson';
      tx.items=[{...makeItem(type,'issue',profile),serial:'0011223344556677',permissions:['Helfer']}];
      return (await transactionCodes(documentRecord(tx),'standard',false,false))[0];
    });
    const provider=[];
    page.on('request',req=>{if(req.url().endsWith('/kleverkey.php'))provider.push(req.url());});
    await click(page,'Werkzeuge');
    await page.getByRole('button',{name:/Protokoll importieren/}).click();
    await page.getByLabel('KM4-Vorgangscode einfügen').fill(code);
    await click(page,'Code prüfen');
    await click(page,'Alle wählen');
    await click(page,'Auswahl übernehmen');
    await page.getByText(/KleverKey-Gruppen des Altprotokolls werden nicht als neue Freigabe/).waitFor();
    assert.deepEqual(provider,[]);
  }finally{await context.close();}
});

async function hostingInstallation(name) {
  const account=join(temp,name),web=join(account,'public_html',name==='hosting-nested'?'site':'');
  for(const entry of (await readFile('tests/package-files.txt','utf8')).trim().split('\n')){
    const target=join(web,entry);
    await mkdir(dirname(target),{recursive:true});
    await copyFile(join(source,entry),target);
  }
  return {account,web,endpoint:name+'/server-settings.php'};
}

test('Shared-Hosting richtet privaten Speicher ohne Zugriff auf das PHP-Temp-Verzeichnis automatisch ein',async()=>{
  const hosting=await hostingInstallation('hosting-auto');
  const status=await endpoint(hosting.endpoint,{action:'status'});
  assert.equal(status.status,200,await status.clone().text());
  assert.equal((await status.json()).configured,false);
  const context=await browser.newContext({acceptDownloads:true});
  try {
    const page=await app(context,'/hosting-auto/');
    const welcome=page.getByRole('dialog',{name:'Einrichtungsassistent'});
    await click(welcome,'Server einrichten');
    const setup=page.getByRole('dialog',{name:'Server einrichten',exact:true});
    const [download]=await Promise.all([page.waitForEvent('download'),click(setup,'Freigabedatei herunterladen')]);
    assert.equal(download.suggestedFilename(),'KeyManager-Freigabe.txt');
    const name=join(hosting.web,download.suggestedFilename());
    await download.saveAs(name);
    assert.match(await readFile(name,'utf8'),/^KM-SETUP:[a-f0-9]{64}\n$/);
    const wrong=await endpoint(hosting.endpoint,{action:'setup',user:'wrong-admin',password:operatorPassword,code:'0'.repeat(64)});
    assert.equal(wrong.status,403);
    const imported=structuredClone(fixture);
    imported.profiles[0].name='Meine bisherige Gliederung';
    await setup.getByLabel('Vorhandene Einstellungen importieren (optional)').setInputFiles({
      name:'KeyManager-Einstellungen.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(imported))
    });
    await setup.getByLabel('Benutzername',{exact:true}).fill('hosting-admin');
    await setup.getByLabel('Passwort',{exact:true}).fill(operatorPassword);
    await click(setup,'Server einrichten');
    await page.getByText('Meine bisherige Gliederung',{exact:true}).first().waitFor();
    await assert.rejects(stat(name),{code:'ENOENT'});
    const repeated=await endpoint(hosting.endpoint,{action:'setup',user:'another-admin',password:operatorPassword,code:'0'.repeat(64)});
    assert.equal(repeated.status,409);
  }finally{await context.close();}
  const name=(await readdir(hosting.account)).find(value=>value.startsWith('.keymanager-'));
  const storage=join(hosting.account,name);
  assert.equal((await stat(storage)).mode&0o777,0o700);
  for(const file of ['master.key','state.enc','initialized'])assert.equal((await stat(join(storage,file))).mode&0o777,0o600);
  assert.equal((await localRequest('/hosting-auto/'+name+'/state.enc')).status,404);
});

test('Shared-Hosting-Assistent lädt Pfaddatei herunter und richtet vorab freigegebenen privaten Ordner ein',async()=>{
  const hosting=await hostingInstallation('hosting-manual');
  const dir=join(hosting.account,'private');
  await mkdir(dir,{mode:0o700});
  const unavailable=await endpoint(hosting.endpoint,{action:'status'});
  assert.equal(unavailable.status,503);
  assert.equal((await unavailable.json()).storageIssue,'automatic');
  const context=await browser.newContext({acceptDownloads:true});
  try {
    await context.addInitScript(({key,fixture})=>{
      if(location.pathname==='/hosting-manual/')localStorage.setItem(key,JSON.stringify(fixture));
    },{key:configKey('/hosting-manual/'),fixture});
    const page=await app(context,'/hosting-manual/');
    await click(page,'Anmelden');
    const help=page.getByRole('dialog',{name:'Server einrichten – Privater Speicher'});
    const path=help.getByLabel('Absoluter Pfad zum privaten Ordner');
    await help.getByText(/lokal für Projekte und PDFs/).waitFor();
    assert.equal(await path.isVisible(),false);
    await help.getByText('Erweiterte Einrichtung',{exact:true}).click();
    await help.getByText(/open_basedir aktiv/).waitFor();
    await path.fill(dir);
    const [download]=await Promise.all([page.waitForEvent('download'),click(help,'Pfaddatei herunterladen')]);
    assert.equal(download.suggestedFilename(),'storage-location.php');
    await download.saveAs(join(hosting.web,'storage-location.php'));
    const direct=await localRequest('/hosting-manual/storage-location.php');
    assert.equal(await direct.text(),'');
    await click(help,'Erneut prüfen');
    const setup=page.getByRole('dialog',{name:'Server einrichten',exact:true});
    const [proof]=await Promise.all([page.waitForEvent('download'),click(setup,'Freigabedatei herunterladen')]);
    await proof.saveAs(join(hosting.web,proof.suggestedFilename()));
    await setup.getByLabel('Benutzername',{exact:true}).fill('hosting-admin');
    await setup.getByLabel('Passwort',{exact:true}).fill(operatorPassword);
    await click(setup,'Server einrichten');
    await page.getByRole('button',{name:'hosting-admin',exact:true}).waitFor();
    const stored=await readFile(join(dir,'state.enc'),'utf8');
    assert.ok(stored.length>0&&!stored.includes('hosting-admin'));
    assert.equal((await stat(join(dir,'state.enc'))).mode&0o777,0o600);
    const status=await endpoint(hosting.endpoint,{action:'status'});
    assert.equal((await status.json()).configured,true);
    await page.reload();
    await page.getByRole('button',{name:'hosting-admin',exact:true}).waitFor();
  }finally{await context.close();}
});

test('Shared-Hosting verweigert öffentlichen Pfad und unzugänglichen privaten Pfad',async()=>{
  const hosting=await hostingInstallation('hosting-blocked');
  const publicDir=join(hosting.web,'data');
  const privateDir=join(hosting.account,'private');
  for(const dir of [publicDir,privateDir])await mkdir(dir,{mode:0o700});
  for(const [dir,issue] of [[publicDir,'configuration'],[privateDir,'access']]){
    const encoded=Buffer.from(dir).toString('base64');
    await writeFile(join(hosting.web,'storage-location.php'),'<?php /* KM-PRIVATE-DIR:'+encoded+' */\n');
    const status=await endpoint(hosting.endpoint,{action:'status'});
    assert.equal(status.status,503);
    assert.equal((await status.json()).storageIssue,issue);
    assert.deepEqual(await readdir(dir),[]);
  }
});

test('Shared-Hosting erkennt übergeordneten Webordner und hält die automatische Ablage außerhalb',async()=>{
  const hosting=await hostingInstallation('hosting-nested');
  const status=await endpoint(hosting.endpoint,{action:'status'});
  assert.equal(status.status,200,await status.clone().text());
  const name=(await readdir(hosting.account)).find(value=>value.startsWith('.keymanager-'));
  assert.ok(name);
  assert.equal((await stat(join(hosting.account,name))).mode&0o777,0o700);
  assert.ok(!(await readdir(join(hosting.account,'public_html'))).includes(name));
  const formerlyPublic=join(hosting.account,'public_html',name);
  await mkdir(formerlyPublic,{mode:0o700});
  const rejected=await endpoint(hosting.endpoint,{action:'status'});
  assert.equal(rejected.status,503);
  assert.equal((await rejected.json()).storageIssue,'configuration');
  assert.deepEqual(await readdir(formerlyPublic),[]);
});

test('5.1.0-Update behält den privaten Kontostand und erlaubt persönliche Automatikoptionen',{skip:!process.env.KM_PRIOR_INSTALLATION},async()=>{
  const marker=join(temp,'prior'),header={Cookie:operatorCookie};
  await writeFile(marker,'1');
  let old;
  try {
    const response=await endpoint('server-settings.php',{action:'status'},{...header,'X-KeyManager-Protocol':'5.0.5'});
    assert.equal(response.status,200);
    old=(await response.json()).settings;
  }finally{await rm(marker);}
  const status=async()=> (await (await endpoint('server-settings.php',{action:'status'},header)).json()).settings;
  const migrated=await status();
  for(const field of ['role','user','organization','personalRevision','revision','shared','personal'])
    assert.deepEqual(migrated[field],old[field]);
  const next=await endpoint('server-settings.php',{action:'save',personalRevision:migrated.personalRevision,
    personal:{...migrated.personal,autoWorkspace:false,autoKleverKey:false}},header);
  assert.equal(next.status,200);
  const updated=await status();
  assert.equal(updated.personal.autoWorkspace,false);
  assert.equal(updated.personal.autoKleverKey,false);
  assert.equal((await endpoint('server-settings.php',{action:'save',personalRevision:updated.personalRevision,personal:migrated.personal},header)).status,200);
});

test('PHP-Produktivfreigabe verfällt bei Moduswechsel und gilt nur für die aktuelle Anmeldung',async()=>{
  const url='kleverkey.php';
  const base={Cookie:operatorCookie,'X-KM-Test-Denial':'1'};
  assert.equal((await endpoint(url,{action:'assign',mode:'production'},base)).status,403);
  const grant=await endpoint(url,{action:'activate'},base);
  assert.equal(grant.status,200);
  const lease=grant.headers.getSetCookie().find(value=>value.startsWith('KM_KLEVERKEY_OPERATOR=')).split(';')[0];
  const token=(await grant.json()).data.token;
  const second=await endpoint('server-settings.php',{action:'login',user:'synthetic',password:operatorPassword});
  assert.equal(second.status,200);
  const secondCookie=second.headers.getSetCookie().find(value=>value.startsWith('__Secure-KMOperator=')).split(';')[0];
  assert.equal((await endpoint(url,{action:'activity',idleMinutes:15,token},{...base,Cookie:secondCookie+'; '+lease})).status,403);
  const original={...base,Cookie:operatorCookie+'; '+lease};
  assert.equal((await endpoint(url,{action:'activity',idleMinutes:15,token},original)).status,200);
  assert.equal((await endpoint(url,{action:'lock',token},original)).status,200);
  assert.equal((await endpoint(url,{action:'activity',idleMinutes:15,token},original)).status,403);
});

test('Anmeldepasswort öffnet verschlüsselten Bestand einmalig oder fragt das separate Projektpasswort ab',{timeout:45000,skip:loopbackFixture},async()=>{
  const header={Cookie:operatorCookie};
  const get=async()=>await (await endpoint('server-settings.php',{action:'settings'},header)).json();
  const original=await get();
  const save=async personal=>{
    const current=await get();
    const response=await endpoint('server-settings.php',{action:'save',personalRevision:current.personalRevision,personal},header);
    assert.equal(response.status,200,await response.text());
  };
  try{
    for(const [projectPassword,enabled] of [[operatorPassword,true],[password,true],[operatorPassword,false]]){
      await save({...original.personal,reuseLoginPassword:enabled});
      const context=await browser.newContext({serviceWorkers:'block'});
      try {
        await context.route('**/kleverkey.php',async route=>{
          const input=route.request().postDataJSON();
          assert.ok(!JSON.stringify(input).includes(operatorPassword));
          assert.ok(!JSON.stringify(input).includes(password));
          await route.fulfill({json:{data:input.action==='connection'?{organization:'101',role:'admin'}:
            input.resource==='organization'?{id:101}:{items:[],totalItems:0}}});
        });
        const page=await app(context);
        const account=await get();
        const fixtureProject={...project,organization:account.shared?.profiles[0].name??project.organization};
        await page.getByText(fixtureProject.organization,{exact:true}).first().waitFor();
        await openProject(page,await encryptProject(fixtureProject,projectPassword),projectPassword);
        await context.clearCookies();
        await page.reload();
        const requests=[];
        page.on('request',req=>{
          if(req.method()==='POST'&&req.url().endsWith('.php'))requests.push(req.postData()??'');
        });
        await click(page,'Anmelden');
        const login=page.getByRole('dialog',{name:'Betreiberanmeldung'});
        await login.getByLabel('Benutzername',{exact:true}).fill('synthetic');
        await login.getByLabel('Passwort',{exact:true}).fill(operatorPassword);
        await click(login,'Anmelden');
        const prompt=page.getByRole('heading',{name:'Verschlüsselte Bestandsdatei'});
        if(!enabled||projectPassword!==operatorPassword){
          await prompt.waitFor();
          await page.getByLabel('Projektpasswort',{exact:true}).fill(projectPassword);
          await click(page,'Bestandsdatei öffnen');
        }
        await page.locator('.km-workspace-status').filter({hasText:/Bestand: Testbestand.*Entsperrt.*Testmodus/}).waitFor();
        assert.equal(await prompt.isVisible(),false);
        assert.equal(requests.filter(body=>body.includes(operatorPassword)).length,1);
        assert.ok(!requests.some(body=>body.includes(password)));
        assert.equal(await page.evaluate(()=>[...document.querySelectorAll('input[type=password]')].every(input=>input.value==='')),true);
      }finally{await context.close();}
    }
  }finally{await save(original.personal);}
});

test('Oberfläche 5.1.1: Register, Suche, Dialog, Halteabbruch und reduzierte Bewegung',{timeout:35000},async()=>{
  for(const mobile of [false,true]){
    const context=await browser.newContext({serviceWorkers:'block',reducedMotion:mobile?'reduce':'no-preference',
      viewport:mobile?{width:390,height:844}:{width:1280,height:940}});
    try{
      const page=await app(context);
      const modes=page.locator('#modes');
      await click(modes,'Tausch');
      assert.equal(await modes.getByRole('button',{name:'Tausch',exact:true}).getAttribute('aria-pressed'),'true');
      await click(modes,'Ausgabe');
      await page.getByLabel('Serienausgabe',{exact:true}).check();
      assert.equal(await page.getByLabel('Serienausgabe',{exact:true}).isChecked(),true);
      const switches=page.locator('.km-workspace-switches');
      assert.equal(await switches.evaluate(n=>getComputedStyle(n).flexDirection),mobile?'column':'row');
      assert.equal(await switches.locator('.km-series').first().evaluate(n=>getComputedStyle(n).whiteSpace),'nowrap');
      const terminalBadge=page.locator('.km-terminal-status.km-status-chip');
      assert.match(await terminalBadge.textContent(),/Terminal nicht verbunden/);
      assert.notEqual(await terminalBadge.evaluate(n=>getComputedStyle(n).backgroundColor),'rgba(0, 0, 0, 0)');
      if(mobile){
        assert.equal(await page.locator('.km-toggle-track').first().evaluate(n=>getComputedStyle(n).transitionDuration),'0s');
        assert.equal(await page.locator('#workspace').evaluate(n=>n.scrollWidth<=n.clientWidth),true);
      }
      if(process.env.KM_SCREENSHOTS){
        await mkdir(process.env.KM_SCREENSHOTS,{recursive:true});
        await page.screenshot({animations:'disabled',path:join(process.env.KM_SCREENSHOTS,mobile?'mobil.png':'arbeitsbereich.png')});
      }
      await page.getByRole('button',{name:'synthetic',exact:true}).waitFor();
      const organization=await page.locator('#organization').textContent();
      const testProject={...project,organization};
      await inventory(page);
      await page.getByLabel('Projekt öffnen',{exact:true}).setInputFiles({
        name:'testbestand.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(testProject))
      });
      await click(page,'Personen & Bestände');
      const search=page.getByRole('searchbox',{name:'Person oder Medium suchen'});
      await search.fill('test person');
      await page.getByText('Test Person – Offen',{exact:true}).waitFor();
      await search.fill('Unbekannter Name');
      assert.equal(await page.getByText('Test Person – Offen',{exact:true}).count(),0);
      await click(page,'Suche leeren');
      await click(page,'Bestand bearbeiten');
      const remove=page.getByRole('button',{name:'Person löschen',exact:true});
      await remove.focus();await page.keyboard.press('Enter');
      const dialog=page.getByRole('dialog',{name:'Kritische Aktion bestätigen'});
      await dialog.waitFor();
      assert.equal(await dialog.getByRole('button',{name:'Abbrechen',exact:true}).evaluate(n=>document.activeElement===n),true);
      if(mobile)assert.equal(await dialog.evaluate(n=>getComputedStyle(n).animationName),'none');
      const hold=dialog.getByRole('button',{name:'Zum Bestätigen halten'});
      const rect=await hold.boundingBox();
      await page.mouse.move(rect.x+rect.width/2,rect.y+rect.height/2);
      await page.mouse.down();
      await page.waitForFunction(()=>document.querySelector('dialog[open] .km-hold')?.closest('dialog').querySelector('progress').value>0);
      await page.mouse.up();
      assert.equal(await dialog.isVisible(),true);
      assert.equal(await dialog.getByRole('progressbar').getAttribute('value'),'0');
      if(!mobile){
        await click(dialog,'Abbrechen');
        assert.equal(await remove.isVisible(),true);
        await click(page,'Person löschen');
        await page.mouse.move(rect.x+rect.width/2,rect.y+rect.height/2);
        await page.mouse.down();await dialog.waitFor({state:'hidden',timeout:4500});await page.mouse.up();
      }else{
        await dialog.getByRole('button',{name:'Per Dialog bestätigen'}).focus();
        await page.keyboard.press('Enter');
        await dialog.waitFor({state:'hidden'});
      }
      await click(page,'Personen & Bestände');
      assert.equal(await page.getByText('Test Person – Offen',{exact:true}).count(),0);
    }finally{await context.close();}
  }
});

test('KleverKey-Ladeanzeige erscheint nur während des Abrufs und endet auch bei Fehler',async()=>{
  const context=await browser.newContext({serviceWorkers:'block'});
  try{
    let release,fail=false;
    await context.route('**/kleverkey.php',async route=>{
      const op=route.request().postDataJSON();
      if(op.action==='connection'){
        await new Promise(resolve=>release=resolve);
        if(fail){await route.fulfill({status:502,json:{error:'Testverbindung fehlgeschlagen'}});return;}
      }
      await route.fulfill({json:{data:op.action==='connection'?{organization:'101',role:'reader'}:op.resource==='organization'?{id:101}:{items:[],totalItems:0}}});
    });
    const page=await app(context);
    const loading=page.locator('#workspace-load .km-skeleton');
    await click(page,'KleverKey verbinden');await loading.waitFor();release();
    await loading.waitFor({state:'detached'});
    await click(page,'KleverKey sperren');fail=true;
    await click(page,'KleverKey verbinden');await loading.waitFor();release();
    await loading.waitFor({state:'detached'});
    await page.getByText('Testverbindung fehlgeschlagen',{exact:true}).waitFor();
  }finally{await context.close();}
});

test('Serververwaltung zeigt Register und filtert die erlaubte Kontenliste',async()=>{
  const context=await browser.newContext({serviceWorkers:'block'});
  try{
    const page=await app(context);
    await click(page,'synthetic');await click(page,'Serververwaltung');
    const accounts=page.getByRole('combobox',{name:/Vorhandene Konten/});
    await accounts.waitFor().catch(async error=>{throw Error((await page.locator('#workDialog').innerText())+' '+(await page.locator('#status').innerText()),{cause:error});});
    await page.getByRole('searchbox',{name:'Benutzerkonten suchen'}).fill('unbekannt');
    assert.equal(await accounts.locator('option').count(),1);
    await click(page,'Suche leeren');
    assert.ok(await accounts.locator('option').count()>1);
    await click(page,'Sicherheit und Protokolle');
    await page.getByLabel('Aufbewahrung in Monaten').waitFor();
    await click(page,'Verschlüsselte Serversicherung');
    await page.getByLabel('Sicherungspasswort',{exact:true}).waitFor();
  }finally{await context.close();}
});

test('Updateverwaltung ist für Administratoren auf iPhone- und iPad-Viewports erreichbar',async()=>{
  for(const viewport of [{width:390,height:844},{width:820,height:1180}]){
    const context=await browser.newContext({viewport,serviceWorkers:'block',reducedMotion:'reduce'});
    try{
      const page=await app(context);
      await page.getByRole('button',{name:'synthetic',exact:true}).waitFor();
      if(viewport.width===390){
        await click(page,'Version 5.1.1 – Updates & Wiederherstellung öffnen');
      }else{
        await click(page,'Einstellungen');
        if(await page.getByLabel('Einstellungsbereich').isVisible())
          await page.getByLabel('Einstellungsbereich').selectOption({label:'Updates & Wiederherstellung'});
        else await click(page,'Updates & Wiederherstellung');
      }
      await page.getByText('Installiert: 5.1.1',{exact:false}).waitFor();
      await page.getByText('Manuelles Update erforderlich.',{exact:true}).waitFor();
      assert.equal(await page.getByRole('button',{name:'Update installieren',exact:true}).isEnabled(),false);
      const settings=page.locator('#settingsDialog');
      assert.ok(await settings.evaluate(node=>node.scrollWidth<=node.clientWidth+1));
      if(process.env.KM_SCREENSHOTS){
        await mkdir(process.env.KM_SCREENSHOTS,{recursive:true});
        await page.screenshot({path:join(process.env.KM_SCREENSHOTS,'updates-'+viewport.width+'.png'),animations:'disabled'});
      }
    }finally{await context.close();}
  }
});

test('Notfallwiederherstellung lädt ohne Module des Arbeitsbereichs',async()=>{
  const context=await browser.newContext({serviceWorkers:'block'});
  try{
    await context.route('**/js/app-core.mjs',route=>route.abort());
    await context.route('**/js/updates.mjs',route=>route.abort());
    const page=await app(context,'/update-recovery.php');
    await page.getByRole('heading',{name:'Notfallwiederherstellung'}).waitFor();
    await page.getByLabel('Sicherung',{exact:true}).waitFor();
    assert.equal(await page.getByRole('button',{name:'Programmversion wiederherstellen'}).isEnabled(),false);
  }finally{await context.close();}
});
