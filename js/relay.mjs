import {operatorCredential,serverHeaders} from './server-account.mjs';
export {operatorCredential} from './server-account.mjs';
export const hex = bytes => Array.from(bytes,value=>value.toString(16).padStart(2,'0')).join('');
export const unhex = value => Uint8Array.from(value.match(/../g),octet=>parseInt(octet,16));
export const b64 = buffer => btoa(Array.from(new Uint8Array(buffer),value=>String.fromCharCode(value)).join(''));
export const unb64 = value => Uint8Array.from(atob(value),octet=>octet.charCodeAt(0));
const endpoint=new URL('../schluessel-signatur.php',import.meta.url);
const offline='Mobil-Terminal offline. Bitte wieder verbinden oder direkt auf dem Gerät unterschreiben, auf dem das Formular geöffnet ist.';
const unavailable='Der Terminaldienst ist momentan nicht erreichbar. Bitte Verbindung prüfen oder direkt im Formular unterschreiben.';

export async function relay(action,id,auth,data) {
  if(navigator.onLine===false)throw Error(offline);
  const managed=['create','signature-create','signature-status','signature-ack','signature-revoke'].includes(action);
  if(managed)await operatorCredential();
  const controller=new AbortController();
  const timer=setTimeout(()=>controller.abort(),10000);
  try {
    let response;
    try {
      response=await fetch(endpoint,{
        method:'POST',headers:serverHeaders,cache:'no-store',
        signal:controller.signal,body:JSON.stringify({action,id,auth,data})
      });
    } catch {throw Error(navigator.onLine===false?offline:unavailable);}
    if(!response.ok) {
      const message=response.status===426?'Terminal und KeyManager sind inkompatibel. Beide aktualisieren und neu koppeln.'
        :response.status===401?'Persönliche Betreiberanmeldung erforderlich oder fehlgeschlagen.'
        :response.status===429?'Das Betreiberkontingent ist erreicht. Bitte später erneut versuchen.'
        :response.status===503?'Der geschützte Betreiberzugang oder Terminaldienst ist momentan nicht verfügbar.'
        :response.status===410?'Die Terminal-Sitzung ist abgelaufen. Bitte erneut koppeln.'
        :response.status===409?'Am Terminal läuft bereits ein Auftrag. Bitte erneut versuchen.':unavailable;
      throw Object.assign(Error(message),{status:response.status});
    }
    try {return await response.json();} catch {throw Error(unavailable);}
  } finally {clearTimeout(timer);}
}
