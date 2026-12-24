export const VERSION = '5.0.6';
export const APP_NAME = 'Malteser KeyManager';
export const CONFIG_KEY = 'malteser-keymanager:config:v4';
export const configKey = pathname => CONFIG_KEY+':beta5:'+pathname.slice(0,pathname.lastIndexOf('/')+1);
export const MAX_ITEMS = 500;
export const MAX_RECORD = 8 * 1024 * 1024;
export const LEGACY_ORG = 'Malteser Hilfsdienst e.V. · Stadtgliederung Saarbrücken';
export const USAGE = 'Empfangs- und Nutzungsbestätigung: Der Transponder ist sorgfältig aufzubewahren und darf nicht unbefugt weitergegeben werden. Verlust oder Defekt ist unverzüglich zu melden. Bei Wegfall der Berechtigung ist der Transponder zurückzugeben.';
const LEGACY_CONFIRMATIONS = {
  issue:'Der oben bezeichnete Transponder wurde ausgehändigt.',
  swap:'Die aufgeführten Altgegenstände wurden zurückgegeben; ein neuer Transponder wurde ausgehändigt. Abweichungen bitte vermerken.'
};
export const SPLIT_NAME_FIELDS={firstName:'Vorname',lastName:'Nachname'};
export const SERIES_FIELDS={issuer:'Aussteller',mode:'Vorgangsart',site:'Standort',system:'Schließsystem',
  departments:'Dienstbereiche',permissions:'Berechtigungen',permissionText:'Berechtigungsfreitext',
  types:'Gegenstandsarten',sets:'Schlüsselbundvorlage',notes:'Sachliche Bemerkungen und freie Bezeichnungen'};
const splitFeatureFallback={qrImport:'imports',pdfImport:'imports',draftImport:'drafts',draftExport:'drafts',
  hashCreate:'hash',hashVerify:'hash',mobileQR:'mobile',mobileNFC:'mobile',mobileSign:'mobile'};
export function feature(profile,key) {
  const values=profile.features;
  const parent=splitFeatureFallback[key];
  if(parent==='mobile'&&!values.mobile)return false;
  return values[key]??(parent?values[parent]:key!=='multipart');
}
export function seriesChoices(personal) {
  const legacy={issuer:true,mode:true,site:!!personal.carry,system:!!personal.carry,departments:!!personal.carry,
    permissions:!!personal.keep,types:!!(personal.carry||personal.keep),sets:!!personal.carry,notes:false,permissionText:!!personal.keep};
  return {...legacy,...personal.series};
}
export function qrPolicy(profile) {
  const {qr,qrPeople,qrConsent}=profile.pdf;
  return {mode:qr==='anonymous'||qr==='personal'?'standard':qr,personal:qrConsent&&(qrPeople??(qr==='personal'))};
}
export const PERSON_FIELDS = {name:'Name', employee:'Personalnummer', arno:'ARNO-ID', organization:'Organisation', company:'Firma', function:'Funktion', departments:'Dienstbereiche'};
export const ITEM_FIELDS = {label:'Bezeichnung', serial:'Seriennummer', identifier:'Kennung', system:'Schließsystem', site:'Standort', permissions:'Berechtigungen', condition:'Zustand', notes:'Bemerkungen', until:'Geplante Rückgabe'};
export const EXTRA_FIELDS = {notes:'Bemerkungen', reason:'Anlass / Grund', previousPermissions:'Bisherige Berechtigungen', blocked:'Sperrstatus', date:'Vorgangsdatum'};
export const MOVEMENTS = {issue:'Ausgabe', return:'Rückgabe', missing:'Nicht zurückgegeben', loss:'Verlust', change:'Berechtigungsänderung', confirm:'Bestandsbestätigung', transfer:'Übergabe'};
export const MODES = {
  issue:['Ausgabe',['issue'],'Die aufgeführten Schließmedien wurden ausgegeben.',['person','official']],
  return:['Rückgabe',['return','missing'],'Die als zurückgegeben gekennzeichneten Schließmedien wurden angenommen.',['person','official']],
  swap:['Tausch',['return','missing','issue'],'Die dokumentierten Ausgaben und tatsächlichen Rückgaben werden bestätigt.',['person','official']],
  loss:['Verlustmeldung',['loss'],'Der Verlust der aufgeführten Schließmedien wird gemeldet.',['person','official']],
  change:['Berechtigungsänderung',['change'],'Die aufgeführten Änderungen werden bestätigt.',['person','official']],
  confirm:['Bestandsbestätigung',['confirm'],'Ich bestätige den aufgeführten Bestand zum angegebenen Datum.',['person']],
  transfer:['Direkte Übergabe',['transfer'],'Die Übergabe der aufgeführten Schließmedien wird bestätigt.',['giver','person','official']]
};
export const CONDITIONS = ['In Ordnung','Beschädigt','Defekt','Nicht zurückgegeben','Sonstiges','Verloren'];
export const ROLE_LABELS = {
  issue:{person:'Empfangende Person',official:'Ausgebende Person'},
  return:{person:'Rückgebende Person',official:'Annehmende Person'},
  swap:{person:'Empfangende Person',official:'Ausgebende / annehmende Person'},
  loss:{person:'Meldende Person',official:'Annehmende Person'},
  change:{person:'Betroffene Person',official:'Verantwortliche Person'},
  confirm:{person:'Bestätigende Person'},
  transfer:{giver:'Abgebende Person', person:'Übernehmende Person',official:'Verantwortliche Person'}
};
export const FLAGS = ['hidden','optional','required'];
export const clone = value => JSON.parse(JSON.stringify(value));
export const uuid = () => Array.from(crypto.getRandomValues(new Uint8Array(12)), n => n.toString(16).padStart(2,'0')).join('');
export function today() {
  const d = new Date();
  return [d.getFullYear(), String(d.getMonth()+1).padStart(2,'0'), String(d.getDate()).padStart(2,'0')].join('-');
}
const forbiddenKeys = new Set(['constructor','prototype','__proto__']);
const safeText = (value, max = 300) => typeof value === 'string' && value.length <= max && !/[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]/.test(value);
const plain = value => !!value && typeof value === 'object' && !Array.isArray(value) && [Object.prototype, null].includes(Object.getPrototypeOf(value));
const all = (value, test, max = 120) => Array.isArray(value) && value.length <= max && value.every(test);
const list = (value, max = 120) => all(value, v => safeText(v) && !!v.trim(), max) && new Set(value).size === value.length;
const only = (value, keys) => plain(value) && Object.keys(value).every(key => keys.includes(key));
const choice = values => value => values.includes(value);
const bool = value => typeof value === 'boolean';
const integer = (value, min, max) => Number.isInteger(value) && value >= min && value <= max;
const key = value => safeText(value,80) && /^[a-z0-9][a-z0-9-]*$/.test(value) && !forbiddenKeys.has(value);
const namedKey = value => safeText(value,120) && !!value.trim() && !forbiddenKeys.has(value);
const exact = (value, shape) => only(value,Object.keys(shape)) && Object.entries(shape).every(([name,test]) => test(value[name]));
const text = max => value => safeText(value,max);
const longText = text(5000);
const serialText = value => safeText(value,400) && !/[\t\r\n]/.test(value);
const flags = (value, names) => exact(value,Object.fromEntries(names.map(name => [name,choice(FLAGS)])));
const defaultFlags = (names, optional = [], required = []) => Object.fromEntries(names.map(n => [n,required.includes(n)?'required':optional.includes(n)?'optional':'hidden']));
const optionalList = value => list(value,80);
const logo = value => value === '' || (safeText(value,680000) && /^data:image\/(?:png;base64,iVBORw0KGgo|jpeg;base64,\/9j\/)[A-Za-z0-9+/]*={0,2}$/.test(value));

