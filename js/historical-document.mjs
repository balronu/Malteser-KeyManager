import {EXTRA_FIELDS,ITEM_FIELDS,MAX_ITEMS,MODES,MOVEMENTS,PERSON_FIELDS,ROLE_LABELS,SPLIT_NAME_FIELDS,validDate} from './model-core.mjs';
import {button,details,el,field,grid,section,select,printDate} from './ui.mjs';

const text=value=>typeof value==='string'?value:'';
const first=(...values)=>values.map(text).find(value=>value.trim())??'';
const list=value=>Array.isArray(value)?value.filter(entry=>typeof entry==='string'):text(value).split(';').map(entry=>entry.trim()).filter(Boolean);
const storedDate=value=>text(value).slice(0,10);
const personFields={name:PERSON_FIELDS.name,...SPLIT_NAME_FIELDS,...PERSON_FIELDS};
const historicMoves={before:'Vor der Bestandskorrektur',after:'Nach der Bestandskorrektur',correction:'Bestandskorrekturen'};
const modeAliases={ausgabe:'issue',rückgabe:'return',rueckgabe:'return',tausch:'swap',verlust:'loss',verlustmeldung:'loss',weitergabe:'transfer'};
const has=(object,key)=>Object.hasOwn(object,key);
const asMode=value=>{
  const alias=text(value).toLocaleLowerCase('de');
  return has(MODES,value)?value:has(modeAliases,alias)?modeAliases[alias]:undefined;
};

export function historicalRoleLabel(mode,role) {
  return ROLE_LABELS[mode]?.[role]??({person:'Beteiligte Person',giver:'Abgebende Person',official:'Ausstellende Person'})[role];
}

function person(value,fallbackName) {
  const values=Object.fromEntries(Object.keys(personFields).map(key=>[key,text(value?.[key])]));
  values.name=first(typeof value==='string'?value:value?.name,[values.firstName,values.lastName].filter(Boolean).join(' '),fallbackName);
  values.departments=list(value?.departments);
  return values;
}

function medium(value,movement) {
  const fields=Object.fromEntries(Object.keys(ITEM_FIELDS).map(key=>[key,text(value?.[key])]));
  fields.serial=first(value?.serial,value?.serialNumber);
  fields.label=first(value?.label,value?.designation);
  fields.permissions=list(value?.permissions??value?.groups);
  return {...fields,id:text(value?.id),type:text(value?.type),typeName:first(value?.typeName,value?.type),
    movement:movement??first(value?.movement),qr:value?.qr};
}

export function reconstructHistoricalDocument(row,organization) {
  const movements=Array.isArray(row.movements)?row.movements:Array.isArray(row.items)?row.items:[];
  let mode=asMode(row.mode);
  if(!mode){
    const distinct=new Set(movements.map(item=>item?.movement));
    if(distinct.has('issue')&&(distinct.has('return')||distinct.has('missing')))mode='swap';
    else if(distinct.size===1&&has(MODES,[...distinct][0]))mode=[...distinct][0];
  }
  const normalizedMode=mode??'issue';
  const legacyPeople={person:row.person??row.recipient,official:row.official??row.issuer,giver:row.giver};
  const roles=[...MODES[normalizedMode][3]];
  for(const role of ['giver','official']){
    if(!roles.includes(role)&&first(person(row.people?.[role]).name,person(legacyPeople[role]).name,row.signers?.[role]?.name))roles.push(role);
  }
  const people=Object.fromEntries(roles.map(role=>{
    const legacy=person(legacyPeople[role]);
    const snapshot=person(row.people?.[role],first(legacy.name,row.signers?.[role]?.name));
    for(const key of Object.keys(legacy))if(key==='departments'?!snapshot[key].length:!snapshot[key])snapshot[key]=legacy[key];
    return [role,snapshot];
  }));
  const fields=Object.fromEntries(Object.keys(EXTRA_FIELDS).filter(key=>key!=='date').map(key=>[key,text(row[key])]));
  const archived=text(row.id).startsWith('ARCH-');
  const archiveDate=archived?text(row.date):'';
  const originalDate=storedDate(archived?row.originalDate:row.date);
  const items=movements.map(value=>medium(value,
    first(value?.movement,mode&&MODES[mode][1].length===1?MODES[mode][1][0]:'')));
  const before=row.before&&row.mode==='correction' ? [medium(row.before,'before')] : [];
  const after=row.after&&row.mode==='correction' ? [medium(row.after,'after')] : [];
  const stock=Array.isArray(row.stock)?row.stock.map(value=>medium(value,'confirm')):null;
  const replaced=row.kleverkey?.intent?.old?.implicit?text(row.kleverkey.intent.old.serial):'';
  return {record:{...fields,id:text(archived?row.originalId:row.id),mode:normalizedMode,date:validDate(originalDate)?originalDate:'',
    ref:text(row.ref),organization:first(row.organization,organization),contact:text(row.contact),people,
    signers:Object.fromEntries(Object.entries(people).map(([role,value])=>[role,{name:first(row.signers?.[role]?.name,value.name),date:''}])),
    confirmation:text(row.confirmation),terms:text(row.terms),movements:[...items,...before,...after],stock},
    source:{mode:mode?MODES[mode][0]:first(row.mode==='correction'?'Bestandskorrektur':row.mode,'Historischer Vorgang'),
      date:archived?archiveDate:(!validDate(originalDate)?text(row.date):''),dateLabel:archived?'Archivdatum':'Überliefertes Datumsfeld',
      reference:archived?row.id:'',roleMode:mode??'',replaced}};
}

