const stage=document.querySelector('#stage');
function fit(){const scale=Math.max(innerWidth/2048,innerHeight/1152);stage.style.transform=`translate(${(innerWidth-2048*scale)/2}px,${(innerHeight-1152*scale)/2}px) scale(${scale})`;}
fit();window.addEventListener('resize',fit);
try{await Promise.all([...document.images].map(image=>image.decode()));document.body.dataset.ready='true';}catch(error){parent.postMessage({type:'experience:error',reason:'gallery'},location.origin);}
window.addEventListener('pageshow',fit);
window.addEventListener('pagehide',event=>{if(!event.persisted){window.removeEventListener('resize',fit);window.removeEventListener('pageshow',fit);}});
