// Independent of the workspace, its account UI and the update settings panel.
async function request(path,action,data={}) {
  const response=await fetch(new URL(path,import.meta.url),{method:'POST',credentials:'same-origin',cache:'no-store',
    redirect:'error',headers:{'Content-Type':'application/json','X-KeyManager-Protocol':'5.0.5'},
    body:JSON.stringify({action,...data}),signal:AbortSignal.timeout(90000)});
  const result=await response.json().catch(()=>({}));
  if(!response.ok)throw Error(result.error||'Die Wiederherstellung ist derzeit nicht erreichbar.');
  return result;
}
const updateRequest=(action,data)=>request('../update.php',action,data);
const serverAccount=(action,data)=>request('../server-settings.php',action,data);
const accountStatus=()=>serverAccount('status');

const login=document.querySelector('#update-login');
const output=document.querySelector('#update-rescue');
const notice=document.querySelector('#update-notice');

async function loadRecovery() {
  const state=await updateRequest('status');
  output.replaceChildren();
  const form=document.createElement('form');
  const label=document.createElement('label');
  label.textContent='Aktuelles Administratorpasswort';
  const password=document.createElement('input');
  password.type='password';
  password.required=true;
  label.append(password);
  const versions=document.createElement('select');
  versions.setAttribute('aria-label','Sicherung');
  for(const backup of state.backups.filter(backup=>backup.integrity)){
    versions.add(new Option('Version '+backup.version+' – '+new Date(backup.at).toLocaleString('de-DE'),backup.id));
  }
  const submit=document.createElement('button');
  submit.textContent=state.active?'Unterbrochenes Update zurücksetzen':'Programmversion wiederherstellen';
  submit.disabled=!state.active&&!versions.options.length;
  form.append(label,...(state.active?[]:[versions]),submit);
  form.onsubmit=async event=>{
    event.preventDefault();
    if(!confirm('Programmdateien wiederherstellen? Die Serverdaten bleiben auf ihrem aktuellen Stand.'))return;
    submit.disabled=true;
    try{
      await updateRequest(state.active?'recover':'restore',{password:password.value,id:versions.value});
      notice.textContent='Die vorherige Programmversion ist wiederhergestellt.';
      await loadRecovery();
    }catch(error){notice.textContent=error.message;}finally{password.value='';submit.disabled=false;}
  };
  output.append(form);
}

login.onsubmit=async event=>{
  event.preventDefault();
  const fields=new FormData(login);
  const submit=login.querySelector('button');
  submit.disabled=true;
  try{
    await accountStatus();
    await serverAccount('login',{user:fields.get('user'),password:fields.get('password')});
    await loadRecovery();
    login.hidden=true;
    notice.textContent='Administratorkonto angemeldet.';
  }catch(error){notice.textContent=error.message;}finally{login.reset();submit.disabled=false;}
};
accountStatus().then(result=>{
  if(result.settings?.role==='admin')return loadRecovery().then(()=>{login.hidden=true;});
}).catch(error=>{notice.textContent=error.message;});
