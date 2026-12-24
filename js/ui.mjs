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
  const node=el('label');node.className='check km-toggle';
  const visual=el('span');visual.className='km-toggle-track';visual.setAttribute('aria-hidden','true');
  node.append(input,visual,' '+text);return node;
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
    await showWhile(wrapper,'Datei wird verarbeitet …',()=>read(file));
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
  originFor(dialog);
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

const reducedMotion=()=>globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
let triggerOrigin;
if(typeof document!=='undefined') document.addEventListener('click',event=>{
  const trigger=event.target.closest('button, a.button-link');
  if(trigger) triggerOrigin={rect:trigger.getBoundingClientRect(),at:performance.now()};
},true);

function originFor(dialog) {
  if(dialog.open||!triggerOrigin||performance.now()-triggerOrigin.at>900)return;
  const {rect}=triggerOrigin;
  dialog.style.setProperty('--origin-x',rect.left+rect.width/2<innerWidth/2?'22%':'78%');
  dialog.style.setProperty('--origin-y',rect.top+rect.height/2<innerHeight/2?'18%':'82%');
}

export function animateTabs(next,previous=next) {
  const selector='button[aria-pressed=true], button[aria-current=true]';
  const old=previous?.querySelector(selector),start=old?.getBoundingClientRect();
  const restore=previous?.contains(document.activeElement);
  const oldLabel=old?.textContent;
  requestAnimationFrame(()=>{
    const active=next.querySelector(selector);
    if(!active?.isConnected)return;
    if(restore&&document.activeElement===document.body)active.focus({preventScroll:true});
    const end=active.getBoundingClientRect();
    if(reducedMotion()||!start?.width||!end.width||active.textContent===oldLabel||!active.animate)return;
    if(Math.abs(start.top-end.top)>5){
      active.animate([{backgroundColor:'#852337'},{backgroundColor:'var(--red)'}],{duration:160});
      return;
    }
    const nav=next.getBoundingClientRect();
    const pill=el('span');pill.className='km-tab-pill';pill.setAttribute('aria-hidden','true');
    Object.assign(pill.style,{left:(end.left-nav.left)+'px',top:(end.top-nav.top)+'px',width:end.width+'px',height:end.height+'px'});
    next.append(pill);active.classList.add('km-gliding');
    const animation=pill.animate([{transform:'translateX('+(start.left-end.left)+'px) scaleX('+start.width/end.width+')'},{transform:'none'}],{duration:190,easing:'ease-out'});
    animation.finished.catch(()=>{}).finally(()=>{pill.remove();active.classList.remove('km-gliding');});
  });
}

export function searchField(text,change,{compact=false}={}) {
  const input=el('input');input.type='search';input.autocomplete='off';input.maxLength=300;
  const clear=button('Suche leeren',()=>{input.value='';filter();input.focus();});
  const filter=()=>{clear.disabled=!input.value;change(input.value.trim());};
  input.oninput=filter;clear.disabled=true;
  const row=el('div');row.className='km-search';row.append(label(text,input),clear);
  if(!compact)return row;
  const fold=details(text,row);fold.addEventListener('toggle',()=>{if(fold.open)input.focus();});return fold;
}

export const searchMatch=(query,...values)=>values.flat(Infinity).filter(v=>v!=null).join(' ')
  .normalize('NFC').toLocaleLowerCase('de').includes(query.normalize('NFC').toLocaleLowerCase('de'));

export function searchableList(title,nodes) {
  const list=el('div');const empty=el('p','Keine passenden Einträge.');empty.hidden=true;
  const search=searchField(title,query=>{
    for(const node of nodes)node.hidden=!searchMatch(query,node.dataset.search??node.textContent);
    empty.hidden=nodes.some(node=>!node.hidden);
  },{compact:nodes.length<8});
  list.append(search,...nodes,empty);
  return list;
}

export function loadingNotice(text) {
  const node=el('div');node.className='km-skeleton';node.setAttribute('role','status');
  node.append(el('span',text));
  const placeholder=el('i');placeholder.setAttribute('aria-hidden','true');node.append(placeholder);
  return node;
}

export async function showWhile(parent,text,action) {
  const indicator=loadingNotice(text);
  parent.append(indicator);
  try{return await action();}finally{indicator.remove();}
}

export function confirmCritical(message) {
  const dialog=el('dialog');dialog.setAttribute('aria-label','Kritische Aktion bestätigen');
  const hold=button('Zum Bestätigen halten',()=>{},false);
  hold.classList.add('km-hold');
  hold.oncontextmenu=event=>event.preventDefault();
  const meter=el('progress');meter.value=0;meter.max=1500;meter.setAttribute('aria-label','Fortschritt der Haltebestätigung');
  const hint=el('p','1,5 Sekunden halten. Vorzeitiges Loslassen bricht ab.');
  const alternative=button('Per Dialog bestätigen',()=>{
    if(confirm(message))dialog.close('confirmed');
  });
  const cancel=button('Abbrechen',()=>dialog.close('cancel'));
  cancel.autofocus=true;
  dialogLayout(dialog,'Kritische Aktion bestätigen',[el('p',message),hint,meter],{actions:[group(cancel,alternative,hold)]});
  document.body.append(dialog);
  return new Promise(resolve=>{
    let frame=0,pointer=null;
    const stop=()=>{cancelAnimationFrame(frame);frame=0;pointer=null;meter.value=0;};
    hold.onpointerdown=event=>{
      if(event.button!==0||pointer!==null)return;
      pointer=event.pointerId;const start=performance.now();
      const update=now=>{
        if(pointer===null||!dialog.open)return;
        meter.value=Math.min(meter.max,now-start);
        if(meter.value===meter.max)dialog.close('confirmed');
        else frame=requestAnimationFrame(update);
      };
      frame=requestAnimationFrame(update);
    };
    hold.onpointermove=event=>{
      const r=hold.getBoundingClientRect();
      if(event.clientX<r.left||event.clientX>r.right||event.clientY<r.top||event.clientY>r.bottom)stop();
    };
    hold.onpointerleave=hold.onpointercancel=stop;
    addEventListener('pointerup',stop);addEventListener('blur',stop);
    hold.onkeydown=event=>{
      if(event.key==='Enter'||event.key===' '){event.preventDefault();alternative.focus();}
    };
    dialog.addEventListener('close',()=>{
      stop();removeEventListener('pointerup',stop);removeEventListener('blur',stop);
      const accepted=dialog.returnValue==='confirmed';
      dialog.remove();resolve(accepted);
    },{once:true});
    dialog.showModal();
  });
}