export function makeType(name, order = 0) {
  return {id:uuid(), name, enabled:true, order, format:'text', allowed:'', min:0, max:80, without:false, defaultValue:'',
    scan:true, nfc:false, qr:true, qrDefault:false,
    fields:defaultFlags(Object.keys(ITEM_FIELDS),['label','serial','identifier','system','site','condition','notes','until','permissions'])};
}

export function makeProfile(name = 'Meine Gliederung', legacy = false) {
  const types = ['Schlüssel','Transponder','Chip','Zutrittskarte','Handsender','Sonstiges'].map((name,i) => ({
    ...makeType(name,i), id:['key','transponder','chip','card','remote','other'][i]
  }));
  Object.assign(types[1], {format:'kleverkey', nfc:true, qrDefault:true});
  types[1].fields.serial = 'required';
  Object.assign(types[2], {without:true, defaultValue:'ohne Nummer'});
  const operations = Object.fromEntries(Object.entries(MODES).map(([id,[label,,confirmation,roles]],order) => [id, {
    name:label, enabled:true, order, title:label, confirmation:legacy?(LEGACY_CONFIRMATIONS[id]??confirmation):confirmation, terms:['issue','swap'].includes(id)?(legacy?USAGE:'Schließmedien sorgfältig aufbewahren. Verlust oder Defekt unverzüglich melden. Bei Wegfall der Berechtigung die Schließmedien zurückgeben.'):'',
    people:defaultFlags(Object.keys(PERSON_FIELDS),['departments'],['name']),
    fields:defaultFlags(Object.keys(EXTRA_FIELDS),['notes','reason',...(id==='change'?['previousPermissions']:[]),...(id==='loss'?['blocked']:[])],['date']),
    roles:Object.fromEntries(roles.map(role => [role,id==='transfer'&&role==='official'?'optional':'required'])),
    defaultSet:'', defaultPermission:''
  }]));
  if (legacy) {
    for (const op of Object.values(operations)) op.people.departments = 'required';
    operations.swap.title = 'Schlüssel- und Transpondertausch';
  }
  const systemCatalog=[
    {id:'kleverkey',name:'KleverKey'},
    {id:'mechanical',name:'Mechanische Schließanlage'},
    {id:'electronic',name:'Elektronische Schließanlage'},
    {id:'other',name:'Sonstige Systeme'}
  ];
  if(!legacy) for(const [index,id] of ['mechanical','kleverkey','electronic','electronic'].entries()) {
    Object.assign(types[index],{systemIds:[id],defaultSystemId:id});
  }
  return {
    id:uuid(), name, contact:legacy?'Michael Dick':'', logo:'',
    sites:[], systems:systemCatalog.map(system=>system.name),...(!legacy?{systemCatalog}:{}),
    departments:legacy?['Aktive Einheit','Rettungswache','Demenz','Soziales Ehrenamt','Jugend','Ausbildung','Sonstiges']:['Aktive Einheit','Soziales Ehrenamt','Jugend','Ausbildung'],
    permissions:(legacy?['Admin','Ausbildungslager','Büro','Fahrzeuge','Gruppenführer','Halle 2','Helfer Grundzugang','Lager','Sonstiges']:['Helfer','Gruppenführer','Ausbilder','Lager','Fahrzeuge','Admin']).map(name=>({name,site:'',system:''})),
    templates:legacy?{Helfer:['Helfer Grundzugang'],Gruppenführer:['Helfer Grundzugang','Gruppenführer'],Ausbilder:['Helfer Grundzugang','Ausbildungslager'],Führungskräfte:['Helfer Grundzugang']}: {},
    types, operations, sets:[],
    pdf:{filename:'{nachname}_{vorname}_{vorgang}_{datum}.pdf', qr:'anonymous', qrConsent:false, contact:true, organization:true, people:true, notes:true, permissions:true, itemQR:true},
    features:{mobile:true,labels:true,drafts:true,csv:true,hash:true,ics:true,imports:true},
    csv:{type:'Gegenstandsart',label:'Bezeichnung',serial:'Seriennummer',employee:'Personalnummer',arno:'ARNO-ID',site:'Standort',system:'Schließsystem',notes:'Bemerkungen'}
  };
}
export function systemsFor(profile,type) {
  const assigned=type?.systemIds;
  return assigned?.length?profile.systems.filter(name=>profile.systemCatalog.some(system=>system.name===name&&assigned.includes(system.id))):profile.systems;
}
export function matchingSystem(profile,type,current) {
  const choices=systemsFor(profile,type);
  if(current&&choices.includes(current))return current;
  if(!type?.systemIds?.length)return '';
  if(choices.length===1)return choices[0];
  return profile.systemCatalog.find(system=>system.id===type.defaultSystemId)?.name??'';
}
export function systemMismatch(profile,type,item) {
  if(item.system&&!profile.systems.includes(item.system))return 'Schließsystem ist in der Gliederung unbekannt.';
  if(type?.systemIds?.length&&!systemsFor(profile,type).includes(item.system)) {
    return item.system?'Schließsystem ist dieser Gegenstandsart nicht zugeordnet.':'Bitte ein zugeordnetes Schließsystem auswählen.';
  }
  return '';
}
export function makeItem(type, movement, profile) {
  return {id:uuid(), type:type.id, typeName:type.name, movement, label:'',serial:type.defaultValue,identifier:'',system:profile?matchingSystem(profile,type,''):'',site:'',permissions:[],condition:'',notes:'',until:'',qr:type.qr&&type.qrDefault};
}
export function makeTransaction(profile, mode, personal = {}) {
  const operation = profile.operations[mode];
  const date = today();
  const officialName=operation.roles.official==='hidden'?'':(personal.name??profile.contact);
  return {
    id:'KM-'+date.replaceAll('-','')+'-'+uuid().toUpperCase(), mode, date, profileId:profile.id,
    organization:profile.name, contact:profile.contact, ref:'', people:Object.fromEntries(MODES[mode][3].map(role => [role,{
      name:role==='official'?officialName:'', employee:'',arno:'',organization:'',company:'',function:'',
      departments:role==='person' && personal.dept && profile.departments.includes(personal.dept)?[personal.dept]:[]
    }])),
    notes:'',reason:'',previousPermissions:'',blocked:'', confirmation:operation.confirmation,terms:operation.terms,
    items:[], stock:null, stockConfirmed:false,
    signers:Object.fromEntries(Object.keys(operation.roles).map(role => [role,{date,name:role==='official'?officialName:''}]))
  };
}

