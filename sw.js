const SCOPE=self.registration.scope;
const CACHE_PREFIX='malteser-keymanager:'+SCOPE+':';
const LEGACY_PREFIX='malteser-keymanager-beta5:'+SCOPE+':';
const CACHE=CACHE_PREFIX+'5.0.1';
const ASSETS=[
  './','./index.html','./style.css','./manifest.webmanifest','./malteser-logo.jpg',
  './icon-192.png','./icon-512.png','./schluessel-icon.png',
  './vendor/qrcode.js','./vendor/qrcode_UTF8.js','./vendor/jsQR.js',
  './js/kleverkey-core.mjs','./js/kk-plan.mjs','./js/model-core.mjs','./js/formats.mjs','./js/pdf-attachment.mjs','./js/pdf.mjs','./js/ui.mjs',
  './js/idle-policy.mjs','./js/app.mjs','./js/kleverkey.mjs','./js/signing-review.mjs','./js/historical-document.mjs','./js/settings.mjs','./js/capture.mjs','./js/relay.mjs','./js/terminal.mjs','./js/app-core.mjs','./js/inventory.mjs','./js/project-files.mjs','./js/pdf-storage.mjs','./js/external-signatures.mjs','./js/signature-recovery.mjs','./js/signature-vault.mjs'
];
const URLS=new Set(ASSETS.map(asset=>new URL(asset,SCOPE).href));
self.addEventListener('install',event=>event.waitUntil((async()=>{
  const cache=await caches.open(CACHE);
  await cache.addAll(ASSETS.map(asset=>new Request(new URL(asset,SCOPE),{cache:'reload'})));
})()));
self.addEventListener('activate',event=>event.waitUntil((async()=>{
  for(const name of await caches.keys()) {
    if((name.startsWith(CACHE_PREFIX)||name.startsWith(LEGACY_PREFIX))&&name!==CACHE)await caches.delete(name);
  }
  await self.clients.claim();
})()));
self.addEventListener('message',event=>{if(event.data==='activate')self.skipWaiting();});
self.addEventListener('fetch',event=>{
  const request=event.request;
  if(request.method!=='GET')return;
  const url=new URL(request.url);
  const nav=request.mode==='navigate'&&(url.pathname===new URL('./',SCOPE).pathname||url.pathname===new URL('./index.html',SCOPE).pathname)&&url.origin===self.location.origin;
  if(!nav&&!URLS.has(url.href))return;
  const target=nav?new URL('./index.html',SCOPE).href:url.href;
  event.respondWith(caches.open(CACHE).then(cache=>cache.match(target)).then(response=>response||fetch(request)));
});
