let tracker;
self.onmessage=async event=>{
 const data=event.data;
 if(data.type==='init'){
  try{
   const {FilesetResolver,HandLandmarker}=await import(data.visionUrl);
   const files=await FilesetResolver.forVisionTasks(data.wasmUrl);
   const options={canvas:new OffscreenCanvas(256,256),baseOptions:{modelAssetPath:data.modelUrl,delegate:'GPU'},runningMode:'VIDEO',numHands:1,minHandDetectionConfidence:.34,minHandPresenceConfidence:.34,minTrackingConfidence:.34};
   let delegate='GPU';try{tracker=await HandLandmarker.createFromOptions(files,options);}catch{delegate='CPU';tracker=await HandLandmarker.createFromOptions(files,{...options,canvas:new OffscreenCanvas(256,256),baseOptions:{...options.baseOptions,delegate:'CPU'}});}
   self.postMessage({type:'ready',delegate});
  }catch(error){self.postMessage({type:'error',message:error.message});}
  return;
 }
 if(data.type==='frame'){
  const started=performance.now();
  try{const result=tracker.detectForVideo(data.frame,data.timestamp);self.postMessage({type:'result',id:data.id,landmarks:result.landmarks,elapsedMs:performance.now()-started});}
  catch(error){self.postMessage({type:'error',id:data.id,message:error.message});}
  finally{data.frame.close();}
 }
};
