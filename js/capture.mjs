const dlg=document.getElementById('sigDialog');
const pad=document.getElementById('pad');
const pc=pad.getContext('2d');
const wrap=document.getElementById('padWrap');
const PAD_WIDTH=1200, PAD_HEIGHT=500;
let target=null,ink=false,pointer=null,ownFullscreen=false,padSession=0;

export function initSig(canvas) {
  canvas.width=PAD_WIDTH;
  canvas.height=PAD_HEIGHT;
  canvas.onclick=()=>openPad(canvas);
}
export function clearSig(canvas) {
  canvas.getContext('2d').clearRect(0,0,canvas.width,canvas.height);
  canvas.dataset.ink='0';
}
function fitPad() {
  if(!dlg.open)return;
  // The entire visible bordered writing area is the canvas.
  pad.style.width='100%';
  pad.style.height='100%';
}
function refitPad() {
  requestAnimationFrame(fitPad);
}
window.addEventListener('resize',refitPad);
window.addEventListener('orientationchange',refitPad);
window.visualViewport?.addEventListener('resize',refitPad);
document.addEventListener('fullscreenchange',refitPad);
new ResizeObserver(fitPad).observe(wrap);

export async function openPad(canvas) {
  if(dlg.open)return;
  target=canvas;
  const session=++padSession;
  ownFullscreen=false;
  pointer=null;
  pc.clearRect(0,0,PAD_WIDTH,PAD_HEIGHT);
  pc.drawImage(canvas,0,0);
  ink=canvas.dataset.ink==='1';
  document.getElementById('sigTitle').textContent=canvas.getAttribute('aria-label');
  dlg.showModal();
  fitPad();
  refitPad();
  if(!matchMedia('(pointer:coarse)').matches)return;
  try {
    if(!document.fullscreenElement&&dlg.requestFullscreen) {
      await dlg.requestFullscreen();
      if(session!==padSession) {
        if(document.fullscreenElement===dlg)await document.exitFullscreen();
        return;
      }
      ownFullscreen=true;
    }
    if(session===padSession&&screen.orientation?.lock)await screen.orientation.lock('landscape');
  } catch {
    // The layout also supports manual rotation.
  }
}
function erasePad() {
  pc.clearRect(0,0,PAD_WIDTH,PAD_HEIGHT);
  ink=false;
  pointer=null;
}
export function closePad(save) {
  if(save&&!ink) {
    alert('Bitte zuerst unterschreiben.');
    return;
  }
  if(save&&target) {
    clearSig(target);
    target.getContext('2d').drawImage(pad,0,0);
    target.dataset.ink='1';
    target.dispatchEvent(new Event('keymanager-signature',{bubbles:true}));
  }
  padSession++;
  target=null;
  pointer=null;
  erasePad();
  try {screen.orientation?.unlock?.();} catch {}
  if(ownFullscreen&&document.fullscreenElement===dlg) document.exitFullscreen().catch(()=>{});
  ownFullscreen=false;
  dlg.close();
}
function point(event) {
  const box=pad.getBoundingClientRect();
  return [(event.clientX-box.left)*PAD_WIDTH/box.width,(event.clientY-box.top)*PAD_HEIGHT/box.height];
}
pc.lineWidth=5;
pc.lineCap='round';
pc.lineJoin='round';
pc.strokeStyle='#111';
pad.onpointerdown=event=>{
  if(pointer!==null)return;
  event.preventDefault();
  pointer=event.pointerId;
  pad.setPointerCapture(pointer);
  const [x,y]=point(event);
  pc.beginPath();
  pc.moveTo(x,y);
  pc.lineTo(x+.1,y+.1);
  pc.stroke();
  ink=true;
};
pad.onpointermove=event=>{
  if(pointer!==event.pointerId)return;
  pc.lineTo(...point(event));
  pc.stroke();
};
pad.onpointerup=pad.onpointercancel=pad.onlostpointercapture=event=>{
  if(pointer===event.pointerId)pointer=null;
};
dlg.addEventListener('cancel',event=>{event.preventDefault();closePad(false);});
document.getElementById('erasePad').onclick=erasePad;
document.getElementById('cancelPad').onclick=()=>closePad(false);
document.getElementById('savePad').onclick=()=>closePad(true);

const qdlg=document.getElementById('qrDialog');
const qvideo=document.getElementById('qrVideo');
const qstatus=document.getElementById('qrStatus');
let stream=null,scanSession=0;
function releaseCamera() {
  stream?.getTracks().forEach(track=>track.stop());
  stream=null;
  qvideo.srcObject=null;
}
export function stopQR() {
  scanSession++;
  releaseCamera();
  if(qdlg.open)qdlg.close();
}
qdlg.addEventListener('cancel',event=>{event.preventDefault();stopQR();});
window.addEventListener('pagehide',stopQR);
document.getElementById('cancelQR').onclick=stopQR;

export async function startQR(onScan,{title='QR-Code scannen',fallback='Alternativ Bilddatei oder manuelle Eingabe verwenden.'}={}) {
  if(qdlg.open)return;
  const session=++scanSession;
  document.getElementById('qrTitle').textContent=title;
  qstatus.textContent='Kamera wird gestartet …';
  qdlg.showModal();
  let detector=null;
  try {
    if(!navigator.mediaDevices?.getUserMedia)throw Error('Kamera benötigt HTTPS und einen unterstützten Browser.');
    if('BarcodeDetector' in window) {
      try {detector=new BarcodeDetector({formats:['qr_code']});} catch {}
    }
    const media=await navigator.mediaDevices.getUserMedia({video:{facingMode:{ideal:'environment'},width:{ideal:1280}},audio:false});
    if(session!==scanSession) {media.getTracks().forEach(track=>track.stop());return;}
    stream=media;
    qvideo.srcObject=media;
    await qvideo.play();
    if(session!==scanSession)return;
  } catch(error) {
    if(session===scanSession) {
      releaseCamera();
      qstatus.textContent=error.message+' '+fallback;
    }
    return;
  }
  qstatus.textContent='QR-Code vor die Kamera halten.';
  const canvas=document.createElement('canvas'),ctx=canvas.getContext('2d',{willReadFrequently:true});
  async function frame() {
    if(session!==scanSession)return;
    let raw='';
    if(qvideo.readyState>=2) {
      const {videoWidth,videoHeight}=qvideo;
      if(!videoWidth||!videoHeight){setTimeout(tick,180);return;}
      const scale=Math.min(1,1280/videoWidth,720/videoHeight);
      const w=Math.max(1,Math.floor(videoWidth*scale)),h=Math.max(1,Math.floor(videoHeight*scale));
      if(canvas.width!==w||canvas.height!==h){canvas.width=w;canvas.height=h;}
      ctx.drawImage(qvideo,0,0,w,h);
      if(detector) {
        try {raw=(await detector.detect(canvas))[0]?.rawValue;} catch {detector=null;}
      }
      if(!detector) {
        const image=ctx.getImageData(0,0,w,h);
        raw=globalThis.jsQR(image.data,w,h,{inversionAttempts:'dontInvert'})?.data;
      }
    }
    if(session!==scanSession)return;
    if(raw) {
      stopQR();
      try {await onScan(raw);} catch(error) {alert(error.message);}
    } else setTimeout(tick,180);
  }
  function tick() {
    frame().catch(()=>{
      if(session!==scanSession)return;
      qstatus.textContent='QR-Code noch nicht lesbar.';
      setTimeout(tick,250);
    });
  }
  tick();
}
