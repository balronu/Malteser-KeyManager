const enc=new TextEncoder(),dec=new TextDecoder();
const b64=a=>btoa(Array.from(new Uint8Array(a),v=>String.fromCharCode(v)).join(''));
const un64=s=>Uint8Array.from(atob(s),c=>c.charCodeAt(0));
export async function importProjectKey(password){
  const bytes=enc.encode(password);
  try{return await crypto.subtle.importKey('raw',bytes,'PBKDF2',false,['deriveKey']);}
  finally{bytes.fill(0);}
}
async function key(password,salt){
  const material=typeof password==='string'?await importProjectKey(password):password;
  return crypto.subtle.deriveKey({name:'PBKDF2',salt,iterations:600000,hash:'SHA-256'},material,{name:'AES-GCM',length:256},false,['encrypt','decrypt']);
}
export async function encryptProject(project,password){const salt=crypto.getRandomValues(new Uint8Array(16)),iv=crypto.getRandomValues(new Uint8Array(12));return {format:'km-encrypted',version:1,salt:b64(salt),iv:b64(iv),data:b64(await crypto.subtle.encrypt({name:'AES-GCM',iv},await key(password,salt),enc.encode(JSON.stringify(project))))};}
export async function decryptProject(p,password){
  if(p?.version!==1||typeof p.salt!=='string'||p.salt.length!==24||typeof p.iv!=='string'||p.iv.length!==16||
    typeof p.data!=='string'||p.data.length<24||p.data.length>90*1024*1024)throw Error('Ungültiges Verschlüsselungsformat');
  const salt=un64(p.salt),iv=un64(p.iv);
  if(salt.length!==16||iv.length!==12)throw Error('Ungültiges Verschlüsselungsformat');
  return JSON.parse(dec.decode(await crypto.subtle.decrypt({name:'AES-GCM',iv},await key(password,salt),un64(p.data))));
}
// Minimal standards-compatible XLSX, uncompressed ZIP, inline strings (no formulas).
export function xlsx(rows){const xml=s=>String(s??'').replace(/[\x00-\x08\x0b\x0c\x0e-\x1f]/g,'').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');const ns='http://schemas.openxmlformats.org/spreadsheetml/2006/main',rel='http://schemas.openxmlformats.org/officeDocument/2006/relationships';const files={'[Content_Types].xml':`<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/></Types>`,'_rels/.rels':`<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="${rel}/officeDocument" Target="xl/workbook.xml"/></Relationships>`,'xl/workbook.xml':`<workbook xmlns="${ns}" xmlns:r="${rel}"><sheets><sheet name="Bestand" sheetId="1" r:id="rId1"/></sheets></workbook>`,'xl/_rels/workbook.xml.rels':`<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="${rel}/worksheet" Target="worksheets/sheet1.xml"/></Relationships>`,'xl/worksheets/sheet1.xml':`<worksheet xmlns="${ns}"><sheetData>${rows.map((r,i)=>`<row r="${i+1}">${r.map(v=>`<c t="inlineStr"><is><t xml:space="preserve">${xml(v)}</t></is></c>`).join('')}</row>`).join('')}</sheetData></worksheet>`};let parts=[],central=[],offset=0,size=0;const header=(n,values)=>{const a=new Uint8Array(n),d=new DataView(a.buffer);for(const [p,v,w] of values)d[w===2?'setUint16':'setUint32'](p,v,true);return a;};for(const [name,value] of Object.entries(files)){const n=enc.encode(name),b=enc.encode(value);let crc=-1;for(const x of b){crc^=x;for(let j=0;j<8;j++)crc=(crc>>>1)^((crc&1)?0xedb88320:0);}crc=(~crc)>>>0;const h=header(30,[[0,0x04034b50,4],[4,20,2],[14,crc,4],[18,b.length,4],[22,b.length,4],[26,n.length,2]]),c=header(46,[[0,0x02014b50,4],[4,20,2],[6,20,2],[16,crc,4],[20,b.length,4],[24,b.length,4],[28,n.length,2],[42,offset,4]]);parts.push(h,n,b);central.push(c,n);offset+=h.length+n.length+b.length;size+=c.length+n.length;}return new Blob([...parts,...central,header(22,[[0,0x06054b50,4],[8,central.length/2,2],[10,central.length/2,2],[12,size,4],[16,offset,4]])],{type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'});}
