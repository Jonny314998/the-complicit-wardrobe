(()=>{const module=location.pathname.split('/').filter(Boolean).at(-2);let done=false,timer,pendingLayeringRecord=null;const send=selection=>{if(done)return;done=true;parent.postMessage({type:'atelier:completed',module,selection},location.origin)};
addEventListener('message',e=>{if(e.source!==parent||e.origin!==location.origin||e.data?.type!=='atelier:record'||done)return;
try{if(module==='colour'){const value=JSON.parse(document.body.dataset.colorSelection||'null');if(!value)throw Error('色盘正在载入，请稍候');clearTimeout(timer);send({...value,roles:{inner:'colour',middle:'lightness',outer:'temperature'},confirmation:'personal-preference-button'});}
if(module==='layering'){const result=globalThis.PublicWardrobeData?.finalize('personal-preference-button');if(result)send(result.record);else if(pendingLayeringRecord)send({...pendingLayeringRecord,completionReason:'personal-preference-button'});else{const order=(document.body.dataset.order||'').split(',').filter(Boolean),removed=(document.body.dataset.removed||'').split(',').filter(Boolean);if(!order.length)throw Error('纸样正在载入，请稍候');const visible=order.filter(x=>!removed.includes(x));send({module:'layering',completionReason:'personal-preference-button',final:{order,removed,visible,front:visible.at(-1)||null}});}}
if(module==='silhouette')dispatchEvent(new CustomEvent('atelier:capture-contour'));
}catch(error){parent.postMessage({type:'atelier:record-error',message:error.message},location.origin)}});
if(module==='layering'){
addEventListener('public-wardrobe:data-saved',()=>{const records=JSON.parse(localStorage.getItem('public-wardrobe-layering-records-v1')||'[]');if(records.length)pendingLayeringRecord=records.at(-1)});
addEventListener('layering:restacked',()=>{if(pendingLayeringRecord?.completionReason==='hand-withdrawn')send(pendingLayeringRecord)});
}
if(module==='silhouette')addEventListener('mannequin-structure-captured',e=>send(e.detail));
if(module==='colour'){const touched=new Set();let used=null;const cancel=()=>clearTimeout(timer);document.addEventListener('pointerdown',()=>{cancel();used=document.body.dataset.activeRing||null},false);addEventListener('colorwheel:change',e=>{if(!used)return;touched.add(used);used=null;cancel();if(touched.size===3){const selection={...e.detail,roles:{inner:'colour',middle:'lightness',outer:'temperature'}};timer=setTimeout(()=>{if(!document.body.dataset.activeRing)send(selection)},2500)}});document.addEventListener('visibilitychange',()=>{if(document.hidden)cancel()});}
})();

