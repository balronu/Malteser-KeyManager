import {checkRecord, clone, MAX_RECORD, qrValue} from './model-core.mjs';
import {readAttachment, MAX_PDF} from './pdf-attachment.mjs';
export {MAX_PDF};

export const QR_PREFIX = 'KM4:';
export const MAX_QR_MODULES = 81;
const encoder = new TextEncoder();
const decoder = new TextDecoder('utf-8',{fatal:true});
const bytes = value => encoder.encode(value);
const decode = value => decoder.decode(value);
export const jsonBlob = value => new Blob([JSON.stringify(value,null,2)],{type:'application/json'});
export async function readJSON(file,limit=MAX_RECORD) {
  if (!file || file.size>limit) throw Error('Datei fehlt oder überschreitet die zulässige Größe.');
  return JSON.parse(decode(await file.arrayBuffer()));
}
function base64Url(value) {
  let binary='';
  for (const byte of value) binary+=String.fromCharCode(byte);
  return btoa(binary).replaceAll('+','-').replaceAll('/','_').replace(/=+$/,'');
}
function decodeBase64Url(value) {
  if (!/^[\w-]+$/.test(value)) throw Error('Ungültige QR-Kodierung.');
  return Uint8Array.from(atob(value.replaceAll('-','+').replaceAll('_','/')),ch=>ch.charCodeAt(0));
}
async function transcode(blob, stream, limit) {
  const reader=blob.stream().pipeThrough(stream).getReader();
  const parts=[];
  let size=0;
  try {
    for (;;) {
      const {done,value}=await reader.read();
      if (done) break;
      size+=value.length;
      if (size>limit) throw Error('QR-Daten überschreiten das Größenlimit.');
      parts.push(value);
    }
    return new Uint8Array(await new Blob(parts).arrayBuffer());
  } finally { await reader.cancel().catch(()=>{}); }
}
export function qrMatrix(value,max=MAX_QR_MODULES,mode='Byte') {
  if (!value||bytes(value).length>1100) throw Error('Der Inhalt ist für einen gut lesbaren QR-Code zu umfangreich.');
  const qr=globalThis.qrcode(0,'M');
  qr.addData(value,mode);
  try {qr.make();} catch {throw Error('Der Inhalt überschreitet die QR-Kapazität.');}
  const size=qr.getModuleCount();
  if (size>max) throw Error('Der Inhalt überschreitet die Kapazität für die vorgesehene Druckgröße.');
  return {size,dark:(row,col)=>qr.isDark(row,col)};
}
const itemKeys=['id','type','typeName','movement','label','serial','identifier','system','site','permissions','condition','notes','until','qr'];
const recordKeys=['id','mode','date','organization','ref','movements','stock','people','reduced'];
function compactItem(item,reduced) {
  const out=itemKeys.map(k=>k==='notes'?'':reduced&&['site','system','permissions','label'].includes(k)?(k==='permissions'?[]:''):item[k]);
  while (['',false].includes(out.at(-1))) out.pop();
  return out;
}
function expandItem(tuple) {
  if (!Array.isArray(tuple)||tuple.length<4||tuple.length>itemKeys.length) throw Error('Ungültiger Gegenstand im QR-Code.');
  const defaults=['','','','','','','','','',[],'','','',false];
  return Object.fromEntries(itemKeys.map((k,i)=>[k,i<tuple.length?tuple[i]:defaults[i]]));
}
function compactPerson(person) {
  const fields=[person.name,person.employee,person.arno];
  while(fields.at(-1)==='') fields.pop();
  return fields;
}
function expandPeople(value) {
  if (!Array.isArray(value)||value.length>3) throw Error('Ungültige Personendaten im QR-Code.');
  return Object.fromEntries(value.flatMap((item,i)=>{
    if (item===null) return [];
    if (!Array.isArray(item)||item.length>3) throw Error('Ungültige Personendaten im QR-Code.');
    const [name='',employee='',arno='']=item;
    return [[['person','giver','official'][i],{name,employee,arno,organization:'',company:'',function:'',departments:[]}]];
  }));
}
function projection(record,policy,reduced) {
  const v=clone(checkRecord(record));
  return recordKeys.map(k=>{
    switch (k) {
      case 'movements': return v.movements.map(i=>compactItem(i,reduced));
      case 'stock': return reduced?null:v.stock?.map(i=>compactItem(i,false))??null;
      case 'people': return policy==='personal'&&!reduced?['person','giver'].map(role=>v.people[role]?compactPerson(v.people[role]):null):[];
      case 'reduced': return reduced;
      default: return v[k];
    }
  });
}
export async function encodeTransactionQR(record,policy,reduced=false) {
  const raw=bytes(JSON.stringify(projection(record,policy,reduced)));
  if (raw.length>256000) throw Error('Vorgang zu groß für den QR-Code.');
  let encoded='1.J.'+base64Url(raw);
  if (typeof CompressionStream!=='undefined') {
    const compressed=await transcode(new Blob([raw]),new CompressionStream('gzip'),256512);
    const candidate='1.G.'+base64Url(compressed);
    if (candidate.length<encoded.length) encoded=candidate;
  }
  return QR_PREFIX+encoded;
}
export async function decodeTransactionQR(qr) {
  if(typeof qr!=='string'||qr.length>PART_PAYLOAD*MAX_QR_PARTS)throw Error('Kein zulässiger Vorgangscode.');
  if(qr.startsWith('KM4:2:'))return decodeV2(qr);
  if (!qr.startsWith(QR_PREFIX)) throw Error('Dieser QR-Code enthält eine Kennung und keinen KeyManager-Vorgang.');
  if (qr.length>2000) throw Error('Vorgangs-QR-Code ist zu groß.');
  const [version,encoding,encoded,...rest]=qr.slice(QR_PREFIX.length).split('.');
  if (version!=='1') throw Error('Nicht unterstützte QR-Datenversion.');
  if (!encoded||rest.length||!['J','G'].includes(encoding)) throw Error('Ungültiges QR-Datenformat.');
  let data=decodeBase64Url(encoded);
  if (encoding==='G') {
    if (typeof DecompressionStream==='undefined') throw Error('Dieser Browser unterstützt den komprimierten QR-Code nicht. Bitte das PDF importieren.');
    data=await transcode(new Blob([data]),new DecompressionStream('gzip'),256000);
  }
  const tuple=JSON.parse(decode(data));
  if (!Array.isArray(tuple)||tuple.length!==recordKeys.length) throw Error('Ungültiger QR-Datensatz.');
  const v=Object.fromEntries(recordKeys.map((k,i)=>[k,tuple[i]]));
  if (!Array.isArray(v.movements)||(v.stock!==null&&!Array.isArray(v.stock))) throw Error('Ungültige Bewegungen oder Bestandsangaben.');
  return checkRecord({...v,format:'keymanager-transaction',version:1,contact:'',notes:'',reason:'',previousPermissions:'',blocked:'',
    confirmation:'',terms:'',signers:{},people:expandPeople(v.people),movements:v.movements.map(expandItem),stock:v.stock?.map(expandItem)??null});
}