const itemShape = {id:key,type:key,typeName:text(300),movement:choice(Object.keys(MOVEMENTS)),
  label:text(300),serial:serialText,identifier:serialText,system:text(300),site:text(300),permissions:optionalList,condition:choice(['',...CONDITIONS]),notes:longText,until:v=>v===''||validDate(v),qr:v=>bool(v)||['none','serial','identifier'].includes(v)};
const optional=test=>v=>v===undefined||test(v);
const personShape = {firstName:optional(text(140)),lastName:optional(text(140)),...Object.fromEntries(Object.keys(PERSON_FIELDS).map(name=>[name,text(300)])),departments:optionalList};
const signerShape = {name:text(300),date:v=>v===''||validDate(v)};
const rolesShape = (value, test) => only(value,['person','giver','official']) && Object.values(value).every(test);
const typeShape = {id:key,name:v=>safeText(v,300)&&!!v.trim(),enabled:bool,order:v=>integer(v,0,10000),
  format:choice(['text','kleverkey','digits','hex']),allowed:serialText,min:v=>integer(v,0,400),max:v=>integer(v,1,400),
  without:bool,defaultValue:serialText,scan:bool,nfc:bool,qr:bool,qrDefault:bool,fields:v=>flags(v,Object.keys(ITEM_FIELDS)),
  systemIds:optional(v=>all(v,key)&&new Set(v).size===v.length),defaultSystemId:optional(v=>v===''||key(v)),
  labelPresets:optional(list),allowCustomLabel:optional(bool)};
