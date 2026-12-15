// Explicit retirement is used before removing a scene, rather than relying on
// Safari to promptly collect a detached iframe and its GPU/media resources.
(()=>{
 let disposed=false;const renderers=new Set(),callbacks=new Set();
 const metrics=()=>{try{return top.ExhibitionResources}catch{return null}};
 const api=window.ExperienceLifecycle={
  ownRenderer(renderer){if(disposed){renderer.dispose();renderer.forceContextLoss();return renderer;}if(!renderers.has(renderer)){renderers.add(renderer);const m=metrics();if(m){m.created++;m.liveRenderers++;m.highWater=Math.max(m.highWater,m.liveRenderers);}}return renderer;},
  releaseRenderer(renderer){if(!renderer)return;if(renderers.delete(renderer)){const m=metrics();if(m){m.disposed++;m.liveRenderers--;}}renderer.setAnimationLoop(null);renderer.dispose();renderer.forceContextLoss();},
  onDispose(callback){if(disposed){callback();return()=>{};}callbacks.add(callback);return()=>callbacks.delete(callback);},
  dispose(){if(disposed)return;disposed=true;
   try{window.Experience?.setActive(false)}catch{}
   for(const child of document.querySelectorAll('iframe'))try{child.contentWindow.ExperienceLifecycle?.dispose()}catch{}
   for(const callback of callbacks)try{callback()}catch(error){console.warn('Scene cleanup',error)}callbacks.clear();
   for(const media of document.querySelectorAll('video,audio')){media.pause();if(media.srcObject){window.ExperienceCamera?.release?.(media.srcObject);media.srcObject.getTracks().forEach(track=>track.stop());media.srcObject=null;}media.removeAttribute('src');media.load();}
   for(const renderer of [...renderers])api.releaseRenderer(renderer);
   for(const canvas of document.querySelectorAll('canvas')){canvas.width=1;canvas.height=1;}
   document.body.dataset.sceneDisposed='true';
  },get disposed(){return disposed;}
 };
 addEventListener('pagehide',()=>api.dispose(),{once:true});
})();