export function historicalExportRecord(record,source,profile) {
  const convert=list=>{
    const ids=new Set();
    return list.map((item,index)=>{
      const type=profile.types.find(candidate=>candidate.id===item.type);
      const value=Object.fromEntries(Object.keys(ITEM_FIELDS).map(key=>[key,
        key==='permissions'?(item.permissions??[]):(item[key]??'')]));
      let id=item.id;
      if(typeof id!=='string'||!/^[a-z0-9][a-z0-9-]{0,79}$/.test(id)||['constructor','prototype'].includes(id)||ids.has(id)){
        id='history-'+(index+1);
        while(ids.has(id)||list.some(other=>other.id===id))id+='-x';
      }
      ids.add(id);
      return {...value,id,type:item.type??'',typeName:item.typeName??'',
        movement:item.movement??'',qr:item.qr??(type?.qr&&type.qrDefault?true:'none')};
    });
  };
  const {historicalSupplement,...base}=record;
  return {...base,format:'keymanager-transaction',version:1,reduced:false,
    movements:convert(record.movements),stock:record.stock&&convert(record.stock),
    reissue:{supplement:historicalSupplement??'',source:source?Object.fromEntries(
      ['mode','date','dateLabel','reference','roleMode','replaced'].map(key=>[key,source[key]??''])):null}};
}

export function extraHistoricalGroups(movements) {
  const groups=new Map();
  for(const item of movements){
    if(has(MOVEMENTS,item.movement))continue;
    const label=has(historicMoves,item.movement)?historicMoves[item.movement]:item.movement?'Bewegung: '+item.movement:'Bewegung nicht erfasst';
    if(!groups.has(label))groups.set(label,[]);
    groups.get(label).push(item);
  }
  return groups;
}

export function historicalSourceFields(source) {
  return [
    ['Vorgangsart laut Historie',source.mode],
    [source.dateLabel??'Zusätzlich gespeichertes Datum',printDate(source.date)],
    ['Archivkennung',source.reference],
    ['Elektronisch ersetztes Medium',source.replaced]
  ];
}

const signatureRoles=['person','giver','official'];
export function validHistoricalDraft(value) {
  const {id,record,source,roles,signatures}=value??{};
  return /^[a-f0-9]{24}$/.test(id??'')&&Object.hasOwn(MODES,record?.mode)&&typeof record.id==='string'&&
    (record.date===''||validDate(record.date))&&Array.isArray(record.movements)&&record.movements.length<=MAX_ITEMS&&
    (record.stock===null||Array.isArray(record.stock))&&record.people&&record.signers&&
    (source===null||typeof source?.mode==='string')&&Array.isArray(roles)&&roles.length>0&&new Set(roles).size===roles.length&&
    roles.every(role=>signatureRoles.includes(role)&&typeof record.signers[role]?.name==='string'&&record.signers[role].name.trim())&&
    signatures&&Object.entries(signatures).every(([role,entry])=>roles.includes(role)&&validDate(entry?.date)&&
      typeof entry.png==='string'&&entry.png.length<=240000);
}

export function historicalDefaults(record,profile,personal) {
  const operation=profile.operations[record.mode],old=record.signers.official?.name;
  return {
    contact:profile.contact,
    'official.name':old?'':personal.name||profile.contact,
    'person.departments':personal.dept&&profile.departments.includes(personal.dept)?[personal.dept]:[],
    confirmation:operation.confirmation,
    terms:operation.terms
  };
}

