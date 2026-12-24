import {readRecovery,writeRecovery,recoveryKey} from '../js/signature-recovery.mjs';
import {reconstructHistoricalDocument,extraHistoricalGroups} from '../js/historical-document.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import {planKleverKey,executeBooking} from '../js/kk-plan.mjs';
import {applyRecord,importRecord} from '../js/inventory.mjs';
import {encryptProject,decryptProject} from '../js/project-files.mjs';
import {makeProfile,makeTransaction,makeItem,documentRecord} from '../js/model-core.mjs';
import {savePDFFile} from '../js/pdf-storage.mjs';
import {validSignatureJob,newSignatureJob} from '../js/external-signatures.mjs';

const user={id:1,type:2,firstName:'Test',lastName:'Person'};
const other={id:2,type:2,firstName:'Andere',lastName:'Person'};
const old={id:20,deviceHexId:'1000',name:'Alt',user};
const card={id:30,deviceHexId:'2000',name:'Neu',user:null,isSynced:true};
const state=cards=>({users:[user,other],cards,groups:[{id:7,name:'Gruppe',users:[{id:1}]}],
  permissions:[{id:40,user:{id:1},lock:{id:50},permissionTypeSet:1}]});
const transaction={id:'Vorgang-1',people:{person:{name:'Test Person'}}};
const next={serial:'2000',movement:'issue',permissions:[]};
const build=(snapshot,tx=transaction)=>planKleverKey(tx,[next],snapshot,{organization:'Org',mode:'production'});
const booking=intent=>({intent,progress:{},status:'pending'});

test('KleverKey übernimmt vorhandenes Medium ohne Schreibaufruf',async()=>{
  const snapshot=state([{...card,user}]);
  const plan=build(snapshot);
  assert.deepEqual(plan.errors,[]);assert.equal(plan.intent.next.assigned,true);
  const result=await executeBooking(booking(plan.intent),{read:async()=>snapshot,write:assert.fail,save:()=>{},allowed:()=>true,lost:()=>false});
  assert.equal(result.status,'success');
});
test('KleverKey trennt den Tausch in Schritte und setzt nach Fehler ohne doppeltes Entziehen fort',async()=>{
  const snapshot=state([structuredClone(old),structuredClone(card)]);
  const plan=build(snapshot);
  assert.match(plan.actions[0],/entziehen/);assert.equal(plan.intent.old.implicit,true);
  const calls=[],writes=[];
  const base={read:async()=>snapshot,save:async value=>writes.push(value),allowed:()=>true,lost:()=>false};
  const incomplete=await executeBooking(booking(plan.intent),{...base,write:async request=>{
    assert.equal(writes.at(-1).progress[request.action],'attempted');
    calls.push(request.action);
    if(request.action==='detach')snapshot.cards[0].user=null;
    else throw Error('Simulierter Verbindungsfehler');
  }});
  assert.equal(incomplete.status,'partial');
  const result=await executeBooking(incomplete,{...base,write:async request=>{calls.push(request.action);snapshot.cards[1].user=user;}});
  assert.deepEqual(calls,['detach','assign','assign']);assert.equal(result.status,'success');
  assert.equal(snapshot.permissions.length,1);assert.deepEqual(snapshot.groups[0].users,[{id:1}]);
});
test('KleverKey zeigt Fremdinhaber, blockiert Mehrdeutigkeit und plant Neuanlage',()=>{
  assert.match(build(state([{...card,user:other}])).errors[0],/Andere Person/);
  const duplicate=state([card]);duplicate.users.push({...user,id:3});
  assert.equal(build(duplicate).candidates.length,2);
  const empty=state([card]);empty.users=[];
  assert.equal(build(empty).intent.person.id,null);
  assert.equal(build(state([card])).intent.person.id,1);
});
test('Beta-4-Projekt bleibt lesbar und die neue Historie enthält einen unveränderlichen Datensatz',async()=>{
  const profile=makeProfile(),tx=makeTransaction(profile,'issue',{name:'Aussteller'});
  tx.people.person.name='Test Person';tx.signers.person.name='Test Person';
  tx.items=[{...makeItem(profile.types[0],'issue',profile),serial:'100',notes:'Historische Angabe'}];
  const project={format:'km-inventory',version:1,name:'Bestand',organization:profile.name,target:'key',
    people:[{id:'p',name:'Test Person',items:[],departments:[]}],records:[]};
  const legacy=await encryptProject(project,'test');
  const loaded=await decryptProject(legacy,'test');
  assert.deepEqual(loaded,project);
  const record=documentRecord(tx);
  assert.equal(applyRecord(loaded,record,'p'),true);
  assert.equal(applyRecord(loaded,record,'p'),false);
  loaded.people[0].items[0].notes='Spätere Änderung';
  assert.equal(loaded.records[0].document.movements[0].notes,'Historische Angabe');
  assert.equal(loaded.records.length,1);
  delete loaded.records[0].document;
  assert.equal(await importRecord(loaded,record),true);
  assert.equal(loaded.records.length,1);
  assert.equal(loaded.people[0].items.length,1);
  assert.equal(loaded.records[0].document.movements[0].notes,'Historische Angabe');
});
test('PDF-Ablage überspringt vorhandene Dateien und meldet Berechtigungsfehler',async()=>{
  const files=new Map([['Protokoll.pdf',new Blob(['original'])]]);
  const directory={
    queryPermission:async()=> 'granted',
    async getFileHandle(name,{create=false}={}){
      if(!files.has(name)){
        if(!create)throw new DOMException('Fehlt','NotFoundError');
        files.set(name,new Blob());
      }
      return {getFile:async()=>files.get(name),createWritable:async()=>({write:async blob=>files.set(name,blob),close:async()=>{}})};
    }
  };
  const result=await savePDFFile(directory,{blob:new Blob(['neu']),filename:'Protokoll.pdf'});
  assert.equal(result.name,'Protokoll (2).pdf');assert.equal(await files.get('Protokoll.pdf').text(),'original');
  await assert.rejects(savePDFFile({...directory,queryPermission:async()=> 'denied'},{filename:'Protokoll.pdf'}),/nicht freigegeben/);
});
test('Verbuchte Unterschriftsaufträge bleiben nach Entfernen der Server-Zugriffsdaten lesbar',()=>{
  const job=newSignatureJob(48,{id:'vorgang'}, {},'person',[]);
  assert.equal(validSignatureJob(job),true);
  job.status='signed';job.acknowledged=true;
  delete job.key;delete job.owner;delete job.recipient;
  assert.equal(validSignatureJob(job),true);
});

