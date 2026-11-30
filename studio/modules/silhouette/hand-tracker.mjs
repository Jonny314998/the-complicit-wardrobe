export async function prepareContourTracking(){
 let worker,waiting=null,sequence=0,localTracker=null;
 const fallback=async()=>{
  worker?.terminate();worker=null;
  if(!localTracker){const {prepareHandTracking}=await import('../../../shared/hand-tracking.mjs');localTracker=await prepareHandTracking(.34);}
  if(!localTracker)throw Error('Gesture engine unavailable');
  document.body.dataset.contourTracking='main-thread-fallback';return localTracker;
 };
 try{
  if(typeof Worker!=='function'||typeof createImageBitmap!=='function')throw Error('Worker video transfer unavailable');
  worker=new Worker(new URL('./hand-worker.js?v=20261130-direct',import.meta.url));
  await new Promise((resolve,reject)=>{
   const timeout=setTimeout(()=>reject(Error('Worker gesture engine timed out')),25000);
   worker.onerror=event=>{clearTimeout(timeout);reject(Error(event.message||'Worker could not start'));waiting?.reject(Error(event.message||'Worker stopped'));waiting=null;};
   worker.onmessage=event=>{
    const data=event.data;
    if(data.type==='ready'){clearTimeout(timeout);document.body.dataset.contourTracking='worker-'+data.delegate.toLowerCase();document.body.dataset.gestureEngine='ready';resolve();}
    else if(data.type==='result'&&waiting?.id===data.id){document.body.dataset.handInferenceMs=data.elapsedMs.toFixed(1);const resolve=waiting.resolve;waiting=null;resolve({landmarks:data.landmarks});}
    else if(data.type==='error'){clearTimeout(timeout);if(waiting){waiting.reject(Error(data.message));waiting=null;}else reject(Error(data.message));}
   };
   const vision=new URL('../../../shared/vision/',import.meta.url);
   worker.postMessage({type:'init',visionUrl:new URL('vision_bundle.mjs',vision).href,wasmUrl:new URL('wasm',vision).href,modelUrl:new URL('hand_landmarker.task',vision).href});
  });
 }catch(error){document.body.dataset.contourWorkerError=error.message;await fallback();}
 addEventListener('pagehide',()=>{worker?.terminate();localTracker?.close();waiting?.reject(Error('Study closed'));waiting=null;},{once:true});
 return {async detectForVideo(video,timestamp){
  if(!worker)return (await fallback()).detectForVideo(video,timestamp);
  try{
   const width=Math.min(video.videoWidth||640,320),height=Math.round(width*(video.videoHeight||480)/(video.videoWidth||640));
   const frame=await createImageBitmap(video,{resizeWidth:width,resizeHeight:height,resizeQuality:'low'}),id=++sequence;
   return await new Promise((resolve,reject)=>{waiting={id,resolve,reject};worker.postMessage({type:'frame',id,frame,timestamp},[frame]);});
  }catch(error){document.body.dataset.contourWorkerError=error.message;return (await fallback()).detectForVideo(video,timestamp);}
 }};
}
