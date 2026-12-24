import {feature,seriesChoices,SERIES_FIELDS,qrPolicy,configDiff,checkConfig,checkProfile,clone,makeProfile,makeType,makeItem,MAX_RECORD,importConfig,uuid,FLAGS,MODES,PERSON_FIELDS,EXTRA_FIELDS,ITEM_FIELDS,ROLE_LABELS,permitted,systemsFor,matchingSystem,prunePermissions} from './model-core.mjs';
import {jsonBlob,readJSON,QR_MODES,QR_DESCRIPTIONS} from './formats.mjs';
import {byId,el,button,group,section,grid,field,select,checkbox,multi,updateList,fileField,fileDataURL,details,download,dialogLayout,animateTabs,confirmCritical,showWhile} from './ui.mjs';

const visibility=FLAGS.map((value,i)=>[value,['Ausgeblendet','Optional','Pflichtfeld'][i]]);
const tabs=['Gliederungen','Standorte und Schließsysteme','Schließmedien','Dienstbereiche','Berechtigungen und Vorlagen','Vorgangsarten','PDF und Datenschutz','Übersicht'];
const switches={qrImport:'QR-Vorgangsimport',pdfImport:'PDF-Vorgangsimport',attachment:'Strukturierter PDF-Anhang',
  multipart:'Mehrteilige Vorgangs-QR-Codes',sets:'Schlüsselbunde und Sets',draftImport:'Entwurfsimport',draftExport:'Entwurfsexport',
  hashCreate:'SHA-256-Erstellung',hashVerify:'SHA-256-Prüfung',mobile:'Mobil-Terminal',mobileQR:'Mobil-Terminal QR-Scanner',
  mobileNFC:'Mobil-Terminal NFC',mobileSign:'Mobil-Terminal Unterschriften',labels:'QR-Etiketten',csv:'CSV-Export',ics:'Kalenderdatei'};
const pdfLabels={contact:'Ansprechpartner',organization:'Gliederungsangaben',people:'Optionale Personenfelder',notes:'Optionale Bemerkungen',permissions:'Optionale Berechtigungen',itemQR:'Gegenstands-QR-Codes'};
const csvLabels={type:'Gegenstandsart',label:'Bezeichnung',serial:'Seriennummer',employee:'Personalnummer',arno:'ARNO-ID',site:'Standort',system:'Schließsystem',notes:'Bemerkungen'};
const addText=(name,exists)=>{
  const value=prompt(name)?.trim();
  if(!value) return '';
  if(value.length>120||exists(value)||['__proto__','constructor','prototype'].includes(value)) {alert('Bitte eine eindeutige Bezeichnung mit höchstens 120 Zeichen eingeben.');return '';}
  return value;
};
const pick=(values,empty='Bitte wählen')=>[['',empty],...values.map(v=>[v,v])];
const setName=(name,object,key,settings)=>field(name,object[key],v=>object[key]=v,settings);
const setFlag=(name,object,key)=>checkbox(name,object[key],v=>object[key]=v);

