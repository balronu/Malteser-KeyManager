const SCOPE=self.registration.scope;
const CACHE_PREFIX='malteser-mobil-terminal:'+SCOPE+':';
const LEGACY_PREFIX='malteser-mobil-terminal-beta5:'+SCOPE+':';
const CACHE=CACHE_PREFIX+'5.0.1';
const ASSETS=[
  './','./index.html','./manifest.webmanifest','./main.mjs',
  '../style.css','../malteser-logo.jpg','../icon-192.png','../icon-512.png','../schluessel-icon.png',
  '../vendor/jsQR.js','../js/terminal.mjs','../js/capture.mjs','../js/relay.mjs','../js/model-core.mjs',
  '../js/idle-policy.mjs','../js/formats.mjs','../js/pdf-attachment.mjs','../js/signing-review.mjs','../js/historical-document.mjs','../js/ui.mjs','../js/external-signatures.mjs'
];
const URLS=new Set(ASSETS.map(asset=>new URL(asset,SCOPE).href));
const index=new URL('./index.html',SCOPE).href;
self.addEventListener('install',event=>event.waitUntil((async()=>{
  const cache=await caches.open(CACHE);
  await cache.addAll(ASSETS.map(asset=>new Request(new URL(asset,SCOPE),{cache:'reload'})));
})()));
self.addEventListener('activate',event=>event.waitUntil((async()=>{
  for(const name of await caches.keys())if((name.startsWith(CACHE_PREFIX)||name.startsWith(LEGACY_PREFIX))&&name!==CACHE)await caches.delete(name);
  await self.clients.claim();
})()));
self.addEventListener('message',event=>{if(event.data==='activate')self.skipWaiting();});
self.addEventListener('fetch',event=>{
  const request=event.request;
  if(request.method!=='GET')return;
  const url=new URL(request.url);
  const scope=new URL(SCOPE);
  const nav=request.mode==='navigate';
  if(nav&&(url.origin!==scope.origin||![scope.pathname,new URL(index).pathname].includes(url.pathname)))return;
  if(!nav&&!URLS.has(url.href))return;
  const target=nav?index:url.href;
  event.respondWith(caches.open(CACHE).then(cache=>cache.match(target)).then(response=>response||fetch(request)));
});