const modeShape = {name:v=>safeText(v,120)&&!!v.trim(),enabled:bool,order:v=>integer(v,0,10000),title:v=>safeText(v,300)&&!!v.trim(),
  confirmation:longText,terms:longText,people:v=>flags(v,Object.keys(PERSON_FIELDS)),fields:v=>flags(v,Object.keys(EXTRA_FIELDS)),
  roles:v=>rolesShape(v,choice(FLAGS)),splitNames:optional(bool),defaultSet:v=>v===''||key(v),defaultPermission:text(120)};
const itemRecord = value => exact(value,itemShape);
const pdfFlags = ['contact','organization','people','notes','permissions','itemQR'];
const featureKeys = ['mobile','labels','drafts','csv','hash','ics','imports'];
const featureOptions={...Object.fromEntries(Object.keys(splitFeatureFallback).map(key=>[key,optional(bool)])),attachment:optional(bool),sets:optional(bool),multipart:optional(bool)};
const csvKeys = ['type','label','serial','employee','arno','site','system','notes'];
const setShape = {id:key,name:v=>safeText(v,120)&&!!v.trim(),items:v=>all(v,itemRecord,100)};
const kind = keys => Object.fromEntries(keys.map(k=>[k,bool]));
const profileShape = {id:key,name:v=>safeText(v,300)&&!!v.trim(),contact:text(300),logo,sites:list,systems:list,departments:list,
  systemCatalog:optional(v=>all(v,entry=>exact(entry,{id:key,name:v=>safeText(v,300)&&!!v.trim()}))),
  permissions:v=>all(v,p=>exact(p,{name:namedKey,site:text(300),system:text(300)})),
  templates:v=>plain(v)&&Object.keys(v).length<=120&&Object.entries(v).every(([k,r])=>namedKey(k)&&optionalList(r)),
  types:v=>all(v,t=>exact(t,typeShape)),
  operations:v=>exact(v,Object.fromEntries(Object.keys(MODES).map(name=>[name,o=>exact(o,modeShape)]))),
  sets:v=>all(v,s=>exact(s,setShape),100),
  pdf:v=>exact(v,{...kind(pdfFlags),filename:v=>safeText(v,220)&&!!v.trim(),qr:choice(['none','anonymous','personal','compact','standard','full']),qrConsent:bool,qrPeople:optional(bool),attachmentDetails:optional(bool)}),
  features:v=>exact(v,{...kind(featureKeys),...featureOptions}),csv:v=>exact(v,Object.fromEntries(csvKeys.map(k=>[k,text(120)])))};
const unique = (values, name) => new Set(values.map(v=>v[name])).size === values.length;
const isProfile = v => exact(v,profileShape) && unique(v.types,'id') && unique(v.types,'name') && unique(v.permissions,'name') && unique(v.sets,'id')
  && v.types.some(t=>t.enabled) && v.types.every(t=>t.min<=t.max && !(t.fields.serial==='hidden'&&t.qrDefault) && (!t.defaultValue||!serialError(t.defaultValue,t)))
  && v.types.every(type=>type.fields.label!=='required'||type.allowCustomLabel!==false||type.labelPresets?.length)
  && (!v.systemCatalog||(unique(v.systemCatalog,'id')&&unique(v.systemCatalog,'name')&&v.systemCatalog.every(system=>v.systems.includes(system.name))))
  && v.types.every(type=>(type.systemIds??[]).every(id=>v.systemCatalog?.some(system=>system.id===id))
    && (!type.defaultSystemId||type.systemIds?.includes(type.defaultSystemId)))
  && v.permissions.every(p=>(!p.site||v.sites.includes(p.site))&&(!p.system||v.systems.includes(p.system)))
  && Object.values(v.templates).every(r=>r.every(n=>v.permissions.some(p=>p.name===n)))
  && v.sets.every(s=>s.items.every(i=>v.types.some(t=>t.id===i.type))&&unique(s.items,'id'))
  && Object.values(v.operations).some(o=>o.enabled)
  && Object.entries(v.operations).every(([id,o])=>Object.keys(o.roles).length===MODES[id][3].length&&MODES[id][3].every(role=>Object.hasOwn(o.roles,role))
    && o.roles.person==='required' && (id!=='transfer'||o.roles.giver==='required') && o.people.name==='required' && o.fields.date==='required'
    && (!o.defaultSet||v.sets.some(s=>s.id===o.defaultSet))&&(!o.defaultPermission||Object.hasOwn(v.templates,o.defaultPermission)))
  && ((v.pdf.qr!=='personal'&&!v.pdf.qrPeople)||v.pdf.qrConsent);