export function openSettings(current,{setup=false,initialTab=0,save,interfaces,pdfFolder,serverSetup,updates,updateChanges=false}) {
  const dialog=byId('settingsDialog');
  let config=clone(current),tab=initialTab,wizard=setup?'welcome':null,permissionEdit=null,scroll=0;
  let selectedType='',selectedTemplate='',selectedSet='',selectedMode='issue',quickSystems='';
  let message='',messageError=false,labelSettingsOpen=false;
  const active=()=>config.profiles.find(p=>p.id===config.active);
  function close() {
    if((importPreview||JSON.stringify(config)!==JSON.stringify(current))&&!confirm('Einrichtung oder Einstellungen abbrechen? Die ungespeicherten Änderungen werden verworfen.'))return;
    dialog.close();
  }
  dialog.oncancel=e=>{e.preventDefault();close();};
  function showMessage(value,error=true) {message=value;messageError=error;draw();}
  async function saveSettings() {
    const next=clone(config);
    if(setup&&['quick','extended'].includes(wizard)&&!next.personal.name)next.personal.name=active().contact;
    try {checkConfig(next);if(await showWhile(dialog.querySelector('.dialog-body'),'Einstellungen werden gespeichert …',()=>save(next))!==false) dialog.close();}
    catch(error) {showMessage(error.message);}
  }
  const rerender=fn=>()=>{fn();draw();};
  function icon(symbol,label,action,disabled=false) {
    const node=button(symbol,action);
    node.setAttribute('aria-label',label);
    node.title=label;
    if(symbol==='×')node.classList.add('danger-action');
    node.disabled=disabled;
    return node;
  }
  function compactRow(name,actions) {
    const row=el('div'),title=el('span',name),controls=el('div');
    row.className='list-row';title.className='list-name';controls.className='list-actions';
    controls.append(...actions);row.append(title,controls);return row;
  }
  function listEditor(profile,key,name,onRename,{deleteMessage,onAdd}={}) {
    const wrap=el('div'),values=profile[key]??[];
    wrap.append(el('h3',name));
    const list=el('ul');list.className='settings-list';
    values.forEach((value,i)=>{
      const item=el('li');
      item.append(compactRow(value,[
        icon('↑',value+' nach oben',rerender(()=>{
          [values[i-1],values[i]]=[values[i],values[i-1]];
        }),i===0),
        icon('↓',value+' nach unten',rerender(()=>{
          [values[i+1],values[i]]=[values[i],values[i+1]];
        }),i===values.length-1),
        icon('✎',value+' umbenennen',rerender(()=>{
          const next=addText('Neuer Name für '+value,v=>values.includes(v));
          if(next) {values[i]=next;onRename?.(value,next);}
        })),
        icon('×',value+' löschen',rerender(()=>{
          if(confirm(deleteMessage?.(value)??('„'+value+'“ löschen?'))) {values.splice(i,1);onRename?.(value,'');}
        }))
      ]));
      list.append(item);
    });
    wrap.append(list);
    wrap.append(button('+ Hinzufügen',rerender(()=>{
      const value=addText(name+' – neuer Eintrag',v=>values.includes(v));
      if(value) {values.push(value);profile[key]=values;onAdd?.(value);}
    })));
    return wrap;
  }
  function allItems(profile,action) {
    for(const set of profile.sets) for(const item of set.items) action(item);
  }
  function organization(p) {
    const controls=[];
    if(!wizard) controls.push(select('Aktives Profil',config.profiles.map(item=>[item.id,item.name]),p.id,value=>{config.active=value;draw();}),
      group(button('+ Profil',rerender(()=>{
        const name=addText('Profilname',v=>config.profiles.some(p=>p.name===v));
        if(name) {const profile=makeProfile(name);config.profiles.push(profile);config.active=profile.id;}
      })),button('Profil duplizieren',rerender(()=>{
        const name=addText('Name der Kopie',v=>config.profiles.some(p=>p.name===v));
        if(name) {const next={...clone(p),id:uuid(),name};config.profiles.push(next);config.active=next.id;}
      })),button('Profil löschen',rerender(()=>{
        if(config.profiles.length<2) {alert('Mindestens ein Profil wird benötigt.');return;}
        if(confirm('Profil „'+p.name+'“ mit seinen Einstellungen löschen?')) {
          config.profiles=config.profiles.filter(item=>item!==p);config.active=config.profiles[0].id;
        }
      }))));
    controls.push(grid(setName('Gliederungsname',p,'name'),setName('Ansprechpartner',p,'contact')));
    controls.push(fileField('Eigenes Logo (PNG oder JPEG, bis 500 KB)','image/png,image/jpeg',async(file)=>{
        if(file.size>500000||!['image/png','image/jpeg'].includes(file.type)) throw Error('Bitte PNG oder JPEG bis 500 KB wählen.');
        const url=await fileDataURL(file), image=new Image();image.src=url;
        await image.decode();
        if(image.naturalWidth*image.naturalHeight>16000000) throw Error('Die Bildabmessungen sind zu groß.');
        p.logo=url;draw();
      }));
    if(p.logo) {
      const image=el('img');image.src=p.logo;image.alt='Gliederungslogo';image.style.maxWidth='180px';image.style.maxHeight='70px';
      controls.push(group(image,button('Standardlogo einsetzen',rerender(()=>p.logo=''))));
    }
    return controls;
  }
  function systemId(p,name) {
    p.systemCatalog??=[];
    const known=p.systemCatalog.find(system=>system.name===name);
    if(known)return known.id;
    const id=uuid();p.systemCatalog.push({id,name});return id;
  }
  function catalog(p,keys=['sites','systems']) {
    const names={sites:'Standorte',systems:'Schließsysteme'};
    const assigned=(name)=>{
      const id=p.systemCatalog?.find(system=>system.name===name)?.id;
      return id?p.types.filter(type=>type.systemIds?.includes(id)):[];
    };
    return keys.map(key=>listEditor(p,key,names[key],(from,to)=>{
      if(key==='sites') {
        for(const perm of p.permissions)if(perm.site===from)perm.site=to;
        allItems(p,item=>{if(item.site===from)item.site=to;});
        return;
      }
      const system=p.systemCatalog?.find(entry=>entry.name===from);
      if(to) {
        if(system)system.name=to;
        for(const perm of p.permissions)if(perm.system===from)perm.system=to;
        allItems(p,item=>{if(item.system===from)item.system=to;});
      } else {
        for(const type of assigned(from)) {
          type.systemIds=type.systemIds.filter(id=>id!==system.id);
          if(type.defaultSystemId===system.id)type.defaultSystemId='';
        }
        if(system)p.systemCatalog=p.systemCatalog.filter(entry=>entry!==system);
        const removed=p.permissions.filter(perm=>perm.system===from).map(perm=>perm.name);
        p.permissions=p.permissions.filter(perm=>perm.system!==from);
        for(const [name,values] of Object.entries(p.templates))p.templates[name]=values.filter(value=>!removed.includes(value));
        allItems(p,item=>{
          if(item.system===from)item.system='';
          prunePermissions(p,item);
        });
      }
    },key==='systems'?{
      onAdd:name=>systemId(p,name),
      deleteMessage:name=>{
        const count=assigned(name).length,groups=p.permissions.filter(group=>group.system===name).length;
        return 'Schließsystem „'+name+'“ löschen? '+count+' Zuordnungen zu Gegenstandsarten und betreffende Standards werden entfernt. '
          +(groups?groups+' nur diesem System zugeordnete Berechtigungsgruppen werden auch aus Vorlagen und Sets entfernt. ':'')
          +'Bestehende Dokumente bleiben gültig.';
      }
    }:{}));
  }
  function systemAssignments(p,type) {
    const catalog=p.systemCatalog??[];
    const assigned=catalog.filter(system=>type.systemIds?.includes(system.id));
    const box=el('div');box.className='system-assignments';
    box.append(el('h3','Zugeordnete Schließsysteme'));
    if(p.systems.length)box.append(multi(p.systems.map(name=>[name,name]),assigned.map(system=>system.name),(name,checked)=>{
      const id=systemId(p,name);
      type.systemIds=updateList(type.systemIds??[],id,checked);
      if(!checked&&type.defaultSystemId===id)type.defaultSystemId='';
      let affected=0;
      allItems(p,item=>{
        if(item.type!==type.id||!item.system||systemsFor(p,type).includes(item.system))return;
        item.system=matchingSystem(p,type,item.system);
        prunePermissions(p,item);
        affected++;
      });
      if(affected)message='Schließsysteme und Berechtigungen in '+affected+' betroffenen Set-Einträgen angepasst. Bitte vor dem Speichern prüfen.';
      draw();
    }));
    else box.append(el('p','Zuerst ein Schließsystem anlegen.'));
    if(assigned.length)box.append(select('Standard-Schließsystem',[['','Kein Standardsystem'],...assigned.map(system=>[system.id,system.name])],
      type.defaultSystemId??'',value=>type.defaultSystemId=value));
    return box;
  }
  function media(p) {
    const t=p.types.find(v=>v.id===selectedType)??p.types[0];
    const labelSettings=details('Bezeichnungen für Gegenstände',listEditor(t,'labelPresets','Hinterlegte Bezeichnungen'),
      checkbox('Freitext für andere Bezeichnungen zulassen',t.allowCustomLabel!==false,value=>t.allowCustomLabel=value));
    labelSettings.open=labelSettingsOpen;
    labelSettings.querySelector('summary').onclick=()=>labelSettingsOpen=!labelSettings.open;
    const controls=[select('Gegenstandsart',p.types.map(v=>[v.id,v.name]),t.id,value=>{selectedType=value;draw();}),
      button('+ Eigene Gegenstandsart',rerender(()=>{
        const value=addText('Bezeichnung',v=>p.types.some(t=>t.name===v));
        if(value) {const type=makeType(value,p.types.length);p.types.push(type);selectedType=type.id;}
      })),
      grid(setName('Bezeichnung',t,'name'),setFlag('Aktiviert',t,'enabled')),
      systemAssignments(p,t),
      labelSettings,
      details('Felder, Erfassung und Validierung',
        grid(field('Sortierreihenfolge',t.order,v=>t.order=Number(v),{type:'number'}),
          select('Validierungsregel',[['text','Freier Text'],['kleverkey','KleverKey (16 Hex-Zeichen)'],['digits','Nur Ziffern'],['hex','Hexadezimal']],t.format,v=>t.format=v),
          setFlag('„Ohne Nummer“ zulassen',t,'without'),setName('Standardwert',t,'defaultValue',{max:400})),
        grid(...Object.entries(ITEM_FIELDS).map(([k,name])=>select(name,visibility,t.fields[k],v=>t.fields[k]=v))),
        grid(setName('Erlaubte Zeichen (leer = keine zusätzliche Einschränkung)',t,'allowed',{max:400}),
          field('Mindestlänge',t.min,v=>t.min=Number(v),{type:'number'}),field('Maximallänge',t.max,v=>t.max=Number(v),{type:'number'})),
        grid(setFlag('QR-Scanner anbieten',t,'scan'),setFlag('NFC anbieten',t,'nfc'),setFlag('QR-Code im PDF anbieten',t,'qr'),setFlag('QR-Code im PDF vorauswählen',t,'qrDefault')))
    ];
    return controls;
  }
  function permissionGroups(p,simple=false) {
    const list=el('ul');list.className='settings-list';
    for(const [index,entry] of p.permissions.entries()) {
      const move=step=>{[p.permissions[index],p.permissions[index+step]]=[p.permissions[index+step],entry];};
      const row=el('li');
      row.append(compactRow(entry.name,[
        icon('↑',entry.name+' nach oben',rerender(()=>move(-1)),index===0),
        icon('↓',entry.name+' nach unten',rerender(()=>move(1)),index===p.permissions.length-1),
        icon('✎',entry.name+(simple?' umbenennen':' bearbeiten'),rerender(()=>{
          if(simple)rename();else permissionEdit=permissionEdit===entry?null:entry;
        })),
        icon('×',entry.name+' löschen',rerender(()=>{
          if(!confirm('Berechtigung „'+entry.name+'“ löschen?'))return;
          for(const [key,values] of Object.entries(p.templates))p.templates[key]=values.filter(value=>value!==entry.name);
          allItems(p,item=>item.permissions=item.permissions.filter(value=>value!==entry.name));
          p.permissions=p.permissions.filter(value=>value!==entry);
          if(permissionEdit===entry)permissionEdit=null;
        }))
      ]));
      function rename() {
        const name=addText('Neue Bezeichnung',v=>p.permissions.some(value=>value.name===v));
        if(!name)return;
        for(const [key,values] of Object.entries(p.templates))p.templates[key]=values.map(v=>v===entry.name?name:v);
        allItems(p,item=>item.permissions=item.permissions.map(v=>v===entry.name?name:v));
        entry.name=name;
      }
      if(!simple&&permissionEdit===entry) {
        const edit=grid(select('Standort',pick(p.sites,'Alle Standorte'),entry.site,v=>entry.site=v),
          select('Schließsystem',pick(p.systems,'Alle Schließsysteme'),entry.system,v=>entry.system=v),
          button('Umbenennen',rerender(rename)));
        edit.className+=' permission-edit';row.append(edit);
      }
      list.append(row);
    }
    return [list,button('+ Gruppe',rerender(()=>{
      const name=addText('Bezeichnung der Berechtigungsgruppe',v=>p.permissions.some(entry=>entry.name===v));
      if(name)p.permissions.push({name,site:'',system:''});
    }))];
  }
  function permissions(p) {
    const list=Object.keys(p.templates);
    if(!list.includes(selectedTemplate)) selectedTemplate=list[0]??'';
    const name=selectedTemplate;
    function add(copy) {
      const next=addText('Vorlagenname',v=>Object.hasOwn(p.templates,v));
      if(next) {p.templates[next]=copy?[...p.templates[name]]:[];selectedTemplate=next;}
    }
    const templates=[select('Vorlage',pick(list),name,v=>{selectedTemplate=v;draw();}),button('+ Vorlage',rerender(()=>add(false)))];
    if(name) templates.push(group(button('Duplizieren',rerender(()=>add(true))),button('Umbenennen',rerender(()=>{
      const next=addText('Neuer Vorlagenname',v=>Object.hasOwn(p.templates,v));
      if(next) {p.templates[next]=p.templates[name];delete p.templates[name];selectedTemplate=next;
        for(const op of Object.values(p.operations))if(op.defaultPermission===name)op.defaultPermission=next;}
    })),button('Löschen',rerender(()=>{if(confirm('Vorlage „'+name+'“ löschen?')) {
        delete p.templates[name];
        for(const op of Object.values(p.operations))if(op.defaultPermission===name)op.defaultPermission='';
      }}))),
      multi(p.permissions.map(x=>[x.name,x.name]),p.templates[name],(v,add)=>p.templates[name]=updateList(p.templates[name],v,add)));
    return [details('Berechtigungsgruppen',...permissionGroups(p)),section('Berechtigungsvorlagen',...templates),
      ...(feature(p,'sets')?[sets(p)]:[])];
  }
  function sets(p) {
    const set=p.sets.find(s=>s.id===selectedSet);
    const controls=[select('Schlüsselbund / Set',[['','Bitte wählen'],...p.sets.map(s=>[s.id,s.name])],set?.id??'',v=>{selectedSet=v;draw();}),
      button('+ Set',rerender(()=>{
        const name=addText('Name des Sets',v=>p.sets.some(s=>s.name===v));
        if(name){const id=uuid();p.sets.push({id,name,items:[]});selectedSet=id;}
      }))];
    if(set) {
      controls.push(setName('Setname',set,'name',{max:120}),group(button('Duplizieren',rerender(()=>{
        const name=addText('Name der Kopie',v=>p.sets.some(s=>s.name===v));
        if(name){const copy={...clone(set),id:uuid(),name};p.sets.push(copy);selectedSet=copy.id;}
      })),button('Löschen',rerender(()=>{
        if(confirm('Set „'+set.name+'“ löschen?')) {
          p.sets=p.sets.filter(s=>s!==set);
          for(const op of Object.values(p.operations)) if(op.defaultSet===set.id) op.defaultSet='';
        }
      }))));
      set.items.forEach((item,index)=>{
        const types=p.types.map(t=>[t.id,t.name]);
        const itemType=p.types.find(type=>type.id===item.type);
        const systemOptions=systemsFor(p,itemType);
        const values=p.permissions.filter(perm=>permitted(perm,item)).map(x=>[x.name,x.name]);
        const clearInvalid=()=>{
          const removed=prunePermissions(p,item);
          if(removed.length)message='Nicht passende Berechtigungen wurden aus dem Set entfernt: '+removed.join(', ')+'.';
          draw();
        };
        controls.push(details('Gegenstand '+(index+1)+(item.label?' · '+item.label:''),
          grid(select('Gegenstandsart',types,item.type,v=>{const type=p.types.find(t=>t.id===v);item.type=v;item.typeName=type.name;item.system=matchingSystem(p,type,item.system);clearInvalid();}),
            setName('Bezeichnung',item,'label'),setName('Seriennummer',item,'serial',{max:400}),setName('Kennung',item,'identifier',{max:400}),
            select('Standort',pick(p.sites,'Kein Standort'),item.site,v=>{item.site=v;clearInvalid();}),
            select('Schließsystem',pick(systemOptions,'Kein Schließsystem'),systemOptions.includes(item.system)?item.system:'',v=>{item.system=v;clearInvalid();}),
            setName('Bemerkungen',item,'notes',{type:'textarea',max:5000}),
            select('Bewegung beim Tausch',[['issue','Ausgabe'],['return','Rückgabe']],item.movement==='return'?'return':'issue',v=>item.movement=v),
            select('QR-Code im PDF',[['none','Kein QR-Code'],['serial','Seriennummer'],['identifier','Kennung']],
              item.qr===true?'serial':item.qr||'none',v=>item.qr=v)),
          multi(values,item.permissions,(value,add)=>item.permissions=updateList(item.permissions,value,add)),
          button('Gegenstand entfernen',rerender(()=>set.items.splice(index,1)))));
      });
      controls.push(button('+ Gegenstand',rerender(()=>set.items.push(makeItem(p.types.find(t=>t.enabled)??p.types[0],'issue',p)))));
    }
    return section('Schlüsselbunde und Sets',...controls);
  }
  function operations(p) {
    const op=p.operations[selectedMode];
    return [select('Vorgangsart',Object.entries(MODES).map(([id,[label]])=>[id,label]),selectedMode,v=>{selectedMode=v;draw();}),
      grid(setName('Anzeigename',op,'name',{max:120}),setFlag('Aktiviert',op,'enabled'),
        field('Sortierreihenfolge',op.order,v=>op.order=Number(v),{type:'number'}),setName('PDF-Überschrift',op,'title'),
        ...(feature(p,'sets')?[select('Standard-Set',[['','Kein Set'],...p.sets.map(s=>[s.id,s.name])],op.defaultSet,v=>op.defaultSet=v)]:[]),
        select('Standard-Berechtigungsvorlage',pick(Object.keys(p.templates),'Keine Vorlage'),op.defaultPermission,v=>op.defaultPermission=v)),
      setName('Bestätigungstext',op,'confirmation',{type:'textarea',max:5000}),setName('Nutzungsbedingungen',op,'terms',{type:'textarea',max:5000}),
      details('Personenfelder',checkbox('Vor- und Nachname getrennt erfassen',!!op.splitNames,v=>op.splitNames=v),grid(...Object.entries(PERSON_FIELDS).filter(([k])=>k!=='name').map(([k,label])=>select(label,visibility,op.people[k],v=>op.people[k]=v)))),
      details('Vorgangsfelder',grid(...Object.entries(EXTRA_FIELDS).filter(([k])=>k!=='date').map(([k,label])=>select(label,visibility,op.fields[k],v=>op.fields[k]=v)))),
      details('Unterschriften',grid(...Object.keys(op.roles).map(role=>role==='person'||role==='giver'
        ?el('p',ROLE_LABELS[selectedMode][role]+' ist erforderlich.')
        :select(ROLE_LABELS[selectedMode][role],visibility,op.roles[role],v=>op.roles[role]=v))))];
  }
  function pdf(p) {
    return [setName('PDF-Dateinamensvorlage',p.pdf,'filename',{max:220}),
      el('p','Platzhalter: {name}, {vorname}, {nachname}, {vorgang}, {datum}, {gliederung}, {vorgangsnummer}, {personalnummer}, {arno-id}'),
      details('Vorgangs-QR-Code',
        select('Vorgangs-QR-Code',Object.entries(QR_MODES),qrPolicy(p).mode,value=>{
          p.pdf.qrPeople=qrPolicy(p).personal;
          p.pdf.qr=value;draw();
        }),
        el('p',QR_DESCRIPTIONS[qrPolicy(p).mode]),
        ...(qrPolicy(p).mode==='none'?[]:[checkbox('Personenfelder im Vorgangs-QR aufnehmen',qrPolicy(p).personal,value=>{
          if(value&&!confirm('Personenfelder im QR-Code können von Dritten gelesen und kopiert werden. Jetzt aktivieren?')) {draw();return;}
          if(p.pdf.qr==='personal')p.pdf.qr='standard';
          p.pdf.qrPeople=value;p.pdf.qrConsent=value;
        })]),el('p','Ein QR-Code ist kein Echtheitsnachweis. Kennungen, Bezeichnungen und Freitexte können personenbezogene Angaben enthalten.')),
      details('Sichtbarer PDF-Inhalt und Gegenstands-QR',grid(...Object.entries(pdfLabels).map(([key,name])=>setFlag(name,p.pdf,key))),
        el('p','Gegenstands-QR-Codes verwenden ausschließlich die ausgewählte Seriennummer oder Kennung. Keine Personendaten eintragen.')),
      ...(feature(p,'attachment')?[details('Datenschutz des eingebetteten JSON-Datensatzes',
        el('p','Standard: ausgeblendete optionale Angaben bleiben auch im Anhang aus. Sichtbare Namen und Signatur-Metadaten bleiben im Datensatz. Unterschriftsbilder stehen ausschließlich im sichtbaren PDF.'),
        checkbox('Erweiterter Anhang einschließlich ausgeblendeter Felder',!!p.pdf.attachmentDetails,value=>{
          if(value&&!confirm('Erweiterter Anhang kann ausgeblendete personenbezogene Daten und Freitexte enthalten. Aktivieren?')) {draw();return;}
          p.pdf.attachmentDetails=value;
        }))]:[]),
      details('Funktionen',grid(...Object.entries(switches)
        .filter(([key])=>(!key.startsWith('mobile')||key==='mobile'||p.features.mobile)&&(key!=='multipart'||qrPolicy(p).mode!=='none'))
        .map(([key,title])=>checkbox(title,feature(p,key),v=>{p.features[key]=v;draw();}))),
        el('p','Der Terminalschalter blendet Funktionen aus. Den PHP-Endpunkt bei Nichtgebrauch serverseitig entfernen oder sperren.')),
      details('Entwurfsdateien',el('p','Entwürfe können alle erfassten Formular- und Restbestandsdaten enthalten. Sie werden als lesbare JSON-Datei ohne Unterschriften exportiert.')),
      details('CSV-Spalten',el('p','Spaltenüberschriften frei zuordnen. Eine leere Überschrift lässt die Spalte aus.'),
        grid(...Object.entries(csvLabels).map(([key,name])=>setName(name,p.csv,key,{max:120}))))];
  }
  let importPreview=null;
  async function importSettings(file) {
    const raw=await readJSON(file,MAX_RECORD);
    let next;
    if(raw?.format==='keymanager-profile') {
      const p=clone(checkProfile(raw));
      p.id=uuid();next=clone(config);
      next.profiles.push(p);next.active=p.id;
      checkConfig(next);
    } else next=importConfig(raw);
    importPreview={next,changes:configDiff(config,next)};
    draw();
  }
  const quickTitles=['Gliederung und Ansprechpartner','Schließmedien und Schließsysteme','Dienstbereiche und Berechtigungen','Zusammenfassung und Abschluss'];
  function go(next,index=0) {
    wizard=next;tab=index;message='';messageError=false;scroll=0;draw(false);
    if(dialog.open)byId('settingsDialogTitle').focus({preventScroll:true});
  }
  function quickMedia(p) {
    const list=el('ul');list.className='settings-list setup-media';
    const types=[...p.types].sort((a,b)=>a.order-b.order);
    const applyOrder=()=>types.forEach((type,index)=>{type.order=index;});
    types.forEach((type,index)=>{
      const move=step=>{[types[index],types[index+step]]=[types[index+step],type];applyOrder();};
      const row=el('li');
      const edit=compactRow('',[
        icon('↑',type.name+' nach oben',rerender(()=>move(-1)),index===0),
        icon('↓',type.name+' nach unten',rerender(()=>move(1)),index===types.length-1),
        icon('✎',type.name+' umbenennen',rerender(()=>{
          const name=addText('Neuer Name für '+type.name,v=>p.types.some(t=>t.name===v));
          if(!name)return;
          type.name=name;allItems(p,item=>{if(item.type===type.id)item.typeName=name;});
        })),
        icon('×',type.name+' löschen',rerender(()=>{
          if(types.length===1||allSetsUseType(type.id)) {
            messageError=true;message='Mindestens eine Gegenstandsart wird benötigt. In Sets verwendete Arten zuerst aus den Sets entfernen.';
            return;
          }
          if(confirm('„'+type.name+'“ löschen?'))p.types=p.types.filter(t=>t!==type);
        }))
      ]);
      edit.firstChild.replaceChildren(checkbox(type.name,type.enabled,value=>type.enabled=value));
      const associations=details('Schließsysteme · '+type.name,systemAssignments(p,type));
      associations.open=quickSystems===type.id;
      associations.querySelector('summary').onclick=()=>quickSystems=associations.open?'':type.id;
      row.append(edit,associations);list.append(row);
    });
    function allSetsUseType(id) {return p.sets.some(set=>set.items.some(item=>item.type===id));}
    return [el('h3','Schließmedienarten'),list,button('+ Gegenstandsart',rerender(()=>{
      const name=addText('Bezeichnung der Gegenstandsart',v=>p.types.some(t=>t.name===v));
      if(name){applyOrder();p.types.push(makeType(name,types.length));}
    }))];
  }
  function quickContent(p) {
    if(tab===0)return organization(p);
    if(tab===1)return [...quickMedia(p),...catalog(p,['systems'])];
    if(tab===2)return [
      listEditor(p,'departments','Dienstbereiche',(from,to)=>{if(config.personal.dept===from)config.personal.dept=to;}),
      el('h3','Berechtigungsgruppen'),
      el('p','Dienstbereiche und Berechtigungen sind Auswahllisten für die Dokumentation. Es werden keine Zutrittsrechte vergeben.'),
      ...permissionGroups(p,true)
    ];
    return [
      el('p','Gliederung: '+p.name),el('p','Ansprechpartner: '+(p.contact||'offen')),
      el('p',p.sites.length+' Standorte · '+p.systems.length+' Schließsysteme · '+p.types.length+' Schließmedienarten'),
      el('p',p.departments.length+' Dienstbereiche · '+p.permissions.length+' Berechtigungsgruppen · '+Object.values(p.operations).filter(o=>o.enabled).length+' aktive Vorgangsarten'),
      el('p','Die Einrichtung wird lokal in diesem Browser gespeichert. Alle Einstellungen können später jederzeit geändert werden.')
    ];
  }
  function standardContent(p,personal) {
    return tab===0?organization(p):tab===1?catalog(p):tab===2?media(p):
      tab===3?[listEditor(p,'departments','Dienstbereiche',(from,to)=>{if(personal.dept===from) personal.dept=to;})]:
      tab===4?permissions(p):tab===5?operations(p):tab===6?[...pdf(p),...(!wizard&&pdfFolder?[section('PDF-Zielordner',...pdfFolder())]:[])]:tab===7?[
        el('p','Gliederung: '+p.name),el('p',p.sites.length+' Standorte · '+p.systems.length+' Schließsysteme · '+p.types.filter(t=>t.enabled).length+' aktive Gegenstandsarten'),
        el('p',p.departments.length+' Dienstbereiche · '+p.permissions.length+' Berechtigungsgruppen · '+p.sets.length+' Sets'),
        el('p','Die Einrichtung wird lokal in diesem Browser gespeichert.')
      ]:tab===8?[
        grid(setName('Ausgebende / annehmende Person',personal,'name'),setName('E-Mail-Empfänger',personal,'mail',{type:'email'}),
          select('Standard-Dienstbereich',pick(p.departments,'Keine Vorauswahl'),personal.dept,v=>personal.dept=v)),
        details('Angaben bei der nächsten Person übernehmen',grid(...Object.entries(SERIES_FIELDS).map(([key,label])=>
          checkbox(label,seriesChoices(personal)[key],v=>personal.series={...seriesChoices(personal),[key]:v}))),
          el('p','Berechtigungsfreitext und Bemerkungen werden nur nach Bestätigung als sachlich und personenfrei übernommen.'))
      ]:[
        el('p','Der Gesamtexport enthält persönliche Aussteller-Einstellungen. Profil-Exporte enthalten die gewählte Gliederung und deren Ansprechpartner.'),
        group(button('Alle Einstellungen exportieren',()=>{try{download(jsonBlob(checkConfig(config)),'KeyManager-Einstellungen.json');}catch(e){showMessage(e.message);}}),
          button('Aktives Profil exportieren',()=>{try{checkConfig(config);download(jsonBlob({format:'keymanager-profile',version:2,profile:p}),'KeyManager-Profil.json');}catch(e){showMessage(e.message);}})),
        fileField('Konfiguration oder Profil importieren','.json,application/json',importSettings),
        button('Einrichtungsassistent öffnen',()=>go('welcome')),
        button('Standardwerte wiederherstellen',async()=>{
          if(!await confirmCritical('Aktuelles Profil auf Standardwerte zurücksetzen?'))return;
          const replacement=makeProfile(p.name);
          config.profiles=config.profiles.map(v=>v===p?{...replacement,id:p.id}:v);tab=0;draw();
        })
      ];
  }
  function preview() {
    if(!importPreview)return null;
    const changes=importPreview.changes;
    const lists=Object.entries({added:'Neue Einträge',changed:'Geänderte Einträge',removed:'Entfernte Einträge'}).map(([key,title])=>{
      const list=el('ul');list.append(...changes[key].map(value=>el('li',value)));
      return details(title+' ('+changes[key].length+')',changes[key].length?list:el('p','Keine'));
    });
    const affected=[...new Set(Object.values(changes).flat().filter(path=>path.startsWith('Gliederung ')).map(path=>path.split(' › ')[0]))];
    return section('Importvorschau',el('p','Betroffene Gliederungsprofile: '+(affected.join(', ')||'keine Inhaltsänderungen')),
      ...lists,group(button('Vorgeschlagene Änderungen übernehmen',()=>{
        if(!confirm('Diese Vorschau übernehmen? Aufgeführte Änderungen und Löschungen werden beim Speichern wirksam.'))return;
        config=clone(importPreview.next);importPreview=null;messageError=false;message='Import geprüft. Zum Übernehmen speichern.';draw();
      },false),button('Import verwerfen',()=>{importPreview=null;draw();})));
  }
  function draw(restoreScroll=true) {
    if(restoreScroll)scroll=dialog.querySelector('.dialog-body')?.scrollTop??0;
    const p=active(),personal=config.personal;
    const navigation=[],actions=el('div');
    actions.className='setup-actions';
    let title,content;
    if(wizard==='welcome') {
      title='Einrichtungsassistent';
      const options=el('div');options.className='setup-options';
      if(serverSetup)options.append(button('Server einrichten',()=>{dialog.close();serverSetup();},false));
      options.append(button('Vorhandene Einstellungen lokal importieren',()=>go('import')),
        button('Lokal einrichten',()=>go('quick'),!serverSetup),
        button('Erweiterte Einrichtung',()=>go('extended')));
      content=[el('p','Für zentrale Einstellungen und KleverKey den Server einrichten. Projekte und PDFs lassen sich auch lokal verwenden.'),options];
      actions.append(button('Abbrechen',close));
    } else if(wizard==='import') {
      title='Vorhandene Einstellungen importieren';
      content=[el('p','Wählen Sie eine exportierte Einstellungs- oder Profildatei. Die Übernahme erfolgt erst nach der Vorschau und dem Speichern.'),
        fileField('Konfiguration oder Profil importieren','.json,application/json',importSettings)];
      const changes=preview();
      if(changes)content.push(changes);
      actions.append(button('Zurück',()=>go('welcome')),button('Speichern',saveSettings,false),button('Abbrechen',close));
      actions.children[1].disabled=message!=='Import geprüft. Zum Übernehmen speichern.';
    } else if(wizard) {
      const titles=wizard==='quick'?quickTitles:tabs;
      title=wizard==='quick'?'Schnelleinrichtung':'Erweiterte Einrichtung';
      const progress=el('div'),meter=el('progress');
      progress.className='setup-progress';meter.max=titles.length;meter.value=tab+1;
      meter.setAttribute('aria-label','Fortschritt der Einrichtung');
      progress.append(el('span','Schritt '+(tab+1)+' von '+titles.length),meter);
      const step=el('h3',titles[tab]);step.className='setup-step';
      navigation.push(step,progress);
      content=wizard==='quick'?quickContent(p):standardContent(p,personal);
      actions.append(button('Zurück',()=>go(tab===0?'welcome':wizard,Math.max(0,tab-1))),
        tab===titles.length-1?button('Einrichtung abschließen',saveSettings,false):button('Weiter',()=>{
          if(wizard==='quick'&&tab===1&&!p.types.some(type=>type.enabled)) {
            showMessage('Bitte mindestens eine Schließmedienart auswählen.');return;
          }
          go(wizard,tab+1);
        },false),
        button('Abbrechen',close));
    } else {
      title='Einstellungen';
      const names=[...tabs,'Persönlich','Import und Export','Schnittstellen',...(updates?['Updates & Wiederherstellung','Systeminformationen']:[])];
      const desktopNav=el('div');
      desktopNav.className='settings-tabs';
      const previousNav=dialog.querySelector('.settings-tabs');
      if(previousNav)animateTabs(desktopNav,previousNav);
      desktopNav.append(...names.map((name,i)=> {
        const entry=button(name,()=>go(null,i),i!==tab);
        entry.setAttribute('aria-pressed',String(i===tab));
        return entry;
      }));
      const mobileNav=select('',names.map((name,i)=>[String(i),name]),String(tab),i=>go(null,Number(i)));
      mobileNav.className='settings-picker';mobileNav.querySelector('select').setAttribute('aria-label','Einstellungsbereich');
      navigation.push(desktopNav,mobileNav);
      content=[section(names[tab],...(tab>=11&&updates?[updates({system:tab===12,changes:updateChanges})]:tab===10?[button('KleverKey – Schnittstellen verwalten',()=>{if(JSON.stringify(config)!==JSON.stringify(current)){showMessage('Bitte zuerst die Einstellungen speichern.');return;}dialog.close();interfaces?.();})]:standardContent(p,personal)))];
      if(importPreview&&tab===9)content.push(preview());
      if(tab<11)actions.append(button('Speichern',saveSettings,false));
      actions.append(button('Schließen',close));
    }
    if(message) {
      const status=el('p',message);status.className='dialog-message'+(messageError?' is-error':'');status.setAttribute('role',messageError?'alert':'status');
      navigation.push(status);
    }
    const body=dialogLayout(dialog,title,content,{navigation,actions:[actions],bodyClass:'settings-body'});
    body.scrollTop=scroll;
  }
  draw();
  if(!dialog.open) dialog.showModal();
}