export const PDF_MARK = '%PDF-1.7\n%KeyManager-4\n';
export const ATTACHMENT_NAME='KeyManager-Vorgang.json';
export function attachmentStream(record) {
  const buffer=bytes(JSON.stringify(checkRecord(record)));
  if (buffer.length>MAX_RECORD) throw Error('Der PDF-Datensatz überschreitet die zulässige Größe.');
  const parts=[];
  for(let offset=0;offset<buffer.length;offset+=8192)parts.push(String.fromCharCode(...buffer.subarray(offset,offset+8192)));
  const binary=parts.join('');
  return '<< /Type /EmbeddedFile /Subtype /application#2Fjson /Length '+binary.length+' >>\nstream\n'+binary+'\nendstream';
}
export async function readKeyManagerPDF(file) {
  return checkRecord(JSON.parse(decode(await readAttachment(file,ATTACHMENT_NAME))));
}

export function filenameFor(tx,template,label) {
  const person=tx.people.person;
  const explicit=!!(person.firstName?.trim()||person.lastName?.trim());
  const name=person.name?.trim()??'';
  const comma=name.match(/^([^,]+),\s*([^,]+)$/);
  const words=name.split(/\s+/);
  const twoNames=words.length===2&&words.every(word=>/^[\p{L}\p{M}'’-]+$/u.test(word))&&
    !/^(?:von|van|de|da|zu|zur|zum|del|della|den|der|di|du|la|le|el|al)$/i.test(words[0]);
  const last=explicit?(person.lastName??''):comma?comma[1]:twoNames?words[1]:name;
  const first=explicit?(person.firstName??''):comma?comma[2]:twoNames?words[0]:'';
  const fields={name, nachname:last, vorname:first,
    vorgang:label,datum:tx.date,gliederung:tx.organization,vorgangsnummer:tx.id,personalnummer:person.employee,'arno-id':person.arno,arnoid:person.arno};
  const clean=value=>value.replace(/[^\p{L}\p{M}\p{N}_-]+/gu,'_').replace(/_+/g,'_').replace(/^_+|_+$/g,'').slice(0,135).replace(/_+$/g,'');
  if(template==='{name}_{vorgang}_{datum}.pdf')template='{nachname}_{vorname}_{vorgang}_{datum}.pdf';
  const base=clean(template.replace(/\{([^{}]+)\}/g,(_,name)=>Object.hasOwn(fields,name.toLowerCase())?(fields[name.toLowerCase()]??''):'')
    .replace(/\.pdf$/i,''));
  return (base&&!/^(CON|PRN|AUX|NUL|COM[1-9]|LPT[1-9])$/i.test(base)?base:clean(tx.id)||'Uebergabeprotokoll')+'.pdf';
}

export function csvCell(value) {
  let text=String(value??'');
  if (/^[\s\uFEFF]*[=+@-]|^[\t\r\n]/.test(text)) text="'"+text;
  return '"'+text.replaceAll('"','""')+'"';
}
export function makeCSV(tx,mapping) {
  const columns=Object.entries(mapping).filter(([,label])=>label.trim());
  if (!columns.length) throw Error('Im CSV-Export ist keine Spalte eingerichtet.');
  const rows=tx.items.map(item=>({...item,type:item.typeName,employee:tx.people.person.employee,arno:tx.people.person.arno}));
  return '\uFEFF'+[columns.map(([,label])=>csvCell(label)).join(';'),...rows.map(row=>columns.map(([key])=>csvCell(row[key])).join(';'))].join('\r\n')+'\r\n';
}
export function makeICS(tx) {
  const dates=[...new Set(tx.items.filter(i=>['issue','transfer'].includes(i.movement)).map(i=>i.until).filter(Boolean))].sort();
  if (!dates.length) throw Error('Kein geplanter Rückgabetermin vorhanden.');
  const stamp=new Date().toISOString().replace(/[-:]|\.\d{3}/g,'');
  const events=dates.flatMap((d,i)=>['BEGIN:VEVENT','UID:'+tx.id+'-'+i+'@keymanager.local','DTSTAMP:'+stamp,'DTSTART;VALUE=DATE:'+d.replaceAll('-',''),
    'SUMMARY:Schließmedien zurückgeben','END:VEVENT']);
  return ['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//Malteser KeyManager//DE','CALSCALE:GREGORIAN',...events,'END:VCALENDAR',''].join('\r\n');
}
export async function sha256(file) {
  if (!file||file.size>MAX_PDF) throw Error('Datei fehlt oder ist größer als 64 MB.');
  if (!crypto.subtle) throw Error('Die SHA-256-Funktion benötigt einen sicheren Browserkontext.');
  const digest=new Uint8Array(await crypto.subtle.digest('SHA-256',await file.arrayBuffer()));
  return Array.from(digest,n=>n.toString(16).padStart(2,'0')).join('');
}
export function referenceHash(raw) {
  const value=raw.trim().split(/\s+/)[0];
  if (!/^[a-f0-9]{64}$/i.test(value)) throw Error('Ein SHA-256-Referenzwert besteht aus 64 Hex-Zeichen.');
  return value.toLowerCase();
}

export function labelData(items) {
  return items.map(item=>({value:qrValue(item),label:item.label||item.typeName})).filter(item=>item.value);
}

const BASE45='0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ $%*+-./:';
const MODES_V2={compact:'K',standard:'S',full:'V'};
export const QR_MODES={none:'Kein Vorgangs-QR-Code',compact:'Kompakt',standard:'Standard',full:'Vollständig'};
export const QR_DESCRIPTIONS={
  none:'Der Vorgang erhält keinen Vorgangs-QR-Code.',
  compact:'Vorgangsnummer, Art, Datum, Gliederung, Referenz, Bewegungen mit Typ und Kennungen sowie Zustand und Frist. Ohne Bezeichnungen, Standort, System, Berechtigungen, Restbestand und Freitexte.',
  standard:'Kompakt plus Bezeichnungen, Standort, System, Berechtigungen und bestätigter Restbestand. Ohne Bemerkungen, Anlass, bisherige Rechte, Sperrstatus und Bestätigungstexte.',
  full:'Standard plus Bemerkungen, Anlass, bisherige Rechte, Sperrstatus und Bestätigungs- und Nutzungsbedingungen. Freitexte können personenbezogene Angaben enthalten.'
};
const MAX_QR_BYTES=256000;
const PART_PAYLOAD=540;
export const MAX_QR_PARTS=8;
const V2_PREFIX='KM4:2:';
const PART_PREFIX=V2_PREFIX+'P:';
const personV2=['name','firstName','lastName','employee','arno','organization','company','function','departments'];
const fullV2=['notes','reason','previousPermissions','blocked','confirmation','terms'];

function base45(data) {
  let result='';
  for(let i=0;i<data.length;i+=2) {
    const pair=i+1<data.length;
    const value=pair?data[i]*256+data[i+1]:data[i];
    result+=BASE45[value%45]+BASE45[Math.floor(value/45)%45]+(pair?BASE45[Math.floor(value/2025)]:'');
  }
  return result;
}
function unbase45(text) {
  if(!text.length||text.length%3===1)throw Error('Ungültige Base45-Kodierung.');
  const result=[];
  for(let i=0;i<text.length;i+=3) {
    const remaining=text.length-i;
    const digits=Array.from(text.slice(i,i+3),ch=>BASE45.indexOf(ch));
    const value=digits.reduce((sum,n,index)=>sum+n*45**index,0);
    if(digits.some(n=>n<0)||value>(remaining>=3?65535:255))throw Error('Ungültige Base45-Kodierung.');
    if(remaining>=3)result.push(value>>8,value&255);
    else result.push(value);
  }
  const data=Uint8Array.from(result);
  if(base45(data)!==text)throw Error('Nicht kanonische Base45-Kodierung.');
  return data;
}

function packTuple(tuple) {
  const values=[],dictionary=new Map();
  function number(n) {
    while(n>=128) {values.push((n%128)+128);n=Math.floor(n/128);}
    values.push(n);
  }
  function visit(value) {
    if(value===null)values.push(0);
    else if(typeof value==='boolean')values.push(value?2:1);
    else if(Array.isArray(value)) {
      values.push(3);number(value.length);value.forEach(visit);
    } else if(dictionary.has(value)) {
      values.push(5);number(dictionary.get(value));
    } else {
      dictionary.set(value,dictionary.size);
      if(/^[a-f0-9]{24}$/.test(value)) {
        values.push(6);
        for(let i=0;i<24;i+=2)values.push(parseInt(value.slice(i,i+2),16));
      } else {
        const encoded=bytes(value);
        values.push(4);number(encoded.length);
        for(const byte of encoded)values.push(byte);
      }
    }
    if(values.length>MAX_QR_BYTES)throw Error('Vorgang überschreitet das QR-Datensatzlimit.');
  }
  visit(tuple);
  return Uint8Array.from(values);
}
function unpackTuple(buffer) {
  let offset=0,nodes=0,expanded=0;
  const dictionary=[];
  const fail=()=>{throw Error('Ungültiger binärer QR-Datensatz.');};
  function next() {if(offset>=buffer.length)fail();return buffer[offset++];}
  function number() {
    let n=0;
    for(let i=0;i<3;i++) {
      const b=next();
      n+=(b&127)*128**i;
      if(b<128)return n;
    }
    fail();
  }
  function visit(depth) {
    if(depth>8||++nodes>120000)fail();
    const tag=next();
    if(tag===0)return null;
    if(tag===1||tag===2)return tag===2;
    if(tag===3) {
      const n=number();
      if(n>500)fail();
      return Array.from({length:n},()=>visit(depth+1));
    }
    let decoded;
    if(tag===4) {
      const length=number();
      if(length>20000||offset+length>buffer.length)fail();
      decoded=decode(buffer.subarray(offset,offset+length));
      offset+=length;dictionary.push(decoded);
    } else if(tag===6) {
      if(offset+12>buffer.length)fail();
      decoded=Array.from(buffer.subarray(offset,offset+12),byte=>byte.toString(16).padStart(2,'0')).join('');
      offset+=12;dictionary.push(decoded);
    } else if(tag===5) {
      const i=number();if(i>=dictionary.length)fail();
      decoded=dictionary[i];
    } else fail();
    expanded+=decoded.length;
    if(expanded>MAX_QR_BYTES)fail();
    return decoded;
  }
  const tuple=visit(0);
  if(offset!==buffer.length)fail();
  return tuple;
}
function trimTuple(tuple) {
  while(tuple.at(-1)==='')tuple.pop();
  return tuple;
}
function itemsV2(list,mode) {
  return list.map(item=>{
    const normalized={...item};
    if(mode==='compact')Object.assign(normalized,{label:'',system:'',site:'',permissions:[]});
    if(mode!=='full')normalized.notes='';
    return trimTuple(itemKeys.map(key=>normalized[key]));
  });
}
const reissueSourceKeys=['mode','date','dateLabel','reference','roleMode','replaced'];
function tupleV2(record,mode,personal) {
  const value=checkRecord(record);
  const people=personal?['person','giver','official'].map(role=>{
    const p=value.people[role];
    if(!p)return null;
    return trimTuple(personV2.map(key=>mode!=='full'&&!['name','firstName','lastName','employee','arno'].includes(key)?'':p[key]??''));
  }):[];
  return [value.id,value.mode,value.date,value.organization,value.ref,itemsV2(value.movements,mode),
    mode==='compact'?null:value.stock&&itemsV2(value.stock,mode),people,
    mode==='full'?trimTuple(fullV2.map(key=>value[key])):[],
    ...(value.reissue?[mode==='full'?[value.reissue.supplement,
      value.reissue.source?reissueSourceKeys.map(key=>value.reissue.source[key]):null]:[]]:[])];
}
function expandV2(tuple,mode) {
  if(!Array.isArray(tuple)||![9,10].includes(tuple.length))throw Error('Ungültiger QR-Datensatz.');
  const [id,operation,date,organization,ref,movements,stock,people,extra,historical]=tuple;
  let reissue;
  if(tuple.length===10){
    if(!Array.isArray(historical)||(mode==='full'?historical.length!==2:historical.length!==0))
      throw Error('Ungültige Nachtragskennzeichnung.');
    const [supplement='',source=null]=historical;
    if(source!==null&&(!Array.isArray(source)||source.length!==reissueSourceKeys.length))
      throw Error('Ungültige historische Angaben.');
    reissue={supplement,source:source&&Object.fromEntries(reissueSourceKeys.map((key,i)=>[key,source[i]]))};
  }
  if(!Array.isArray(movements)||(stock!==null&&!Array.isArray(stock))||!Array.isArray(people)||people.length>3||
    !Array.isArray(extra)||extra.length>fullV2.length)throw Error('Ungültige QR-Datenfelder.');
  if((mode==='compact'&&stock!==null)||(mode!=='full'&&extra.length))throw Error('QR-Modus und Inhalt widersprechen sich.');
  const parties={};
  people.forEach((value,i)=>{
    if(value===null)return;
    if(!Array.isArray(value)||value.length>personV2.length)throw Error('Ungültige Personenangaben im QR-Code.');
    parties[['person','giver','official'][i]]=Object.fromEntries(personV2.map((key,j)=>[key,key==='departments'?(value[j]||[]):value[j]??'']));
  });
  const expand=list=>list.map(expandItem);
  return checkRecord({format:'keymanager-transaction',version:1,id,mode:operation,date,organization,ref,contact:'',signers:{},
    movements:expand(movements),stock:stock&&expand(stock),people:parties,reduced:mode==='compact',
    ...Object.fromEntries(fullV2.map((key,i)=>[key,extra[i]??''])),...(reissue?{reissue}:{})});
}

export async function encodeV2(record,mode,personal=false) {
  if(!Object.hasOwn(MODES_V2,mode))throw Error('Unbekannter Vorgangs-QR-Modus.');
  const raw=packTuple(tupleV2(record,mode,personal));
  let tag='B',data=raw;
  if(typeof CompressionStream!=='undefined') {
    const compressed=await transcode(new Blob([raw]),new CompressionStream('deflate'),MAX_QR_BYTES+512);
    if(compressed.length<raw.length){tag='Z';data=compressed;}
  }
  return V2_PREFIX+MODES_V2[mode]+tag+':'+base45(data);
}
async function decodeV2(code) {
  if(code.length>PART_PAYLOAD*MAX_QR_PARTS)throw Error('Vorgangs-QR-Datensatz zu groß.');
  const match=code.match(/^KM4:2:([KSV])([BZ]):([0-9A-Z $%*+.\/:-]+)$/);
  if(!match)throw Error('Ungültiger Vorgangs-QR-Code oder fehlende Teile.');
  let data=unbase45(match[3]);
  if(match[2]==='Z') {
    if(typeof DecompressionStream==='undefined')throw Error('Dieser Browser unterstützt keine komprimierten Vorgangs-QR-Codes.');
    data=await transcode(new Blob([data]),new DecompressionStream('deflate'),MAX_QR_BYTES);
  }
  const mode=Object.keys(MODES_V2).find(key=>MODES_V2[key]===match[1]);
  return expandV2(unpackTuple(data),mode);
}
async function qrDigest(value) {
  const digest=new Uint8Array(await crypto.subtle.digest('SHA-256',bytes(value)));
  return Array.from(digest,n=>n.toString(16).padStart(2,'0')).join('').toUpperCase();
}
export async function transactionCodes(record,mode,personal,multipart) {
  const code=await encodeV2(record,mode,personal);
  try {qrMatrix(code,MAX_QR_MODULES,'Alphanumeric');return [code];}
  catch(error) {if(!multipart)throw error;}
  const total=Math.ceil(code.length/PART_PAYLOAD);
  if(total>MAX_QR_PARTS)throw Error('Vorgang benötigt mehr als '+MAX_QR_PARTS+' QR-Teile. Bitte PDF oder einen kleineren Modus verwenden.');
  const id=await qrDigest(code);
  const parts=Array.from({length:total},(_,i)=>PART_PREFIX+id+':'+(i+1)+':'+total+':'+code.slice(i*PART_PAYLOAD,(i+1)*PART_PAYLOAD));
  for(const part of parts)qrMatrix(part,MAX_QR_MODULES,'Alphanumeric');
  return parts;
}
export function qrCollector() {
  let packet=null;
  return {
    clear(){packet=null;},
    async add(code) {
      if(typeof code!=='string'||code.length>PART_PAYLOAD*MAX_QR_PARTS)throw Error('Kein zulässiger Vorgangscode.');
      if(!code.startsWith(PART_PREFIX)) {
        if(packet)throw Error('Zuerst die laufende QR-Erfassung abschließen oder zurücksetzen.');
        return {record:await decodeTransactionQR(code)};
      }
      const match=code.match(/^KM4:2:P:([A-F0-9]{64}):([1-8]):([2-8]):([0-9A-Z $%*+.\/:-]{1,540})$/);
      if(!match)throw Error('Beschädigter oder nicht unterstützter QR-Teil.');
      const [,id,index,total,payload]=match,n=Number(index),count=Number(total);
      if(n>count||(n<count&&payload.length!==PART_PAYLOAD))throw Error('Teilnummer oder Länge ist ungültig.');
      if(packet&&packet.id!==id)throw Error('Dieser Teil gehört zu einem anderen Vorgang.');
      if(packet&&packet.count!==count)throw Error('Widersprüchliche Anzahl an QR-Teilen.');
      packet??={id,count,parts:new Map()};
      const current=packet,old=current.parts.get(n);
      if(current.verifying)throw Error('Die QR-Teile werden gerade geprüft.');
      if(old!==undefined&&old!==payload)throw Error('Widersprüchliche Daten für Teil '+n+'.');
      const expected=Array.from({length:count},(_,i)=>i+1).find(i=>!current.parts.has(i));
      current.parts.set(n,payload);
      const missing=Array.from({length:count},(_,i)=>i+1).filter(i=>!current.parts.has(i));
      if(missing.length)return {total:count,missing,duplicate:old!==undefined,outOfOrder:old===undefined&&n!==expected};
      current.verifying=true;
      try {
        const joined=Array.from({length:count},(_,i)=>current.parts.get(i+1)).join('');
        if(await qrDigest(joined)!==id)throw Error('QR-Teile sind beschädigt oder widersprüchlich. Prüfsumme stimmt nicht.');
        const record=await decodeV2(joined);
        if(packet!==current)throw Error('QR-Erfassung wurde zurückgesetzt.');
        return {record};
      } finally {if(packet===current)packet=null;}
    }
  };
}