test('Althistorie verwendet gespeicherte Daten einschließlich Korrekturständen ohne Aktualisierung der Quelle',()=>{
  const row=Object.freeze({
    id:'KOR-12',mode:'correction',date:'2023-08-03T11:00:00Z',person:'Alter Name',issuer:'Früherer Aussteller',
    reason:'Historischer Grund',before:Object.freeze({type:'key',serial:'VORHER',permissions:['Gruppe A']}),
    after:Object.freeze({type:'key',serial:'NACHHER',notes:'Historische Notiz'}),
    movements:Object.freeze([{type:'key',serial:'NACHHER',movement:'correction'}])
  });
  const result=reconstructHistoricalDocument(row,'Testgliederung');
  assert.equal(result.source.mode,'Bestandskorrektur');
  assert.equal(result.record.date,'2023-08-03');
  assert.equal(result.record.people.official.name,'Früherer Aussteller');
  assert.equal(result.record.people.person.name,'Alter Name');
  assert.equal(result.record.reason,'Historischer Grund');
  const groups=extraHistoricalGroups(result.record.movements);
  assert.deepEqual(groups.get('Vor der Bestandskorrektur')[0].permissions,['Gruppe A']);
  assert.equal(groups.get('Nach der Bestandskorrektur')[0].notes,'Historische Notiz');
  groups.get('Vor der Bestandskorrektur')[0].permissions.push('Ergänzung');
  assert.deepEqual(row.before.permissions,['Gruppe A']);
  const archive=reconstructHistoricalDocument({id:'ARCH-7',date:'2025-01-02',mode:'return',person:'Archiv'},'Testgliederung');
  assert.equal(archive.record.date,'');
  assert.equal(archive.record.id,'');
  assert.equal(archive.source.reference,'ARCH-7');
  assert.equal(archive.source.date,'2025-01-02');
});

test('Signatursicherung ist verschlüsselt, installationsbezogen und an Projektkennungen gebunden',async()=>{
  const id='a'.repeat(64),pw='test-passwort';
  const jobs=[{id:'Auftrag-1',person:'Historischer Testname',owner:'Abrufgeheimnis'}],drafts=[{id:'historisch'}];
  const sealed=await writeRecovery(pw,id,3,jobs,drafts);
  assert.doesNotMatch(sealed,/Historischer Testname|Abrufgeheimnis/);
  const stored=await readRecovery(sealed,pw,id);
  assert.equal(stored.revision,3);assert.deepEqual(stored.signatureJobs,jobs);assert.deepEqual(stored.historicalDrafts,drafts);
  await assert.rejects(readRecovery(sealed,'falsches-passwort',id));
  await assert.rejects(readRecovery(sealed,pw,'b'.repeat(64)),/passt nicht/);
  assert.equal(recoveryKey('/beta/',id),recoveryKey('/beta/index.html',id));
  assert.notEqual(recoveryKey('/beta/',id),recoveryKey('/anderer-ordner/',id));
});

