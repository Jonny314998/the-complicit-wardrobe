// Track input before asynchronous frame decoding starts. A pointer already
// resting over a character must activate it as soon as its player is ready.
let latest=null;
let confirmed=false;
window.addEventListener('character:confirmed',()=>{confirmed=true;});
const subscribers=new Set();
function move(event) {
  if(confirmed)return;
  if(event.pointerType==='touch')return;
  latest={clientX:event.clientX,clientY:event.clientY,pointerType:event.pointerType||'mouse'};
  for(const s of subscribers)s.move(latest);
}
function leave(){if(confirmed)return;latest=null;for(const s of subscribers)s.leave();}
window.addEventListener('pointermove',move,{capture:true,passive:true});
window.addEventListener('mousemove',move,{capture:true,passive:true});
document.documentElement.addEventListener('pointerleave',leave);
window.addEventListener('blur',leave);
window.addEventListener('pointerdown',event=>{if(!confirmed&&event.pointerType==='touch')for(const s of subscribers)s.touch(event);},{capture:true,passive:true});
window.addEventListener('pageshow',()=>{if(latest)for(const s of subscribers)s.move(latest);});
export function registerHover(move,leave,touch){
  const subscriber={move,leave,touch};subscribers.add(subscriber);
  if(latest)move(latest);
  return ()=>subscribers.delete(subscriber);
}
