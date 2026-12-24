import {mobileTerminal} from '../js/terminal.mjs';

import {openSignatureLink} from '../js/external-signatures.mjs';

if(location.hash.startsWith('#unterschrift='))void openSignatureLink(location.hash);
else void mobileTerminal(location.hash,{standalone:true});
addEventListener('hashchange',()=>{if(location.hash.startsWith('#unterschrift='))location.reload();});
if('serviceWorker' in navigator) {
  navigator.serviceWorker.addEventListener('message',event=>{if(event.data==='update-blocked')alert('Bitte andere Terminal-Fenster schließen und erneut aktualisieren.');});
  navigator.serviceWorker.register('./sw.js',{scope:'./',updateViaCache:'none'}).then(registration=>{
    const announce=()=>{
      const shown=document.getElementById('terminalUpdate');
      const worker=registration.active;
      const existing=worker&&navigator.serviceWorker.controller?.scriptURL===worker.scriptURL;
      if(!existing||!registration.waiting) {shown?.remove();return;}
      if(shown)return;
      const link=document.createElement('button');
      link.type='button';link.id='terminalUpdate';link.className='secondary';
      link.textContent='Terminal aktualisieren';
      link.onclick=()=>{
        if(document.querySelector('.terminal-signing')||document.querySelector('dialog[open]'))return;
        if(!registration.waiting){location.reload();return;}
        navigator.serviceWorker.addEventListener('controllerchange',()=>location.reload(),{once:true});
        registration.waiting.postMessage('activate');
      };
      document.querySelector('.terminal-head')?.append(link);
    };
    announce();
    registration.addEventListener('updatefound',()=>registration.installing?.addEventListener('statechange',announce));
    addEventListener('online',()=>registration.update().catch(()=>{}));
  }).catch(()=>{});
}
