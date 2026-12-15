import {visionService} from './vision-service.mjs';
export async function prepareHandTracking(confidence=.42){
 document.body.dataset.gestureEngine='preparing';const service=visionService();try{await service.prepare();document.body.dataset.gestureEngine='ready';return {async detectForVideo(video){if(!Experience.active||Experience.visualsPaused||document.hidden)return {landmarks:[]};const result=await service.detect(video,confidence);document.body.dataset.handInferenceMs=service.diagnostics.lastMs.toFixed(1);return result;},close(){}};}catch(error){document.body.dataset.gestureEngine='unavailable';console.warn('Gesture engine could not prepare.',error);return null;}
}