test('Gemeinsame PDF-Dateinamen übernehmen vorhandene Namen und entfernen leere Trennstellen',async()=>{
  const {filenameFor}=await import('../js/formats.mjs');
  const template=makeProfile().pdf.filename;
  assert.equal(template,'{nachname}_{vorname}_{vorgang}_{datum}.pdf');
  const name=(person,pattern=template)=>filenameFor({id:'Vorgang-1',date:'2026-12-17',people:{person}},pattern,'Tausch');
  assert.equal(name({name:'Marcus Hoffmann',firstName:'Marcus',lastName:'Hoffmann'}),'Hoffmann_Marcus_Tausch_2026-12-17.pdf');
  assert.equal(name({name:'Hoffmann, Marcus'}),'Hoffmann_Marcus_Tausch_2026-12-17.pdf');
  assert.equal(name({name:'Zoë',lastName:'Zoë'}),'Zoë_Tausch_2026-12-17.pdf');
  assert.equal(name({name:'Marie Luise von Berg',firstName:'Marie Luise',lastName:'von Berg'},'{personalnummer}_{nachname}_{vorname}__{vorgang}.pdf'),
    'von_Berg_Marie_Luise_Tausch.pdf');
  assert.equal(name({name:'Marcus Hoffmann'},'{name}_{datum}.pdf'),'Marcus_Hoffmann_2026-12-17.pdf');
});

test('Nachtragsdatensatz darf selbst bei fehlenden alten Angaben nicht gebucht werden',async()=>{
  const {historicalExportRecord}=await import('../js/historical-document.mjs');
  const {checkRecord}=await import('../js/model-core.mjs');
  const profile=makeProfile();
  const raw={id:'Altbuch-42',mode:'return',person:'Historischer Name',movements:[{type:'key',serial:'ALT-9',qr:false}]};
  const {record,source}=reconstructHistoricalDocument(raw,profile.name);
  const exported=checkRecord(historicalExportRecord(record,source,profile));
  assert.equal(exported.date,'');assert.equal(exported.movements[0].qr,false);
  const project={organization:profile.name,records:[],people:[]};
  const baseline=structuredClone(project);
  assert.throws(()=>applyRecord(project,exported),/Dokumentation/);
  await assert.rejects(importRecord(project,exported),/Dokumentation/);
  assert.deepEqual(project,baseline);
});

test('KleverKey verwendet Gruppen-IDs, bestätigt mehrere Änderungen und erhält andere Mitglieder',async()=>{
  const snapshot=state([{...card,user}]);
  snapshot.groups.push({id:9,name:'Neu',users:[other]},{id:10,name:'Weitere',users:[other]});
  const result=planKleverKey(transaction,[{...next,permissions:['Alter Anzeigename [#9]','Weitere [#10]']}],snapshot,
    {organization:'Org',mode:'production'});
  assert.deepEqual(result.errors,[]);
  assert.deepEqual(result.intent.desired,[9,10]);
  const actions=[];
  const opts={read:async()=>snapshot,save:async()=>{},allowed:()=>true,lost:()=>false};
  const write=async op=>{
    actions.push(op);
    if(op.groupId===10&&actions.filter(action=>action.groupId===10).length===1)throw Error('Unterbrechung');
    const group=snapshot.groups.find(group=>group.id===op.groupId);
    group.users=op.member?[...group.users,user]:group.users.filter(member=>member.id!==op.userId);
  };
  const partial=await executeBooking(booking(result.intent),{...opts,write});
  assert.equal(partial.status,'partial');
  assert.equal((await executeBooking(partial,{...opts,write})).status,'success');
  assert.deepEqual(actions.map(op=>[op.groupId,op.member,op.userId]),[[7,false,1],[9,true,1],[10,true,1],[10,true,1]]);
  assert.deepEqual(snapshot.groups.slice(1).map(group=>group.users.map(member=>member.id)),[[2,1],[2,1]]);
  assert.equal(snapshot.permissions.length,1);
});