export function historicalEditor(row,organization,{modal,proceed,defaults=()=>({}),invalid=()=>{}}) {
  const {record,source}=reconstructHistoricalDocument(row,organization);
  const suggestions=defaults(record);
  const names=new Map();
  const edit=(label,object,key,{array=false,type='text',max=300}={})=>{
    const value=object[key];
    return array?field(label,value.join('; '),next=>object[key]=list(next),{type,max}):
      field(label,value,next=>object[key]=next,{type,max});
  };
  const existing=(label,object,key,config)=>{
    const value=object[key];
    if(Array.isArray(value)?value.length:!!value?.trim())return el('p',label+': '+(Array.isArray(value)?value.join(', '):config?.type==='date'?printDate(value):value));
    const suggestion=suggestions[config?.suggestion??key];
    if(Array.isArray(value)?suggestion?.length:!!suggestion){
      object[key]=Array.isArray(suggestion)?[...suggestion]:suggestion;
      label+=' (Vorschlag)';
    }
    return edit(label,object,key,config);
  };
  const general=section('Historische Angaben',grid(
    existing('Ursprüngliche Vorgangsnummer',record,'id'),
    existing('Ursprüngliches Vorgangsdatum',record,'date',{type:'date'}),
    existing('Gliederung',record,'organization'),existing('Ansprechpartner',record,'contact')),
    ...historicalSourceFields(source).filter(([,value])=>value).map(([label,value])=>el('p',label+': '+value)),
    details('Vorgangsdetails',
      existing('Früherer Vorgang',record,'ref'),
      ...Object.entries(EXTRA_FIELDS).filter(([key])=>key!=='date').map(([key,label])=>existing(label,record,key,{type:'textarea',max:5000})),
      existing('Bestätigungstext',record,'confirmation',{type:'textarea',max:5000}),
      existing('Nutzungsbedingungen',record,'terms',{type:'textarea',max:5000}),
      edit('Ergänzung zum historischen Eintrag',Object.assign(record,{historicalSupplement:''}),'historicalSupplement',{type:'textarea',max:5000})));
  const persons=Object.entries(record.people).map(([role,value])=>{
    const name=existing('Name',value,'name',{suggestion:role+'.name'});
    names.set(role,name);
    return section(historicalRoleLabel(source.roleMode,role),name,
    ...(record.signers[role].name&&record.signers[role].name!==value.name?[el('p','Ursprünglicher Name zur Unterschrift: '+record.signers[role].name)]:[]),
    details('Weitere Personenangaben',grid(...Object.entries(personFields).filter(([key])=>key!=='name')
      .map(([key,label])=>existing(label,value,key,{array:key==='departments',suggestion:role+'.'+key})))));
  });
  const media=el('div');
  const mediaCard=(item,index)=>{
    const movement=item.movement?el('p','Bewegung: '+(has(MOVEMENTS,item.movement)?MOVEMENTS[item.movement]:has(historicMoves,item.movement)?historicMoves[item.movement]:item.movement)):
      select('Bewegung',[['','Keine Angabe'],...Object.entries(MOVEMENTS)],'',value=>item.movement=value);
    return section('Schließmedium '+(index+1),movement,grid(existing('Schließmedienart',item,'typeName'),
      existing('Bezeichnung',item,'label'),existing('Seriennummer',item,'serial'),existing('Kennung',item,'identifier')),
      details('Weitere Angaben zum Schließmedium',grid(...Object.entries(ITEM_FIELDS)
        .filter(([key])=>!['label','serial','identifier'].includes(key))
        .map(([key,label])=>existing(key==='permissions'?label+' (mit Semikolon trennen)':label,item,key,{array:key==='permissions',type:key==='notes'?'textarea':key==='until'?'date':'text',max:key==='notes'?5000:300})))));
  };
  media.append(...record.movements.map(mediaCard));
  const add=button('Schließmedium ergänzen',()=>{
    if(record.movements.length>=MAX_ITEMS)return;
    const item=medium({});
    record.movements.push(item);
    const card=mediaCard(item,record.movements.length-1);media.append(card);
    card.querySelector('input').focus();add.disabled=record.movements.length>=MAX_ITEMS;
  });
  const note=el('p','Historische Angaben sind fest vorgegeben. Ergänzungen gelten für dieses PDF. Offene Angaben können leer bleiben.');
  modal('Historische Angaben ergänzen',note,general,...persons,section('Historische Schließmedien',media,add),
    button('Angaben prüfen und unterschreiben',()=>{
      const roles=Object.keys(record.people).filter(role=>role==='person'||role==='giver'||record.people[role].name||record.signers[role].name||record.mode!=='transfer');
      const missing=roles.filter(role=>!first(record.signers[role].name,record.people[role].name));
      if(missing.length){
        invalid('Bitte einen Namen für jede benötigte Unterschrift ergänzen.',missing.map(role=>names.get(role)));
        return;
      }
      if(record.date&&!validDate(record.date)){invalid('Bitte das ursprüngliche Vorgangsdatum prüfen.',[general.querySelector('[data-date-field]')]);return;}
      const movements=record.movements.filter(item=>item.movement||item.typeName||Object.keys(ITEM_FIELDS).some(key=>Array.isArray(item[key])?item[key].length:item[key]?.trim()));
      const signers=Object.fromEntries(roles.map(role=>[role,{name:first(record.signers[role].name,record.people[role].name),date:''}]));
      proceed({...record,signers,movements},source,roles);
    },false));
}
