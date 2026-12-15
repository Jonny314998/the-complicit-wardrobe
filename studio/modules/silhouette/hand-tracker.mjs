import {prepareHandTracking} from '../../../shared/hand-tracking.mjs';
export async function prepareContourTracking(){const tracker=await prepareHandTracking(.34);document.body.dataset.contourTracking='shared-single-engine';if(!tracker)throw Error('Gesture engine unavailable');return tracker;}
