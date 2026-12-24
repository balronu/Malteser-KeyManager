import {MAX_RECORD} from './model-core.mjs';

export const MAX_PDF=64*1024*1024;
const MAX_OBJECTS=100000;
const MAX_SYNTAX=200000;
const latin=new TextDecoder('latin1');
const utf16=new TextDecoder('utf-16be',{fatal:true});
const invalid=()=>Error('Ungültige oder nicht unterstützte PDF-Struktur.');
const isInt=(value,max=MAX_OBJECTS)=>Number.isSafeInteger(value)&&value>=0&&value<=max;
const isDict=value=>value instanceof Map;
const get=(value,key)=>isDict(value)?value.get(key):undefined;
const name=value=>value?.name;
const matcher=/[^\x00\t\n\f\r ()<>\[\]{}\/%]+/y;
const breaks=/[\x00\t\n\f\r ()<>\[\]{}\/%]/;
const ws=/[\x00\t\n\f\r ]/;

class Syntax {
  constructor(text,position=0) { this.text=text;this.position=position;this.count=0; }
  space() {
    while(this.position<this.text.length) {
      const current=this.text[this.position];
      if(ws.test(current))this.position++;
      else if(current==='%') {
        while(this.position<this.text.length&&!/[\r\n]/.test(this.text[this.position]))this.position++;
      } else break;
    }
  }
  consume(token) {
    this.space();
    const p=this.position;
    if(!this.text.startsWith(token,p))return false;
    if(!breaks.test(token.at(-1))&&p+token.length<this.text.length&&!breaks.test(this.text[p+token.length]))return false;
    this.position+=token.length;
    return true;
  }
  word() {
    this.space();
    matcher.lastIndex=this.position;
    const match=matcher.exec(this.text);
    if(!match||match[0].length>256)throw invalid();
    this.position=matcher.lastIndex;
    return match[0];
  }
  number(max=MAX_OBJECTS) {
    const word=this.word(),value=Number(word);
    if(!/^\d+$/.test(word)||!isInt(value,max))throw invalid();
    return value;
  }
  string() {
    let depth=1,result='';
    while(this.position<this.text.length&&result.length<8192) {
      let ch=this.text[this.position++];
      if(ch==='\\') {
        ch=this.text[this.position++];
        if(ch==='\r') {if(this.text[this.position]==='\n')this.position++;continue;}
        if(ch==='\n')continue;
        if(!ch)throw invalid();
        if(/[0-7]/.test(ch)) {
          for(let i=0;i<2&&/[0-7]/.test(this.text[this.position]??'');i++)ch+=this.text[this.position++];
          ch=String.fromCharCode(parseInt(ch,8)&255);
        } else ch=({n:'\n',r:'\r',t:'\t',b:'\b',f:'\f'})[ch]??ch;
      } else if(ch==='(') depth++;
      else if(ch===')'&&--depth===0)return {string:result};
      result+=ch;
    }
    throw invalid();
  }
  value(depth=0) {
    if(depth>32||++this.count>MAX_SYNTAX)throw invalid();
    if(this.consume('<<')) {
      const map=new Map();
      while(!this.consume('>>')) {
        const key=name(this.value(depth+1));
        if(!key||map.has(key))throw invalid();
        map.set(key,this.value(depth+1));
      }
      return map;
    }
    if(this.consume('[')) {
      const values=[];
      while(!this.consume(']'))values.push(this.value(depth+1));
      return values;
    }
    if(this.consume('/')) {
      matcher.lastIndex=this.position;
      const match=matcher.exec(this.text);
      if(!match||match[0].length>256)throw invalid();
      this.position=matcher.lastIndex;
      return {name:match[0].replace(/#([\da-f]{2})/gi,(_,hex)=>String.fromCharCode(parseInt(hex,16)))};
    }
    if(this.consume('('))return this.string();
    if(this.consume('<')) {
      const end=this.text.indexOf('>',this.position);
      if(end<0||end-this.position>16384)throw invalid();
      let hex=this.text.slice(this.position,end).replace(/\s/g,'');
      if(!/^[a-f0-9]*$/i.test(hex))throw invalid();
      if(hex.length%2)hex+='0';
      this.position=end+1;
      return {string:hex.replace(/(..)/g,(_,pair)=>String.fromCharCode(parseInt(pair,16)))};
    }
    const token=this.word();
    if(token==='null')return null;
    if(token==='true'||token==='false')return token==='true';
    if(!/^[+-]?(?:\d+\.?\d*|\.\d+)$/.test(token))throw invalid();
    const value=Number(token);
    const start=this.position;
    if(isInt(value)) {
      this.space();
      const p=this.position;
      if(/^\d/.test(this.text[p]??'')) {
        const next=this.word(),generation=Number(next);
        if(/^\d+$/.test(next)&&isInt(generation,65535)&&this.consume('R'))return {ref:value,generation};
      }
      this.position=start;
    }
    return value;
  }
}

async function inflate(source,limit,budget) {
  if(typeof DecompressionStream==='undefined')throw Error('Dieser Browser unterstützt keine komprimierten PDF-Anhänge.');
  const reader=new Blob([source]).stream().pipeThrough(new DecompressionStream('deflate')).getReader();
  const parts=[];
  let size=0;
  try {
    for(;;) {
      const {value,done}=await reader.read();
      if(done)break;
      size+=value.length;
      budget.left-=value.length;
      if(size>limit||budget.left<0)throw Error('PDF-Dekompressionslimit überschritten.');
      parts.push(value);
    }
    return new Uint8Array(await new Blob(parts).arrayBuffer());
  } finally {await reader.cancel().catch(()=>{});}
}

function predictor(data,params,limit) {
  const method=get(params,'Predictor')??1;
  if(method===1)return data;
  const cols=get(params,'Columns')??1;
  if(![10,11,12,13,14,15].includes(method)||!isInt(cols,64)||cols===0||
    (get(params,'Colors')??1)!==1||(get(params,'BitsPerComponent')??8)!==8||data.length%(cols+1))throw invalid();
  const length=data.length/(cols+1)*cols;
  if(length>limit)throw invalid();
  const result=new Uint8Array(length);
  for(let offset=0,i=0;offset<data.length;) {
    const filter=data[offset++];
    if(filter>4)throw invalid();
    for(let col=0;col<cols;col++,i++) {
      const left=col?result[i-1]:0,up=i>=cols?result[i-cols]:0,corner=col&&i>=cols?result[i-cols-1]:0;
      const a=Math.abs(up-corner),b=Math.abs(left-corner),c=Math.abs(left+up-2*corner);
      const paeth=a<=b&&a<=c?left:b<=c?up:corner;
      result[i]=data[offset++]+[0,left,up,Math.floor((left+up)/2),paeth][filter];
    }
  }
  return result;
}

function pdfString(value) {
  const text=value?.string;
  if(typeof text!=='string')return '';
  if(text.startsWith('\xfe\xff'))return utf16.decode(Uint8Array.from(text.slice(2),c=>c.charCodeAt(0)));
  return text;
}

export async function readAttachment(file,filename) {
  if(!file||file.size>MAX_PDF)throw Error('PDF fehlt oder ist größer als 64 MB.');
  const source=new Uint8Array(await file.arrayBuffer());
  const text=latin.decode(source);
  if(!/^%PDF-[12]\.\d/.test(text))throw Error('Die Datei besitzt keinen gültigen PDF-Kopf.');
  const tail=text.slice(-4096).match(/startxref\s+(\d+)\s+%%EOF\s*$/);
  if(!tail)throw invalid();
  const xrefs=new Map(),processed=new Set(),objects=new Map(),inProgress=new Set(),objectStreams=new Map();
  const budget={left:32*1024*1024};
  let root,encryption=false;
  async function objectAt(offset,id,generation) {
    if(!isInt(offset,text.length-1))throw invalid();
    const syntax=new Syntax(text,offset);
    const actual=syntax.number(),gen=syntax.number(65535);
    if((id!==undefined&&(id!==actual||generation!==gen))||!syntax.consume('obj'))throw invalid();
    const value=syntax.value();
    if(!isDict(value)||!syntax.consume('stream'))return {value};
    let position=syntax.position;
    if(text[position]==='\r') {position++;if(text[position]==='\n')position++;}
    else if(text[position]==='\n')position++;
    else throw invalid();
    const length=id===undefined?get(value,'Length'):await resolve(get(value,'Length'));
    if(!isInt(length,MAX_PDF)||length>text.length-position||!new Syntax(text,position+length).consume('endstream'))throw invalid();
    return {value,stream:source.subarray(position,position+length)};
  }
  async function streamBytes(object,limit,allowPredictor=false) {
    if(!object?.stream)throw invalid();
    const filter=get(object.value,'Filter');
    if(filter===undefined||filter===null) {
      if(object.stream.length>limit)throw invalid();
      return object.stream;
    }
    const filters=Array.isArray(filter)?filter:[filter];
    if(filters.length!==1||!['FlateDecode','Fl'].includes(name(filters[0])))throw Error('Nicht unterstützte PDF-Streamkomprimierung.');
    let params=get(object.value,'DecodeParms');
    if(Array.isArray(params))params=params[0];
    const raw=await inflate(object.stream,allowPredictor?limit*2:limit,budget);
    if(!allowPredictor&&(get(params,'Predictor')??1)!==1)throw invalid();
    return predictor(raw,params,limit);
  }
  async function index(offset,depth=0,hybrid=false) {
    if(depth>12||!isInt(offset,text.length-1)||processed.has(offset))throw invalid();
    processed.add(offset);
    const syntax=new Syntax(text,offset);
    let trailer;
    const entries=new Map();
    if(syntax.consume('xref')) {
      while(!syntax.consume('trailer')) {
        const first=syntax.number(),count=syntax.number();
        if(first+count>MAX_OBJECTS||entries.size+count>MAX_OBJECTS)throw invalid();
        for(let i=0;i<count;i++) {
          const position=syntax.number(9999999999),gen=syntax.number(65535),state=syntax.word();
          if(!['n','f'].includes(state)||entries.has(first+i))throw invalid();
          entries.set(first+i,[state==='n'?1:0,position,gen]);
        }
      }
      trailer=syntax.value();
    } else {
      const stream=await objectAt(offset);
      trailer=stream.value;
      if(name(get(trailer,'Type'))!=='XRef')throw invalid();
      const widths=get(trailer,'W'),size=get(trailer,'Size'),ranges=get(trailer,'Index')??[0,size];
      if(!isInt(size)||!Array.isArray(widths)||widths.length!==3||!widths.every(w=>isInt(w,6))||
        !Array.isArray(ranges)||ranges.length%2||!ranges.every(n=>isInt(n)))throw invalid();
      const stride=widths.reduce((a,b)=>a+b);
      if(!stride)throw invalid();
      const data=await streamBytes(stream,stride*MAX_OBJECTS,true);
      let cursor=0;
      for(let j=0;j<ranges.length;j+=2) {
        const first=ranges[j],count=ranges[j+1];
        if(first+count>MAX_OBJECTS||cursor+count*stride>data.length)throw invalid();
        for(let i=0;i<count;i++) {
          const values=widths.map((width,k)=>{
            let v=width===0&&k===0?1:0;
            for(let w=0;w<width;w++)v=v*256+data[cursor++];
            return v;
          });
          if(entries.has(first+i))throw invalid();
          entries.set(first+i,values);
        }
      }
      if(cursor!==data.length)throw invalid();
    }
    if(!isDict(trailer))throw invalid();
    root??=get(trailer,'Root');
    encryption||=get(trailer,'Encrypt')!=null;
    const additional=get(trailer,'XRefStm');
    if(additional!==undefined&&!hybrid)await index(additional,depth+1,true);
    for(const [id,entry] of entries)if(!xrefs.has(id))xrefs.set(id,entry);
    const previous=get(trailer,'Prev');
    if(previous!==undefined&&!hybrid)await index(previous,depth+1);
  }
  async function resolve(value) {
    return value?.ref===undefined?value:(await resolveObject(value)).value;
  }
  async function resolveObject(reference) {
    const id=reference?.ref;
    if(!isInt(id)||inProgress.has(id)||inProgress.size>32||objects.size>2048)throw invalid();
    const [type,position,gen]=xrefs.get(id)??[];
    if((type!==1&&type!==2)||(type===1?gen:0)!==reference.generation)throw invalid();
    if(objects.has(id))return objects.get(id);
    inProgress.add(id);
    try {
      let result;
      if(type===1)result=await objectAt(position,id,gen);
      else {
        let packed=objectStreams.get(position);
        if(!packed) {
          const object=await resolveObject({ref:position,generation:0});
          const n=get(object.value,'N'),first=get(object.value,'First');
          if(name(get(object.value,'Type'))!=='ObjStm'||!isInt(n,10000)||!isInt(first,MAX_RECORD))throw invalid();
          const contents=latin.decode(await streamBytes(object,MAX_RECORD));
          const header=new Syntax(contents);
          const offsets=Array.from({length:n},()=>[header.number(),header.number(MAX_RECORD)]);
          if(header.position>first||first>=contents.length)throw invalid();
          packed={contents,first,offsets};
          objectStreams.set(position,packed);
        }
        const [expected,offset]=packed.offsets[gen]??[];
        if(expected!==id||packed.first+offset>=packed.contents.length)throw invalid();
        result={value:new Syntax(packed.contents,packed.first+offset).value()};
      }
      objects.set(id,result);
      return result;
    } finally {inProgress.delete(id);}
  }
  await index(Number(tail[1]));
  if(encryption)throw Error('Verschlüsselte PDF-Dateien werden nicht unterstützt.');
  const catalog=await resolve(root);
  if(name(get(catalog,'Type'))!=='Catalog')throw invalid();
  const names=await resolve(get(catalog,'Names'));
  const tree=get(names,'EmbeddedFiles');
  const matches=[],visited=new Set();
  async function find(node,depth=0) {
    if(depth>16||visited.size>=1024||visited.has(node))throw invalid();
    visited.add(node);
    const resolved=await resolve(node);
    if(!isDict(resolved))throw invalid();
    const items=await resolve(get(resolved,'Names'));
    if(items!==undefined) {
      if(!Array.isArray(items)||items.length%2||items.length>4096)throw invalid();
      for(let i=0;i<items.length;i+=2)if(pdfString(await resolve(items[i]))===filename)matches.push(items[i+1]);
    }
    const children=await resolve(get(resolved,'Kids'));
    if(children!==undefined) {
      if(!Array.isArray(children)||children.length>1024)throw invalid();
      for(const child of children)await find(child,depth+1);
    }
  }
  if(tree!==undefined)await find(tree);
  if(!matches.length)throw Error('Dieses PDF enthält keinen KeyManager-Anhang. Version 3.0 bitte manuell erfassen.');
  if(matches.length!==1)throw Error('Der KeyManager-Anhang ist im PDF mehrfach vorhanden.');
  const spec=await resolve(matches[0]),files=await resolve(get(spec,'EF'));
  const attachment=await resolveObject(get(files,'UF')??get(files,'F'));
  if(get(attachment.value,'F')!==undefined)throw invalid();
  return streamBytes(attachment,MAX_RECORD);
}