test('KleverKey legt Medium und Gruppen gemeinsam an und verifiziert nachträglich eine fehlende Zuordnung',async()=>{
  const snapshot={users:[other],cards:[{...card}],permissions:[],groups:[
    {id:7,name:'Gruppe',users:[other]},{id:9,name:'Weitere',users:[other]}
  ]};
  const plan=planKleverKey(transaction,[{...next,permissions:['Gruppe [#7]','Weitere [#9]']}],snapshot,
    {organization:'Org',mode:'production'});
  const writes=[];
  const result=await executeBooking(booking(plan.intent),{read:async()=>snapshot,save:()=>{},allowed:()=>true,lost:()=>false,
    write:async op=>{
      writes.push(op);
      if(op.action==='create'){
        snapshot.users.push(user);snapshot.cards[0].user=user;snapshot.groups[0].users.push(user);
      }else snapshot.groups[1].users.push(user);
    }
  });
  assert.equal(result.status,'success');
  assert.deepEqual(writes.map(({action,accessGroupIds,groupId})=>[action,accessGroupIds,groupId]),
    [['create',[7,9],undefined],['group',undefined,9]]);
});

test('KleverKey-Rückgabe entfernt nur bestätigte Gruppen, Verlust meldet keinen physischen Sperrstatus',async()=>{
  for(const movement of ['return','loss']){
    const snapshot=state([{...old}]);snapshot.groups.push({id:8,name:'Weitere',users:[user,other]});
    const plan=planKleverKey(transaction,[{...next,serial:'1000',movement,permissions:[]}],snapshot,
      {organization:'Org',mode:'production',groupEdited:()=>true});
    const actions=[];
    const result=await executeBooking(booking(plan.intent),{read:async()=>snapshot,save:()=>{},allowed:()=>true,lost:()=>false,
      write:async op=>{
        actions.push(op.action);
        if(op.action==='detach')snapshot.cards[0].user=null;
        if(op.action==='group'){
          const group=snapshot.groups.find(group=>group.id===op.groupId);
          group.users=group.users.filter(member=>member.id!==op.userId);
        }
      }});
    assert.equal(result.status,'success');
    assert.deepEqual(actions,movement==='return'?['detach','group','group']:['detach']);
    assert.match(result.synchronization,/unbekannt/);
    assert.deepEqual(snapshot.groups[1].users.map(member=>member.id),movement==='return'?[2]:[1,2]);
  }
});

test('KleverKey und Terminal teilen Zeitoptionen; nur das Terminal kann dauerhaft verbunden bleiben',async()=>{
  const {IDLE_MINUTES,idleMinutes,idleOptions}=await import('../js/idle-policy.mjs');
  assert.deepEqual(IDLE_MINUTES,[5,15,30,60,120]);
  assert.deepEqual(idleOptions().map(([value])=>value),IDLE_MINUTES);
  assert.deepEqual(idleOptions(true).map(([value])=>value),[...IDLE_MINUTES,0]);
  assert.equal(idleMinutes(0),15);assert.equal(idleMinutes(0,15,true),0);
});

test('KleverKey akzeptiert eine zwischen Planung und Ausführung bestätigte Zuordnung und bucht nur die Gruppe',async()=>{
  const snapshot=state([{...card}]);
  snapshot.groups.push({id:9,name:'Neu',users:[]});
  const plan=planKleverKey(transaction,[{...next,permissions:['Neu [#9]']}],snapshot,{organization:'Org',mode:'production'});
  snapshot.cards[0].user=user;
  const calls=[];
  const result=await executeBooking(booking(plan.intent),{read:async()=>snapshot,write:async op=>{
    calls.push(op.action);snapshot.groups[1].users.push(user);
  },save:()=>{},allowed:()=>true,lost:()=>false});
  assert.equal(result.status,'success');assert.deepEqual(calls,['group']);
});

test('KleverKey erkennt den bereits durchgeführten Tausch bei Buchung und Wiederaufnahme',async()=>{
  const returned={serial:'1000',movement:'return',permissions:[]};
  const snapshot=state([{...old},{...card}]);
  const options={organization:'Org',mode:'production'};
  const previous=planKleverKey(transaction,[returned,next],snapshot,options);
  snapshot.cards[0].user=null;snapshot.cards[1].user=user;
  const fresh=planKleverKey(transaction,[returned,next],snapshot,options);
  assert.deepEqual(fresh.errors,[]);assert.equal(fresh.intent.next.assigned,true);
  for(const entry of [booking(previous.intent),{...booking(previous.intent),status:'partial',progress:{detach:'done',assign:'rejected'}},booking(fresh.intent)]){
    const result=await executeBooking(entry,{read:async()=>snapshot,write:assert.fail,save:()=>{},allowed:()=>true,lost:()=>false});
    assert.equal(result.status,'success');
  }
  snapshot.cards[0].user=other;
  assert.ok(planKleverKey(transaction,[returned,next],snapshot,options).errors.length);
});

