const moduleName=Experience.role.split(':')[1];
let previous=new Map(),last=0;
function send(data){if(Experience.active)parent.postMessage({type:'atelier:audio-motion',module:moduleName,...data},location.origin);}
function frame(now){
 requestAnimationFrame(frame);if(now-last<35)return;const dt=(now-last)/1000;last=now;
 if(!Experience.active||document.hidden){previous.clear();return;}
 if(moduleName==='colour'){
  const angles=JSON.parse(document.body.dataset.ringAngles||'[]');let speed=0;
  for(let i=0;i<angles.length;i++){const old=previous.get(i);if(old!==undefined&&dt<.3)speed=Math.max(speed,Math.abs(angles[i]-old)/dt/2);previous.set(i,angles[i]);}
  send({speed:Math.min(1,speed),pan:0});return;
 }
 if(moduleName!=='layering')return;
 const intro=document.body.classList.contains('intro-active');
 const elements=document.querySelectorAll(intro?'.introPattern':'.pattern:not(.is-removed)');
 const next=new Map();let sum=0,pan=0,count=0;
 for(const el of elements){
  const r=el.getBoundingClientRect(),p=[r.x+r.width/2,r.y+r.height/2,r.width,r.height],old=previous.get(el);next.set(el,p);
  if(old&&dt<.3){sum+=Math.hypot(p[0]-old[0],p[1]-old[1])+.3*Math.hypot(p[2]-old[2],p[3]-old[3]);count++;pan+=(p[0]/innerWidth-.5)*1.4;}
 }
 previous=next;send({speed:Math.min(1,sum/Math.max(1,count)/Math.max(1,innerWidth)/Math.max(.01,dt)*7),pan:count?pan/count:0});
}
Experience.onActive(()=>{previous.clear();last=0;});
addEventListener('layering:action',()=>{if(Experience.active)send({speed:.35,pan:0});});
addEventListener('keydown',event=>{if(Experience.active&&event.code==='KeyM'&&!event.repeat)parent.postMessage({type:'atelier:audio-mute',module:moduleName},location.origin);});
requestAnimationFrame(frame);
