// Time advances through presented frames rather than jumping across a stalled
// event loop. Healthy playback retains the original full 1500ms duration.
export function createPresentationClock(){
 let key=null,previous=0,elapsed=0,lastT=0;
 return{advance(now,started,from,target,duration){
  if(key!==started){key=started;previous=now;elapsed=0;lastT=0;}
  const delta=now-previous;previous=now;
  if(document.hidden||!Experience.active||Experience.visualsPaused)return lastT;
  elapsed+=delta>80?1000/60:Math.max(0,delta);
  lastT=Math.min(1,elapsed/(duration*Math.max(.15,Math.abs(target-from))));return lastT;
 }};
}
