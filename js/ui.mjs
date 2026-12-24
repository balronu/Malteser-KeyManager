export const byId = id => document.getElementById(id);
export function el(tag,text) {
  const node=document.createElement(tag);
  if(text!==undefined) node.textContent=text;
  return node;
}
export function button(text,action,secondary=true) {
  const node=el('button',text);
  node.type='button';
  if(secondary) node.className='secondary';
  node.onclick=action;
  return node;
}
export function group(...nodes) {
  const node=el('div');node.className='km-group actions';node.append(...nodes);return node;
}
export function section(title,...children) {
  const node=el('section');node.append(el('h2',title),...children);return node;
}
export function grid(...nodes) {
  const node=el('div');node.className='field-grid';node.append(...nodes);return node;
}
export function label(text,input) {
  const node=el('label',text);node.append(input);return node;
}
export function field(text,value,change,{type='text',max=300}={}) {
  const input=el(type==='textarea'?'textarea':'input');
  if(type!=='textarea') input.type=type==='date'?'text':type;
  if(type==='date'){
    input.dataset.dateField='';
    input.inputMode='numeric';
    input.placeholder='TT.MM.JJJJ';
    input.maxLength=10;
    input.value=printDate(value);
    input.oninput=()=>{
      const raw=input.value.trim(),match=raw.match(/^(\d{2})\.?(\d{2})\.?(\d{4})$/);
      change(match?match[3]+'-'+match[2]+'-'+match[1]:raw);
    };
    input.onblur=()=>{
      const match=input.value.match(/^(\d{2})(\d{2})(\d{4})$/);
      if(match)input.value=match.slice(1).join('.');
    };
  } else {
    if(type==='text'||type==='textarea'||type==='email') input.maxLength=max;
    input.value=value??'';
    input.oninput=()=>change(input.value);
  }
  return label(text,input);
}
export function notice(node,message,error=false){
  node.textContent=message;
  node.classList.toggle('is-error',error);
  node.setAttribute('role',error?'alert':'status');
}
const validationHints=new WeakMap();
let hintId=0;
export function clearInputFlag(node){
  node.removeAttribute('aria-invalid');
  const hint=validationHints.get(node);
  if(!hint)return;
  const ids=(node.getAttribute('aria-describedby')??'').split(' ').filter(id=>id&&id!==hint.id);
  if(ids.length)node.setAttribute('aria-describedby',ids.join(' '));
  else node.removeAttribute('aria-describedby');
  hint.remove();
  validationHints.delete(node);
}

export function flagInputs(nodes,messageFor=()=>null){
  const targets=nodes.filter(Boolean);
  for(const node of targets){
    clearInputFlag(node);
    node.setAttribute('aria-invalid','true');
    const message=messageFor(node);
    if(message){
      const hint=el('span',message);
      hint.className='field-error';hint.id='km-field-error-'+(++hintId);
      node.after(hint);
      node.setAttribute('aria-describedby',[node.getAttribute('aria-describedby'),hint.id].filter(Boolean).join(' '));
      validationHints.set(node,hint);
    }
    node.addEventListener('input',()=>clearInputFlag(node),{once:true});
    node.addEventListener('change',()=>clearInputFlag(node),{once:true});
  }
  const first=targets[0];
  if(first)requestAnimationFrame(()=>{
    if(!first.isConnected)return;
    for(let parent=first.parentElement;parent;parent=parent.parentElement)if(parent.tagName==='DETAILS')parent.open=true;
    first.scrollIntoView({block:'center'});
    (first.matches('input,button,select,textarea')?first:first.querySelector('input,button,select,textarea'))?.focus({preventScroll:true});
  });
  return !!first;
}

export function select(text,choices,value,change) {
  const input=el('select');
  for(const [key,name] of choices) input.add(new Option(name,key));
  input.value=value;
  input.onchange=()=>change(input.value);
  return label(text,input);
}
export function checkbox(text,value,change) {
  const input=el('input');input.type='checkbox';input.checked=value;
  input.onchange=()=>change(input.checked);
  const node=el('label');node.className='check';node.append(input,' '+text);return node;
}
export function multi(values,selected,change) {
  const node=el('div');node.className='permission-grid';
  for(const [value,name] of values) node.append(checkbox(name,selected.includes(value),checked=>change(value,checked)));
  return node;
}
export function updateList(values,value,add) {
  return add?[...new Set([...values,value])]:values.filter(v=>v!==value);
}
export function fileField(text,accept,read) {
  const input=el('input');input.type='file';input.accept=accept;
  input.onchange=async()=>{const file=input.files[0];input.value='';if(file) try{
    feedback.hidden=true;input.removeAttribute('aria-invalid');
    if(file.size>64*1024*1024)throw Error('Die Datei überschreitet die Grenze von 64 MiB.');
    await read(file);
  }catch(error){feedback.hidden=false;notice(feedback,error.message,true);flagInputs([input]);}};
  const feedback=el('span');feedback.className='dialog-message';feedback.hidden=true;
  const wrapper=label(text,input);wrapper.append(feedback);return wrapper;
}
export function download(blob,name) {
  const url=URL.createObjectURL(blob);
  const a=el('a');a.href=url;a.download=name;a.target='_blank';a.rel='noopener';document.body.append(a);a.click();a.remove();
  setTimeout(()=>URL.revokeObjectURL(url),60000);
}
export function fileDataURL(file) {
  return new Promise((resolve,reject)=>{
    const reader=new FileReader();
    reader.onload=()=>resolve(reader.result);
    reader.onerror=()=>reject(Error('Datei konnte nicht gelesen werden.'));
    reader.readAsDataURL(file);
  });
}
export function details(name,...children) {
  const node=el('details');node.append(el('summary',name),...children);return node;
}
export function printDate(value) {
  const source=typeof value==='string'?value:'';
  const date=source.match(/^(\d{4})-(\d{2})-(\d{2})(?:$|T| )/);
  return date?date.slice(1).reverse().join('.'):source;
}

export function printDateTime(value){
  const time=new Date(value);
  if(!Number.isFinite(+time))return '';
  return new Intl.DateTimeFormat('de-DE',{day:'2-digit',month:'2-digit',year:'numeric',
    hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).format(time);
}

export function dialogLayout(dialog,title,content,{navigation=[],actions=[],bodyClass=''}={}) {
  const head=el('div'),heading=el('h2',title),body=el('div'),foot=el('div');
  heading.id=dialog.id+'Title';
  heading.tabIndex=-1;
  head.className='dialog-head';
  body.className='dialog-body'+(bodyClass?' '+bodyClass:'');
  foot.className='dialog-foot';
  head.append(heading,...navigation);
  body.append(...content);
  foot.append(...actions);
  dialog.replaceChildren(head,body,foot);
  return body;
}
