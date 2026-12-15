// One inference engine per experience window; hand coordinates and study rules stay local.
export function visionService(){
 let owner=window;try{if(top.location.origin===location.origin)owner=top}catch{}
 if(owner.ExperienceVision)return owner.ExperienceVision;
 let worker=null,ready=null,pending=null,serial=0,closed=false,lastFrame=0,fallback=null,lastConfidence=null;
 const diagnostics={engines:0,backend:'idle',frames:0,lastMs:0,recoveries:0};
 const mark=()=>{if(owner.document.body){owner.document.body.dataset.visionEngines=String(diagnostics.engines);owner.document.body.dataset.visionBackend=diagnostics.backend;}};
 function fail(error){if(pending){clearTimeout(pending.timer);pending.reject(error);pending=null;}}
 function recover(error){fail(error);worker?.terminate();worker=null;fallback?.close();fallback=null;ready=null;diagnostics.backend='recovering';diagnostics.recoveries++;mark();}
 async function init(){
  if(closed)throw Error('Vision engine closed');if(ready)return ready;
  diagnostics.engines=1;diagnostics.backend='preparing';mark();
  ready=(async()=>{
   try{
    worker=new owner.Worker(new URL('./vision-worker.mjs',import.meta.url));
    await new Promise((resolve,reject)=>{const timer=setTimeout(()=>reject(Error('Vision preparation timed out')),25000);worker.onmessage=({data})=>{if(data.type==='ready'){clearTimeout(timer);diagnostics.backend='worker-'+data.delegate.toLowerCase();mark();resolve();}else if(data.type==='result'&&pending?.id===data.id){const task=pending;pending=null;clearTimeout(task.timer);diagnostics.frames++;diagnostics.lastMs=data.elapsedMs;task.resolve({landmarks:data.landmarks});}else if(data.type==='error'){const error=Error(data.message);if(pending)recover(error);else{clearTimeout(timer);reject(error)}}};worker.onerror=event=>{const error=Error(event.message||'Vision worker stopped');clearTimeout(timer);reject(error);fail(error);};worker.postMessage({type:'init',base:new URL('./vision/',import.meta.url).href});});
   }catch(error){diagnostics.workerError=error.message;if(owner.document.body)owner.document.body.dataset.visionWorkerError=error.message;worker?.terminate();worker=null;diagnostics.backend='main-thread-fallback';mark();const {FilesetResolver,HandLandmarker}=await import('./vision/vision_bundle.mjs');const files=await FilesetResolver.forVisionTasks(new URL('./vision/wasm',import.meta.url).href);fallback=await HandLandmarker.createFromOptions(files,{baseOptions:{modelAssetPath:new URL('./vision/hand_landmarker.task',import.meta.url).href,delegate:'CPU'},runningMode:'VIDEO',numHands:1,minHandDetectionConfidence:.34,minHandPresenceConfidence:.34,minTrackingConfidence:.34});}
  })();return ready;
 }
 const service={diagnostics,prepare:init,async detect(video,confidence){
  await init();if(closed)throw Error('Vision engine closed');if(pending)throw Error('Vision frame busy');
  // Camera frames are 30 Hz; a 120/240 Hz display must not multiply inference work.
  const interval=33-(performance.now()-lastFrame);if(interval>0)await new Promise(r=>setTimeout(r,interval));lastFrame=performance.now();
  if(fallback){if(lastConfidence!==confidence){await fallback.setOptions({minHandDetectionConfidence:confidence,minHandPresenceConfidence:confidence,minTrackingConfidence:confidence});lastConfidence=confidence;}return fallback.detectForVideo(video,performance.now());}
  const width=Math.min(video.videoWidth||640,320),height=Math.round(width*(video.videoHeight||480)/(video.videoWidth||640)),frame=await createImageBitmap(video,{resizeWidth:width,resizeHeight:height,resizeQuality:'low'}),id=++serial;
  return new Promise((resolve,reject)=>{const timer=setTimeout(()=>{if(pending?.id===id)recover(Error('Hand frame timed out'));},1800);pending={id,resolve,reject,timer};try{worker.postMessage({type:'frame',id,frame,confidence},[frame]);}catch(error){frame.close();recover(error);}});
 },reset(){if(!closed){recover(Error('Visitor round finished'));diagnostics.backend='idle';diagnostics.engines=0;mark();}},close(){closed=true;worker?.terminate();fallback?.close();fail(Error('Experience closed'));diagnostics.engines=0;}};
 owner.ExperienceVision=service;owner.addEventListener('pagehide',()=>service.close(),{once:true});return service;
}
visionService();