const personalShape = {name:text(300),dept:text(300),mail:v=>safeText(v,300)&&(!v||/^[^\s@<>]+@[^\s@<>]+$/.test(v)),keep:bool,carry:bool,series:optional(v=>exact(v,kind(Object.keys(SERIES_FIELDS))))};
export function checkConfig(v) {
  if (!exact(v,{format:choice(['keymanager-settings']),version:choice([2]),active:key,personal:v=>exact(v,personalShape),profiles:v=>all(v,isProfile,30)})
    || !unique(v.profiles,'id') || !v.profiles.some(p=>p.id===v.active)) throw Error('Einstellungen sind ungültig. Bitte Pflichtfelder, eindeutige Namen, Standardwerte und Zuordnungen prüfen.');
  return v;
}
export function checkProfile(v) {
  if (!exact(v,{format:choice(['keymanager-profile']),version:choice([2]),profile:isProfile})) throw Error('Ungültiges Gliederungsprofil.');
  return v.profile;
}
export function migrate(organization, personal, legacy = !!organization || !!personal) {
  const p = makeProfile(legacy?LEGACY_ORG:'Meine Gliederung',legacy);
  const old = organization ?? {};
  for (const prop of ['name','contact','logo','departments']) if (Object.hasOwn(old,prop)) p[prop]=old[prop];
  if (!p.name.trim()) p.name = LEGACY_ORG;
  if (old.permissions) p.permissions = old.permissions.map(name=>({name,site:'',system:''}));
  if (old.profiles) p.templates = clone(old.profiles);
  else if(old.permissions) p.templates = {};
  const s = personal ?? {};
  return checkConfig({format:'keymanager-settings',version:2,active:p.id,profiles:[p],
    personal:{name:s.name??p.contact,dept:s.dept??'',mail:s.mail??'',keep:!!s.keep,carry:false}});
}
export function transactionConfirmation(tx) {
  const historical=LEGACY_CONFIRMATIONS[tx.mode];
  if(tx.confirmation!==historical||!tx.items.length)return tx.confirmation;
  const issued=tx.items.filter(item=>item.movement==='issue');
  const matches=issued.length===1&&issued[0].type==='transponder'&&
    (tx.mode!=='swap'||tx.items.filter(item=>item.movement!=='issue').every(item=>
      movementOf(item)==='return'&&['key','chip'].includes(item.type)));
  return matches?historical:MODES[tx.mode][2];
}