test('KleverKey bestätigt eine doppelt gemeldete Zuweisung nur nach dem erneuten Abruf der exakten IDs',async()=>{
  for(const finalOwner of [user,other,null]){
    const snapshot=state([{...card}]),plan=build(snapshot);
    const calls=[];
    const result=await executeBooking(booking(plan.intent),{read:async()=>snapshot,write:async op=>{
      calls.push(op.action);
      snapshot.cards[0].user=finalOwner;
      throw Object.assign(Error('KleverKey meldet einen Konflikt.'),{definitive:true});
    },save:()=>{},allowed:()=>true,lost:()=>false});
    assert.equal(result.status==='success',finalOwner===user);
    assert.deepEqual(calls,['assign']);
    if(finalOwner===other)assert.match(result.message,/#2/);
  }
});

test('Projektverschlüsselung lehnt falsche Passwörter und veränderte GCM-Daten ab',async()=>{
  const data=await encryptProject({synthetic:true},'Synthetisches-Testpasswort');
  await assert.rejects(decryptProject(data,'abgewiesen'));
  const bytes=Uint8Array.from(atob(data.data),c=>c.charCodeAt(0));
  bytes[0]^=1;
  await assert.rejects(decryptProject({...data,data:btoa(String.fromCharCode(...bytes))},'Synthetisches-Testpasswort'));
});

test('QR-Decoder lehnt ungültige Datensätze und URL-Eingaben ab',async()=>{
  const {decodeTransactionQR}=await import('../js/formats.mjs');
  for(const input of ['KM4:','KM4:888:???','https://example.invalid/'])await assert.rejects(decodeTransactionQR(input));
});

test('4.x-Browsereinstellungen werden aus dem bisherigen Pfad unverändert übernommen',async()=>{
  const {configKey,CONFIG_KEY,loadConfig,migrate,importConfig}=await import('../js/model-core.mjs');
  const original=migrate(null,null);
  original.profiles[0].name='Individuelle Nordwache';
  original.profiles[0].departments=['Wachdienst','Dienstleitung'];
  original.profiles[0].pdf.filename='{name}_{datum}_{vorgang}.pdf';
  original.profiles[0].types[0].labelPresets=['Tor Nord','Fahrzeug 4'];
  original.personal.name='Vorhandener Aussteller';
  const values=new Map([[CONFIG_KEY+':/beta/',JSON.stringify(original)]]);
  const storage={getItem:key=>values.get(key)??null};
  const key=configKey('/beta/index.html');
  assert.deepEqual(loadConfig(storage,key),{config:original,setup:false,migrated:true,source:'4.x'});
  assert.deepEqual(importConfig(original),original);
  assert.equal(loadConfig(storage,configKey('/other/index.html')).setup,true);
  values.set(key,JSON.stringify({...original,personal:{...original.personal,name:'Neuer Aussteller'}}));
  assert.equal(loadConfig(storage,key).config.personal.name,'Neuer Aussteller');
  assert.equal(JSON.parse(values.get(CONFIG_KEY+':/beta/')).personal.name,'Vorhandener Aussteller');
});

test('QR trennt Zugangscodes, KleverKey-Links und Vorgangsdaten',async()=>{
  const {isCapabilityCode,kleverKey,serialError}=await import('../js/model-core.mjs');
  const {decodeTransactionQR,qrCollector}=await import('../js/formats.mjs');
  const type=makeProfile().types[0];
  const uid='0011223344556677';
  assert.equal(kleverKey('https://portal.kleverkey.com/akk?uid='+uid),uid);
  for(const url of [
    'http://portal.kleverkey.com/akk?uid='+uid,
    'https://portal.kleverkey.com:444/akk?uid='+uid,
    'https://portal.kleverkey.com.evil.invalid/akk?uid='+uid,
    'https://portal.kleverkey.com/akk?uid='+uid+'&uid='+uid,
    'https://portal.kleverkey.com/akk?uid='+uid+'#abc'
  ])assert.throws(()=>kleverKey(url),/KleverKey-QR/);
  for(const value of ['#terminal4=example','https://fixture.invalid/terminal/#unterschrift=example','%23terminal4once%3Dexample']){
    assert.ok(isCapabilityCode(value));
    assert.match(serialError(value,type),/Unterschriftslinks/);
    await assert.rejects(decodeTransactionQR(value),/Kennung/);
  }
  await assert.rejects(qrCollector().add(null),/Vorgangscode/);
  await assert.rejects(qrCollector().add('X'.repeat(4321)),/Vorgangscode/);
});
