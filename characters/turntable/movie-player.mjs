import {driveSpeed} from '../audio-motion.mjs';
// Exact production scene captured at 3K / 60fps. No live models or WebGL
// contexts are needed while a visitor watches the fixed carousel camera.
const stage=document.querySelector('#stage'),status=document.querySelector('#status');
document.querySelector('#stage>img').src='assets/room-without-lamp.png';
document.querySelector('#restoration').style.display='none';document.querySelector('#pole').style.display='none';
const video=document.createElement('video');video.id='model';video.muted=true;video.playsInline=true;video.loop=true;video.preload='auto';video.disablePictureInPicture=true;
video.style.cssText='position:absolute;inset:0;width:100%;height:100%;display:block;z-index:2;opacity:0';
const media=top.ExhibitionCarousel;stage.append(video);
async function chooseMovie(){
 // High-profile level 5.2 at 3K/60 is hardware decoded on newer Macs. Keep a
 // native 2K/60 version for Intel Macs whose decoder tops out at level 5.1.
 let high=true;
 if(navigator.mediaCapabilities?.decodingInfo)try{
  const info=await Promise.race([navigator.mediaCapabilities.decodingInfo({type:'file',video:{contentType:'video/mp4; codecs="avc1.640034"',width:3072,height:1728,bitrate:17000000,framerate:60}}),new Promise(r=>setTimeout(()=>r(null),700))]);
  if(info)high=info.supported&&info.smooth&&info.powerEfficient;
 }catch{}
 return high;
}
let released=false,prepared=false,disposed=false,selected=false,press=null,lastAudioAt=0,lastState='',frameCallback=0,raf=0,loops=0,lastTime=0,shownTime=0,selectionMasks;
let surface=video,recovering=false,currentHigh=false,cancelLoad;
const hits=(media?media.hits():fetch('assets/animation/carousel-hit.bin').then(r=>{if(!r.ok)throw Error('Selection masks unavailable');return r.arrayBuffer()})).then(buffer=>{const header=new DataView(buffer),count=header.getUint32(4,true);if(header.getUint32(0,true)!==0x31484357)throw Error('Selection mask format');return{width:header.getUint16(8,true),height:header.getUint16(10,true),fps:header.getUint16(12,true),offsets:new Uint32Array(buffer,16,count+1),runs:new Uint16Array(buffer,16+(count+1)*4),count};});
function permitted(){return prepared&&released&&Experience.active&&!Experience.visualsPaused&&!document.hidden&&!disposed;}
async function loadMovie(high){
 // The 12-second limit only guards decoding after the file is available.
 let source=high?'assets/animation/carousel-60.mp4':'assets/animation/carousel-compatible.mp4';
 if(media){
   try{source=await media.movie(high);}
   catch(error){if(high)return false;throw error;}
 }
 return new Promise(resolve=>{
  if(disposed)return resolve(false);
  function finish(ok){
   clearTimeout(timer);video.removeEventListener('loadeddata',loaded);video.removeEventListener('error',failed);
   cancelLoad=null;resolve(ok);
  }
  const loaded=()=>finish(true),failed=()=>finish(false),timer=setTimeout(failed,12000);
  cancelLoad=failed;
  video.addEventListener('loadeddata',loaded);video.addEventListener('error',failed);
  try{
   video.src=source;
   video.load();if(video.readyState>=2)loaded();
  }catch{failed();}
 });
}
async function prepareSurface(high,posterOnly=false){
 if(disposed)return;
 currentHigh=!posterOnly&&high&&await loadMovie(true);
 if(currentHigh||(!posterOnly&&await loadMovie(false))){
  if(disposed)return;
  const quality=currentHigh?'3k-60fps':'2k-60fps-compatible';
  document.body.dataset.movieQuality=quality;document.body.dataset.renderMode='prerendered-'+quality;
  video.addEventListener('error',recoverPlayback,{once:true});return;
 }
 if(disposed)return;
 // A dedicated image keeps broken-video chrome off the poster. Its hit map
 // is exactly frame zero, with no fabricated motion events or motor sound.
 const still=new Image();still.src='assets/animation/carousel-poster.png';still.draggable=false;still.alt=Experience.t('八个人偶','Eight mannequins');
 await still.decode();if(disposed)return;
 still.id='model';still.style.cssText=video.style.cssText;
 if(released)still.style.opacity='1';
 else for(const animation of video.getAnimations())animation.effect.target=still;
 video.replaceWith(still);surface=still;video.removeAttribute('src');video.load();
 shownTime=0;Object.assign(document.body.dataset,{movieQuality:'poster',renderMode:'static-poster',playback:'static',motion:'static',stop:'0'});
 delete document.body.dataset.presentedTime;
}
function fail(error){
 if(disposed)return;
 status.textContent=Experience.t('人物载入失败，请刷新重试','Mannequins could not load. Please refresh.');parent.postMessage({type:'experience:error'},location.origin);console.error(error);
}
function stopFrames(){
 if(frameCallback)video.cancelVideoFrameCallback(frameCallback);cancelAnimationFrame(raf);frameCallback=raf=0;
}
function beginFrames(){
 if(surface!==video||disposed)return;
 if(video.requestVideoFrameCallback)frameCallback=video.requestVideoFrameCallback(frame);else raf=requestAnimationFrame(fallbackFrame);sync();
}
async function recoverPlayback(){
 if(recovering||disposed||surface!==video)return;
 recovering=true;video.removeEventListener('error',recoverPlayback);stopFrames();video.pause();
 loops=lastTime=shownTime=0;lastState='';press=null;
 try{await prepareSurface(false,!currentHigh);}catch(error){fail(error);}finally{recovering=false;}
 if(prepared&&surface===video&&!video.error)beginFrames();
}
function report(time){
 if(time+20<lastTime)loops++;lastTime=time;shownTime=time;
 const motion=loops*40+time,index=Math.floor(motion/5),elapsed=motion%5,moving=elapsed<4;
 document.body.dataset.motion=moving?'rotating':'dwell';document.body.dataset.stop=String(index+(moving?0:1));document.body.dataset.presentedTime=time.toFixed(3);
 const now=performance.now(),state=index+':'+moving;
 if(state!==lastState||now-lastAudioAt>40){parent.postMessage({type:'turntable:motion',cycle:index,moving,speed:moving?driveSpeed(elapsed/4):0,elapsed},location.origin);lastState=state;lastAudioAt=now;}
}
function frame(now,metadata){frameCallback=0;if(disposed)return;if(permitted())report(metadata.mediaTime);frameCallback=video.requestVideoFrameCallback(frame);}
function fallbackFrame(){raf=0;if(disposed)return;if(permitted()&&!video.paused)report(video.currentTime);raf=requestAnimationFrame(fallbackFrame);}
function sync(){
 if(recovering||surface!==video)return;
 if(permitted())video.play().catch(error=>{
  if(disposed||recovering||surface!==video||error.name==='AbortError')return;
  if(error.name==='NotSupportedError'||video.error){recoverPlayback();return;}
  document.body.dataset.playback='waiting-for-gesture';
 });else video.pause();
}
const off=Experience.onActive(sync);addEventListener('experience:visual-pause',sync);document.addEventListener('visibilitychange',sync);
addEventListener('message',event=>{if(event.origin!==location.origin||event.source!==parent||event.data?.type!=='turntable-start')return;released=true;loops=0;lastTime=0;shownTime=0;if(surface===video&&!recovering)video.currentTime=0;sync();});
document.addEventListener('pointerdown',()=>{if(surface===video&&permitted()&&video.paused)sync();},{passive:true});
stage.addEventListener('pointerdown',event=>{if(event.target!==surface||recovering)return;press={x:event.clientX,y:event.clientY};});
stage.addEventListener('pointerup',event=>{if(event.target!==surface||recovering)return;
 if(!press||Math.hypot(event.clientX-press.x,event.clientY-press.y)>7||!permitted()||selected)return;press=null;
 const data=selectionMasks,rect=surface.getBoundingClientRect(),x=Math.floor((event.clientX-rect.left)/rect.width*data.width),y=Math.floor((event.clientY-rect.top)/rect.height*data.height),f=Math.min(data.count-1,Math.floor(shownTime*data.fps)),runs=data.runs.subarray(data.offsets[f],data.offsets[f+1]);
 let outfit=0;for(let i=0;i<runs.length;i+=4){if(runs[i]>y)break;if(runs[i]===y&&x>=runs[i+1]&&x<runs[i+2]){outfit=runs[i+3];break;}}
 if(!outfit)return;const record={outfit,selectedAt:new Date().toISOString(),stop:document.body.dataset.stop};
 try{localStorage.setItem('wardrobe.selectedCharacter',JSON.stringify(record));}catch{return;}
 selected=true;document.body.dataset.selectedCharacter=String(outfit);parent.postMessage({type:'character:selected',selection:record},location.origin);
});
window.ExperienceLifecycle?.onDispose(()=>{disposed=true;cancelLoad?.();video.removeEventListener('error',recoverPlayback);off();removeEventListener('experience:visual-pause',sync);document.removeEventListener('visibilitychange',sync);stopFrames();video.pause();video.removeAttribute('src');video.load();});
try{
 [selectionMasks]=await Promise.all([hits,(media?media.quality():chooseMovie()).then(high=>prepareSurface(high))]);
 if(!disposed){
  prepared=true;document.body.dataset.characters='8';document.body.dataset.discs='8';document.body.dataset.lamp='ready';status.textContent='';
  if(!recovering)beginFrames();
 }
}catch(error){fail(error);}
