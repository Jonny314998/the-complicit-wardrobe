import {FilesetResolver,HandLandmarker} from './vision/vision_bundle.mjs';

// Prepare inference and compile its runtime before the study is shown. Opening
// the camera still happens only on entry into the chosen, visible study.
export async function prepareHandTracking(confidence=.42) {
  document.body.dataset.gestureEngine='preparing';
  try {
    const files=await FilesetResolver.forVisionTasks('/the-complicit-wardrobe/shared/vision/wasm');
    const tracker=await HandLandmarker.createFromOptions(files,{
      baseOptions:{modelAssetPath:'/the-complicit-wardrobe/shared/vision/hand_landmarker.task',delegate:'GPU'},
      runningMode:'VIDEO',numHands:1,
      minHandDetectionConfidence:confidence,minHandPresenceConfidence:confidence,minTrackingConfidence:confidence,
    });
    document.body.dataset.gestureEngine='ready';
    addEventListener('pagehide',()=>tracker.close(),{once:true});
    return tracker;
  } catch(error) {
    document.body.dataset.gestureEngine='unavailable';
    console.warn('Gesture engine could not prepare.',error);
    return null;
  }
}
