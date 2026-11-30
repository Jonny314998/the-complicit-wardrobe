export const MUSIC_OVERLAP=1.2;
export const clamp=(value,low=0,high=1)=>Math.max(low,Math.min(high,value));
export const smooth=value=>{const x=clamp(value);return x*x*(3-2*x);};
export function musicFade(value){return .5-.5*Math.cos(Math.PI*clamp(value));}
export function poseSpeed(previous,current,frameCount,seconds){
  if(seconds<=0||seconds>.25||frameCount<2)return 0;
  return Math.abs(current-previous)/(frameCount-1)/seconds;
}
// Same 12% acceleration/braking ramps as the visible mechanical indexing.
export function driveSpeed(progress){
  const ramp=.12,t=clamp(progress);
  if(t<ramp)return smooth(t/ramp);
  if(t>1-ramp)return smooth((1-t)/ramp);
  return 1;
}