export function loadConfig(storage,storageKey=CONFIG_KEY,legacy=false) {
  const current=storage.getItem(storageKey);
  if(current!==null)return {config:checkConfig(JSON.parse(current)),setup:false};
  const previousKey=storageKey.startsWith(CONFIG_KEY+':beta5:')?CONFIG_KEY+':'+storageKey.slice((CONFIG_KEY+':beta5:').length):null;
  if(previousKey) {
    const previous=storage.getItem(previousKey);
    if(previous!==null)return {config:importConfig(JSON.parse(previous)),setup:false,migrated:true,source:'4.x'};
  }
  if(legacy) {
    const organization=storage.getItem('km-org'),personal=storage.getItem('malteser-settings-v23');
    if(organization!==null||personal!==null) {
      const org=JSON.parse(organization??'{}'),settings=JSON.parse(personal??'{}');
      if(!plain(org)||!plain(settings))throw Error('Einstellungen aus Version 3.0 sind ungültig.');
      return {config:migrate(org,settings,true),setup:false,migrated:true,source:'3.0'};
    }
  }
  return {config:migrate(null,null,false),setup:true};
}
export function importConfig(value) {
  if (value?.format==='keymanager-settings'&&value.version===1&&plain(value.organization)&&plain(value.personal)) return migrate(value.organization,value.personal,true);
  return checkConfig(value);
}
export function validDate(value) {
  if (!safeText(value,10)||!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const d = new Date(value);
  return !Number.isNaN(+d)&&d.toISOString().slice(0,10)===value;
}
export const isTransactionId = value => safeText(value,48)&&/^KM-\d{8}-[A-F0-9]{16,24}$/.test(value);
export const isCapabilityCode = value => typeof value==='string'&&/(?:#|%23)(?:terminal4(?:once)?|unterschrift)(?:=|%3d)/i.test(value);
export function kleverKey(raw, approve = () => false) {
  if (!serialText(raw)) throw Error('Ungültige UID.');
  let value = raw.trim();
  if (/^https?:/i.test(value)) {
    const url = new URL(value);
    if (url.origin!=='https://portal.kleverkey.com'||url.pathname!=='/akk'||url.username||url.password||url.hash||url.searchParams.getAll('uid').length!==1) throw Error('Kein KleverKey-QR-Code.');
    value=url.searchParams.get('uid')||'';
  }
  value=value.replace(/[:\s-]/g,'').toUpperCase();
  if (/^[0-9A-F]{14}$/.test(value)) {
    if (!approve()) throw Error('UID wurde nicht übernommen.');
    value+='00';
  }
  if (!/^[0-9A-F]{16}$/.test(value)) throw Error('KleverKey erwartet 16 Hex-Zeichen.');
  return value;
}
export const isUnnumbered = value => value.trim().toLowerCase()==='ohne nummer';
export function serialError(value,type) {
  if(isCapabilityCode(value))return 'Kopplungs- und Unterschriftslinks sind keine Seriennummern.';
  if (value.startsWith('KM4:')) return 'Das Präfix KM4: ist für Vorgangscodes reserviert.';
  if (!value.trim()) return type.fields.serial==='required'?'Seriennummer fehlt.':'';
  if (isUnnumbered(value)) return type.without?'':'„Ohne Nummer“ ist nicht zugelassen.';
  const formats = {kleverkey:/^[0-9A-Fa-f]{16}$/,hex:/^[0-9A-Fa-f]+$/,digits:/^\d+$/};
  if (value.length < type.min || value.length > type.max) return 'Länge der Seriennummer ist ungültig.';
  if (formats[type.format]&&!formats[type.format].test(value)) return type.format==='kleverkey'?'KleverKey erwartet 16 Hex-Zeichen.':'Ungültiges Seriennummernformat.';
  if (type.allowed&&Array.from(value).some(ch=>!type.allowed.includes(ch))) return 'Seriennummer enthält nicht erlaubte Zeichen.';
  return '';
}
export function movementOf(item) {
  return item.movement==='return'&&item.condition==='Nicht zurückgegeben'?'missing':item.movement;
}
export function validateTransaction(tx,profile, signed = new Set(), requireSignatures = true, permissionCheck = permissionAllowed) {
  const errors=[], warnings=[], fields=[], fieldMessages={};
  const fail=(message,...paths)=>{errors.push(message);fields.push(...paths);for(const path of paths)fieldMessages[path]??=message;};
  const op=profile.operations[tx.mode];
  if (!op?.enabled || tx.profileId!==profile.id) errors.push('Vorgangsart oder Gliederung stimmt nicht mit den Einstellungen überein.');
  if (!op) return {errors,warnings,fields,fieldMessages};
  if (!validDate(tx.date)) fail('Gültiges Vorgangsdatum eingeben.','tx.date');
  if (!tx.confirmation.trim()) errors.push('Bestätigungstext fehlt.');
  for (const [field,status] of Object.entries(op.fields)) {
    if (status==='required'&&!tx[field]?.trim()) fail(EXTRA_FIELDS[field]+' ist erforderlich.','tx.'+field);
  }
  for (const [role,status] of Object.entries(op.roles)) {
    const person=tx.people[role], signer=tx.signers[role];
    if (role==='official'&&!person.name.trim()&&status!=='required'&&!signed.has(role)) continue;
    if (role!=='official') for (const [field,rule] of Object.entries(op.people)) {
      if (rule==='required'&&!(Array.isArray(person[field])?person[field].length:person[field]?.trim())) fail(ROLE_LABELS[tx.mode][role]+' – '+PERSON_FIELDS[field]+' fehlt.','people.'+role+'.'+field);
      if (field==='departments'&&person[field].includes('Sonstiges')) fail(ROLE_LABELS[tx.mode][role]+' – „Sonstiges“ beim Dienstbereich erläutern.','people.'+role+'.departments');
    }
    if (status==='required'||signed.has(role)||(role==='official'&&status==='optional'&&person.name.trim())) {
      if (!signer?.name.trim())fail(ROLE_LABELS[tx.mode][role]+' – Name zur Unterschrift fehlt.','signers.'+role+'.name');
      if (!validDate(signer?.date))fail(ROLE_LABELS[tx.mode][role]+' – Gültiges Unterschriftsdatum eingeben.','signers.'+role+'.date');
      if (requireSignatures&&!signed.has(role)) fail(ROLE_LABELS[tx.mode][role]+' – Unterschrift fehlt.','signers.'+role+'.ink');
    }
  }
  if (!tx.items.length||tx.items.length>MAX_ITEMS) fail('Mindestens ein Schließmedium erfassen (höchstens '+MAX_ITEMS+' je Dokument).','items.add');
  if (tx.mode==='swap'&&(!tx.items.some(i=>i.movement==='issue')||!tx.items.some(i=>['return','missing'].includes(i.movement)))) errors.push('Beim Tausch Ausgabe und Rückgabeseite erfassen.');
  if (tx.mode==='transfer'&&tx.people.person.name.trim()&&tx.people.person.name.trim()===tx.people.giver.name.trim()) warnings.push('Abgebende und übernehmende Person haben denselben Namen.');
  const identities=new Map();
  tx.items.forEach((item,index)=>{
    const path=field=>'items.'+item.id+'.'+field;
    const prefix='Gegenstand '+(index+1)+' – ';
    const type=profile.types.find(t=>t.id===item.type&&t.enabled);
    if (!itemRecord(item)) errors.push(prefix+'Feldwerte oder Längen prüfen.');
    if (!type) {errors.push(prefix+'Gegenstandsart nicht verfügbar.');return;}
    if (!MODES[tx.mode][1].includes(item.movement)) errors.push(prefix+'Bewegung passt nicht zum Vorgang.');
    if (item.condition==='Nicht zurückgegeben'&&!['return','missing'].includes(item.movement)) errors.push(prefix+'Rückgabestatus passt nicht zur Bewegung.');
    if (type.fields.serial!=='hidden') {
      const problem=serialError(item.serial,type);
      if (problem) fail(prefix+problem,path('serial'));
    }
    for (const [field,rule] of Object.entries(type.fields)) {
      if (field==='serial'||rule!=='required') continue;
      if (!(Array.isArray(item[field])?item[field].length:item[field]?.trim())) fail(prefix+ITEM_FIELDS[field]+' fehlt.',path(field));
    }
    if (item.until&&(!validDate(item.until)||item.until<tx.date)) fail(prefix+'Geplante Rückgabe liegt vor dem Vorgangsdatum oder ist ungültig.',path('until'));
    if (item.site&&!profile.sites.includes(item.site)) fail(prefix+'Standort ist in der Gliederung unbekannt.',path('site'));
    const mismatch=systemMismatch(profile,type,item);
    if(mismatch)fail(prefix+mismatch,path('system'));
    if (isCapabilityCode(item.identifier)||isCapabilityCode(item.serial)) errors.push(prefix+'Kopplungs- und Unterschriftslinks dürfen nicht in ein Protokoll übernommen werden.');
    if (item.identifier.startsWith('KM4:')) errors.push(prefix+'Das Präfix KM4: ist für Vorgangscodes reserviert.');
    if (profile.pdf.itemQR&&type.qr&&itemQRMode(item)!=='none'&&!itemQRValue(item)) errors.push(prefix+'QR-Code benötigt eine Kennung oder Seriennummer.');
    for (const permission of item.permissions) {
      if (permissionCheck===permissionAllowed && (permission==='Sonstiges'||permission.startsWith('Sonstiges: ')&&!/^Sonstiges: \S/.test(permission))) errors.push(prefix+'„Sonstiges“ bei den Berechtigungen erläutern.');
      else if (!permissionCheck(profile,item,permission)) errors.push(prefix+'Unbekannte oder nicht passende Berechtigung '+permission+'.');
    }
    const identity=identityOf(item,type);
    if (identity) {
      if (identities.has(identity)) errors.push(prefix+'Doppelte Seriennummer oder Kennung (auch Gegenstand '+identities.get(identity)+').');
      else identities.set(identity,index+1);
    }
  });
  return {errors:[...new Set(errors)],warnings,fields:[...new Set(fields)],fieldMessages};
}
export const permitted = (p,item) => (!p.site||p.site===item.site)&&(!p.system||p.system===item.system);
export function permissionAllowed(profile,item,value) {
  const name=value.startsWith('Sonstiges: ')?'Sonstiges':value;
  return profile.permissions.some(group=>group.name===name&&permitted(group,item));
}
export function prunePermissions(profile,item) {
  const removed=item.permissions.filter(value=>!permissionAllowed(profile,item,value));
  if(removed.length)item.permissions=item.permissions.filter(value=>!removed.includes(value));
  return removed;
}
export function itemQRMode(item) {
  return item.qr===true?(item.serial.trim()&&!isUnnumbered(item.serial)||!item.identifier.trim()?'serial':'identifier'):item.qr||'none';
}
export function itemQRValue(item) {
  const mode=itemQRMode(item);
  if(mode==='identifier')return item.identifier.trim()?item.identifier:'';
  if(mode==='serial')return item.serial.trim()&&!isUnnumbered(item.serial)?item.serial:'';
  return '';
}
export function qrValue(item) {
  const serial = item.serial;
  return serial.trim()&&!isUnnumbered(serial)?serial:item.identifier.trim()?item.identifier:'';
}
export function identityOf(item,type) {
  const value = qrValue(item);
  if (!value) return '';
  const scope = item.system || item.type;
  return JSON.stringify([scope,['kleverkey','hex'].includes(type?.format)?value.toUpperCase():value]);
}
const distinctItems = value => all(value,itemRecord,MAX_ITEMS)&&unique(value,'id');
export function documentRecord(tx) {
  return checkRecord({format:'keymanager-transaction',version:1,id:tx.id,mode:tx.mode,date:tx.date,organization:tx.organization,contact:tx.contact,
    ref:tx.ref,people:clone(tx.people),notes:tx.notes,reason:tx.reason,previousPermissions:tx.previousPermissions,blocked:tx.blocked,
    confirmation:transactionConfirmation(tx),terms:tx.terms,signers:clone(tx.signers),
    movements:tx.items.map(item => ({...clone(item),movement:movementOf(item)})),
    stock:tx.stockConfirmed ? clone(tx.stock) : null, reduced:false});
}
const reissueShape={supplement:longText,source:value=>value===null||exact(value,{
  mode:text(300),date:text(300),dateLabel:text(80),reference:text(300),roleMode:text(40),replaced:serialText
})};

export function checkRecord(v) {
  if (v?.version!==1) throw Error('Nicht unterstützte Vorgangsdatenversion.');
  const historical=v.reissue!==undefined;
  const items=historical?value=>all(value,item=>exact(item,{
    ...itemShape,type:text(80),movement:text(80),condition:text(300),until:text(300)
  }),MAX_ITEMS)&&unique(value,'id'):distinctItems;
  const recordShape={format:choice(['keymanager-transaction']),version:choice([1]),id:historical?text(300):isTransactionId,
    mode:choice(Object.keys(MODES)),date:historical?x=>x===''||validDate(x):validDate,
    organization:text(300),contact:text(300),ref:historical?text(300):x=>x===''||isTransactionId(x),
    people:x=>rolesShape(x,p=>exact(p,personShape)),notes:longText,reason:longText,previousPermissions:longText,blocked:text(300),
    confirmation:longText,terms:longText,signers:x=>rolesShape(x,s=>exact(s,signerShape)),movements:items,
    stock:x=>x===null||items(x),reduced:bool,reissue:optional(x=>exact(x,reissueShape))};
  if (!exact(v,recordShape)||(!historical&&(v.ref===v.id||!v.movements.length||
    v.movements.some(i=>!MODES[v.mode][1].includes(i.movement)||movementOf(i)!==i.movement)))||
    v.stock?.some(i=>i.movement!=='confirm')) throw Error('Ungültige Vorgangsdaten oder Bewegungen.');
  return v;
}
export function checkDraft(v) {
  const shape={id:isTransactionId,mode:choice(Object.keys(MODES)),date:validDate,profileId:key,organization:text(300),contact:text(300),
    ref:x=>x===''||isTransactionId(x),people:x=>rolesShape(x,p=>exact(p,personShape)),notes:longText,reason:longText,previousPermissions:longText,
    blocked:text(300),confirmation:longText,terms:longText,items:distinctItems,stock:x=>x===null||distinctItems(x),stockConfirmed:bool,signers:x=>rolesShape(x,s=>exact(s,signerShape)),
    stockBasis:optional(x=>x===null||exact(x,{candidates:distinctItems,selected:v=>all(v,key,MAX_ITEMS)&&new Set(v).size===v.length}))};
  if (!exact(v,{format:choice(['keymanager-draft']),version:choice([1]),tx:x=>exact(x,shape)})||v.tx.id===v.tx.ref||
    Object.keys(v.tx.people).length!==MODES[v.tx.mode][3].length||MODES[v.tx.mode][3].some(role=>!v.tx.people[role]||!v.tx.signers[role])
    ||v.tx.items.some(i=>!MODES[v.tx.mode][1].includes(i.movement))||v.tx.stock?.some(i=>i.movement!=='confirm')||
    (v.tx.stockBasis&&(!v.tx.ref||v.tx.stockBasis.selected.some(id=>!v.tx.stockBasis.candidates.some(i=>i.id===id))))) throw Error('Ungültiger oder nicht unterstützter Entwurf.');
  return v.tx;
}
export function importCandidates(record, useStock) {
  if (useStock) return record.stock ?? [];
  return record.movements.filter(item=>['issue','transfer','change','confirm','missing'].includes(item.movement));
}
export function remainingStock(candidates,selected,items,mode) {
  const returned=new Set(items.filter(i=>['return','issue','transfer','loss'].includes(movementOf(i))).map(i=>i.id));
  const remaining=candidates.filter(i=>!selected.has(i.id)||!returned.has(i.id));
  if (mode==='swap') remaining.push(...items.filter(i=>i.movement==='issue'));
  return remaining.map(i=>({...clone(i),movement:'confirm'}));
}

export function attachmentRecord(record,profile) {
  const next=clone(record);
  if(profile.pdf.attachmentDetails)return next;
  const options=profile.pdf,op=profile.operations[next.mode];
  if(!options.contact)next.contact='';
  if(!options.organization)next.organization='';
  if(next.reissue&&!options.notes)next.reissue.supplement='';
  for(const person of Object.values(next.people)) {
    for(const field of [...Object.keys(PERSON_FIELDS),...Object.keys(SPLIT_NAME_FIELDS)]) {
      if(field==='name')continue;
      if((!options.people&&op.people[field]!=='required')||op.people[field]==='hidden'||
        (Object.hasOwn(SPLIT_NAME_FIELDS,field)&&!op.splitNames)) {
        if(field==='departments')person[field]=[];
        else if(Object.hasOwn(person,field))person[field]='';
      }
    }
  }
  for(const field of ['notes','reason','previousPermissions','blocked']) {
    if(op.fields[field]==='hidden'||(field==='notes'&&!options.notes&&op.fields[field]!=='required'))next[field]='';
  }
  for(const item of [...next.movements,...(next.stock??[])]) {
    const type=profile.types.find(candidate=>candidate.id===item.type);
    for(const field of Object.keys(ITEM_FIELDS)) {
      const rule=type?.fields[field];
      if(rule==='hidden'||(rule!=='required'&&((field==='notes'&&!options.notes)||(field==='permissions'&&!options.permissions)))) {
        item[field]=field==='permissions'?[]:'';
      }
    }
    if(!options.itemQR||!itemQRValue(item))item.qr=false;
  }
  return checkRecord(next);
}

export function configDiff(current,next) {
  const result={added:[],changed:[],removed:[]};
  const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
  function compare(a,b,path='',depth=0) {
    if(same(a,b))return;
    if(a===undefined) {result.added.push(path);return;}
    if(b===undefined) {result.removed.push(path);return;}
    if(a&&b&&plain(a)&&plain(b)&&depth<5) {
      for(const key of new Set([...Object.keys(a),...Object.keys(b)]))compare(a[key],b[key],path+' › '+key,depth+1);
    } else if(Array.isArray(a)&&Array.isArray(b)&&depth<5) {
      const keyOf=entry=>typeof entry==='string'?entry:entry?.id??entry?.name;
      if([...a,...b].every(entry=>typeof keyOf(entry)==='string')) {
        const previous=new Map(a.map(entry=>[keyOf(entry),entry])),incoming=new Map(b.map(entry=>[keyOf(entry),entry]));
        for(const key of new Set([...previous.keys(),...incoming.keys()]))compare(previous.get(key),incoming.get(key),path+' › '+key,depth+1);
        if(previous.size===incoming.size&&[...previous.keys()].every(key=>incoming.has(key))&&
          [...previous.keys()].some((key,index)=>keyOf(b[index])!==key))result.changed.push(path+' › Reihenfolge');
      } else result.changed.push(path);
    } else result.changed.push(path);
  }
  const old=new Map(current.profiles.map(p=>[p.id,p]));
  const incoming=new Map(next.profiles.map(p=>[p.id,p]));
  for(const id of new Set([...old.keys(),...incoming.keys()])) {
    const a=old.get(id),b=incoming.get(id);
    compare(a,b,'Gliederung '+(b??a).name+' ('+id+')');
  }
  compare(current.personal,next.personal,'Persönliche Einstellungen');
  if(current.active!==next.active)result.changed.push('Aktives Gliederungsprofil');
  return result;
}
