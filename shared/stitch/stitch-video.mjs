const ROOT=new URL('./',import.meta.url),manifest=fetch(new URL('video-manifest.json',ROOT)).then(r=>{if(!r.ok)throw Error('Stitch video manifest');return r.json()});
const ease=n=>{n=Math.max(0,Math.min(1,n));return n*n*(3-2*n)};
export class StitchVideo {
 constructor(overlay){
  this.overlay=overlay;this.ready=manifest;this.seconds=0;this.media=document.createElement('div');this.media.className='stitch-media';this.video=document.createElement('video');this.video.muted=true;this.video.playsInline=true;this.video.preload='auto';this.video.disablePictureInPicture=true;this.video.setAttribute('aria-hidden','true');this.media.append(this.video);overlay.append(this.media);
  this.canvas=document.createElement('canvas');this.canvas.className='stitch-canvas';this.canvas.setAttribute('aria-hidden','true');overlay.append(this.canvas);this.ctx=this.canvas.getContext('2d');this.resize();addEventListener('resize',()=>this.resize());
  this.video.addEventListener('ended',()=>{this.holdAt=performance.now();});
  document.addEventListener('visibilitychange',()=>{if(document.hidden){this.video.pause();this.hiddenAt=performance.now();}else if(this.running){if(this.holdAt)this.holdAt+=performance.now()-(this.hiddenAt||performance.now());else this.video.play().catch(()=>{});}});
 }
 resize(){const w=Math.min(1920,Math.round(Math.min(innerWidth,innerHeight*16/9)*Math.min(devicePixelRatio||1,1.25)));this.canvas.width=Math.max(1,w);this.canvas.height=Math.max(1,Math.round(w*9/16));this.scale=w/1920;}
 async prepare(key,motion,language){
  this.key=key;this.motion=motion;this.language=language;this.holdAt=0;this.finished=false;this.frames=0;this.totalMs=0;this.maxMs=0;this.fallback=null;this.lastVideoTime=-1;this.lastProgressAt=0;this.recovering=false;this.playbackError=null;this.media.hidden=false;this.canvas.hidden=false;delete this.overlay.dataset.videoFallback;
  try{
   const data=await manifest;this.entry=data.entries[key];if(!this.entry)throw Error('Missing video '+key);this.duration=data.duration;
   const[x,y,w,h]=data.crop;Object.assign(this.video.style,{left:x/19.2+'%',top:y/10.8+'%',width:w/19.2+'%',height:h/10.8+'%'});
   this.video.pause();
   const file=new URL(this.entry.file,ROOT).href;
   this.video.src=top.ExhibitionLabels?await top.ExhibitionLabels.get(key).catch(()=>file):file;
   this.video.load();
   await new Promise((resolve,reject)=>{const timeout=setTimeout(()=>finish(Error('Video preparation timed out')),4000);const loaded=()=>finish(),failed=()=>finish(Error('Video could not decode'));const finish=error=>{clearTimeout(timeout);this.video.removeEventListener('loadedmetadata',loaded);this.video.removeEventListener('error',failed);error?reject(error):resolve()};this.video.addEventListener('loadedmetadata',loaded,{once:true});this.video.addEventListener('error',failed,{once:true});if(this.video.readyState>=1)finish();});
   this.canvas.dataset.backend='h264-prerendered';this.canvas.dataset.points=String(this.entry.points);
  }catch(error){
   await this.useFallback(error);
  }
 }
 async useFallback(error){
  this.video.pause();this.media.hidden=true;this.canvas.hidden=true;
  let timer,candidate,cancelled=false;
  const limit=new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error('Stitch fallback timeout')),5500);});
  const prepare=async()=>{
   const {StitchCanvas}=await import('./stitch-canvas.mjs');
   if(cancelled)return;
   candidate=new StitchCanvas(this.overlay);await candidate.ready;
   if(!cancelled)await candidate.prepare(this.key,this.motion,this.language);
  };
  try{
   await Promise.race([prepare(),limit]);
   this.fallback=candidate;this.overlay.dataset.videoFallback=error.message;
  }catch(e){
   cancelled=true;candidate?.observer.disconnect();candidate?.canvas.remove();
   throw e;
  }finally{clearTimeout(timer);}
 }
 async start(){this.running=true;this.started=performance.now();this.holdAt=0;if(this.fallback)return;let timer;try{await Promise.race([this.video.play(),new Promise((_,reject)=>timer=setTimeout(()=>reject(Error('Video playback did not start')),2500))]);}catch(error){await this.useFallback(error);this.started=performance.now();}finally{clearTimeout(timer);}}
 clock(now){
  if(this.playbackError)throw this.playbackError;
  if(this.fallback&&!this.recovering)return(now-this.started)/1000;
  const time=this.video.currentTime;
  if(this.running&&!this.holdAt&&this.video.ended)this.holdAt=now;
  if(document.hidden){this.lastProgressAt=now;return time;}
  if(this.lastVideoTime!==time||!this.lastProgressAt){this.lastVideoTime=time;this.lastProgressAt=now;}
  if(this.running&&!this.holdAt&&!this.recovering&&now-this.lastProgressAt>1500){
   this.recovering=true;this.useFallback(Error('Video stalled; continuing with stitched canvas')).then(()=>{this.started=performance.now()-time*1000;this.recovering=false;}).catch(error=>{this.playbackError=error;});
  }
  return this.holdAt?this.duration+(now-this.holdAt)/1000:time;
 }
 stop(){this.running=false;this.video.pause();if(this.fallback){this.fallback.canvas.remove();this.fallback.observer.disconnect();this.fallback=null;}}
 draw(seconds){
  if(this.recovering)return;
  if(this.fallback)return this.fallback.draw(seconds);const p=ease((seconds-1)/1.5);if(p===1&&this.finished)return;this.finished=p===1;
  const started=performance.now(),ctx=this.ctx,a=this.entry.anchorData,w=(1-p)*Math.sin(seconds*.85+this.entry.anchorPhase),ax=a[0]+a[1]*p+a[2]*w,ay=a[3]+a[4]*p+a[5]*w,[tx,ty]=this.motion.tangent,nx=-ty,ny=tx,distance=16+68*p,slack=6+18*(1-p),ex=ax+tx*distance+nx*5,ey=ay+ty*distance+ny*5,intro=ease((seconds-.08)/.55);
  ctx.setTransform(1,0,0,1,0,0);ctx.clearRect(0,0,this.canvas.width,this.canvas.height);ctx.setTransform(this.scale,0,0,this.scale,0,0);ctx.translate(960,540);ctx.scale(.96,.96);ctx.translate(-960,-540);ctx.lineCap='round';ctx.globalAlpha=intro;
  const tail=new Path2D();tail.moveTo(ax,ay);tail.bezierCurveTo(ax+tx*distance*.34+nx*slack,ay+ty*distance*.34+ny*slack,ex-tx*distance*.28+nx*slack*.3,ey-ty*distance*.28+ny*slack*.3,ex,ey);ctx.strokeStyle=this.language==='zh'?'#762533':'#4b3d35';ctx.lineWidth=1.5;ctx.stroke(tail);ctx.save();ctx.translate(-.3,-.3);ctx.strokeStyle=this.language==='zh'?'#b36e69':'#a49080';ctx.lineWidth=.35;ctx.stroke(tail);ctx.restore();
  ctx.save();ctx.translate(ex+tx*42,ey+ty*42);ctx.rotate(Math.atan2(ty,tx)+Math.PI);const needle=new Path2D('M-42 0L46 -1.9Q51 0 46 1.9Z'),metal=ctx.createLinearGradient(-42,-2,50,2);for(const[at,c]of [[0,'#5e5144'],[.3,'#e8dfc9'],[.5,'#897b64'],[.7,'#eee6d1'],[1,'#6d5b46']])metal.addColorStop(at,c);ctx.globalAlpha=.25*intro;ctx.translate(1.5,3);ctx.fillStyle='#201711';ctx.fill(needle);ctx.translate(-1.5,-3);ctx.globalAlpha=intro;ctx.fillStyle=metal;ctx.fill(needle);ctx.fillStyle='#68594b';ctx.beginPath();ctx.ellipse(42,0,3.2,.7,0,0,Math.PI*2);ctx.fill();ctx.restore();ctx.globalAlpha=1;
  const cost=performance.now()-started;this.frames++;this.totalMs+=cost;this.maxMs=Math.max(this.maxMs,cost);Object.assign(this.canvas.dataset,{frames:String(this.frames),meanDrawMs:(this.totalMs/this.frames).toFixed(2),maxDrawMs:this.maxMs.toFixed(2)});
 }
}
