export const settings={period:3.6,angle:.075,drawerTravel:52,response:3.5};
export function bindInput(){
 const hover=new Set(),toggle=new Set(),controller=new AbortController(),opt={signal:controller.signal};
 for(const button of document.querySelectorAll('[data-key]')){
  const k=button.dataset.key;
  button.addEventListener('pointerenter',e=>{if(e.pointerType==='mouse')hover.add(k);},opt);
  button.addEventListener('pointerleave',()=>hover.delete(k),opt);
  button.addEventListener('click',()=>{toggle.has(k)?toggle.delete(k):toggle.add(k);button.setAttribute('aria-pressed',String(toggle.has(k)));},opt);
 }
 function reset(){hover.clear();toggle.clear();document.querySelectorAll('[data-key]').forEach(b=>b.setAttribute('aria-pressed','false'));}
 window.addEventListener('blur',reset,opt);window.addEventListener('keydown',e=>{if(e.key==='Escape')reset();},opt);
 return {active:k=>hover.has(k)||toggle.has(k),dispose:()=>controller.abort()};
}
