// Yield work without depending on requestAnimationFrame: Safari throttles
// concealed prewarming frames. Keep all original geometry/material settings.
export function createScenePreparation(){
 const start=performance.now(),phases=[];let budgetAt=start,disposed=false;
 window.ExperienceLifecycle?.onDispose(()=>{disposed=true;});
 async function yieldTask(){if(disposed)throw Error('Scene closed');await new Promise(r=>setTimeout(r,8));budgetAt=performance.now();if(disposed)throw Error('Scene closed');}
 async function checkpoint(name){phases.push({name,at:Math.round(performance.now()-start)});document.body.dataset.scenePreparation=JSON.stringify(phases);await yieldTask();}
 const uploaded=new WeakSet();
 async function prepareRenderer(renderer,scene,camera){
  const textures=new Set();scene.traverse(o=>{for(const m of Array.isArray(o.material)?o.material:[o.material])if(m)for(const value of Object.values(m))if(value?.isTexture)textures.add(value);});
  for(const texture of textures){if(uploaded.has(texture))continue;renderer.initTexture(texture);uploaded.add(texture);await yieldTask();}
  await checkpoint('textures-uploaded');
  // KHR_parallel_shader_compile lets the driver compile without holding up
  // the visible standby animation. Three.js handles unsupported drivers.
  await renderer.compileAsync(scene,camera);await checkpoint('shaders-ready');
  const mirrors=[];scene.traverse(o=>{if(o.isReflector)mirrors.push(o);});
  for(const mirror of mirrors){
   const previous=renderer.getRenderTarget();mirror.visible=false;
   try{renderer.setRenderTarget(mirror.getRenderTarget());await renderer.compileAsync(scene,camera);}
   finally{renderer.setRenderTarget(previous);mirror.visible=true;}
   await checkpoint('reflection-shaders-ready');
  }
 }
 return{checkpoint,prepareRenderer,async yieldIfNeeded(){if(performance.now()-budgetAt>=6)await yieldTask();}};
}
