// This adds a still-hand confirmation without changing the approved hand mapping.
export function createContourSettle({holdMs=2000,freshMs=450}={}){
 const tolerance={amount:.025,regionY:.025,side:.035,angle:.075};
 let anchor=null,since=0,lastSample=0,issued=false;
 const reset=()=>{anchor=null;since=0;lastSample=0;issued=false;};
 return {reset,observe(input,now){
  if(!input){reset();return;}
  const changed=!anchor||now-lastSample>freshMs||Object.keys(tolerance).some(key=>{
   const delta=key==='angle'?Math.atan2(Math.sin(input[key]-anchor[key]),Math.cos(input[key]-anchor[key])):input[key]-anchor[key];
   return !Number.isFinite(delta)||Math.abs(delta)>tolerance[key];
  });
  if(changed){anchor={...input};since=now;issued=false;}lastSample=now;
 },tick(now){
  if(!anchor||issued||now-lastSample>freshMs||now-since<holdMs)return null;
  issued=true;return {source:'hand-still',stableHoldMs:holdMs,handAbsentMs:0};
 },remaining(now){return anchor&&now-lastSample<=freshMs?Math.max(0,holdMs-(now-since)):null;}};
}
