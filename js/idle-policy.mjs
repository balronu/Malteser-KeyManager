// Shared selection; the two sessions deliberately use separate storage keys.
export const IDLE_MINUTES=Object.freeze([5,15,30,60,120]);
export function idleMinutes(value,fallback=15,permanent=false){
 const n=value===null||value===undefined||value===''?NaN:Number(value);
 return IDLE_MINUTES.includes(n)||permanent&&n===0?n:fallback;
}
export function idleOptions(permanent=false){
 return [...IDLE_MINUTES.map(n=>[n,n+' Minuten']),...(permanent?[[0,'Dauerhaft verbunden']]:[])];
}
// Only genuine interactions are activity, not transport polling or synthetic events.
export function observeActivity(target,callback){
 for(const type of ['pointerdown','keydown','input','wheel','touchstart']){
  target.addEventListener(type,event=>{if(event.isTrusted)callback(event);},{capture:true,passive:true});
 }
}
