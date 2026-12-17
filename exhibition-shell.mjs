import {getStandbyMusic} from './shared/standby-music.mjs';
import {visionService} from './shared/vision-service.mjs';
import './shared/sequence-cache.mjs';
const music=getStandbyMusic(),vision=visionService();music.setActive(true,{fadeSeconds:0});
window.ExhibitionResources={liveRenderers:0,created:0,disposed:0,highWater:0};
// One transfer per source per exhibition tab. Only bytes live in the shell.
// Players, playheads, audio and visitor choices still start fresh every round.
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

const carouselJobs=new Map(),carouselURLs=new Set();
let quality;
async function transferCarousel(file,expected){
 const controller=new AbortController();
 let timer;
 const renew=()=>{clearTimeout(timer);timer=setTimeout(()=>controller.abort(),30000);};
 renew();
 try{
  const response=await fetch(new URL('./characters/turntable/assets/animation/'+file,import.meta.url),{signal:controller.signal,priority:'low'});
  if(!response.ok)throw Error('Carousel HTTP '+response.status);
  const reader=response.body.getReader(),parts=[];
  let length=0;
  for(;;){
   const {done,value}=await reader.read();
   if(done)break;
   length+=value.length;
   if(length>expected){controller.abort();throw Error('Unexpected carousel size');}
   parts.push(value);renew();
  }
  if(length!==expected)throw Error('Incomplete carousel transfer');
  if(file.endsWith('.bin')){
    const buffer=await new Blob(parts).arrayBuffer();
    if(new DataView(buffer).getUint32(0,true)!==0x31484357)throw Error('Invalid carousel map');
    return buffer;
  }
  const url=URL.createObjectURL(new Blob(parts,{type:'video/mp4'}));
  carouselURLs.add(url);return url;
 }finally{clearTimeout(timer);}
}
function asset(file,size){
 if(!carouselJobs.has(file)){
  const request=transferCarousel(file,size);
  carouselJobs.set(file,request);
  request.catch(()=>carouselJobs.delete(file));
 }
 return carouselJobs.get(file);
}
const media=window.ExhibitionCarousel={
 quality:()=>quality??=chooseMovie(),
 movie:high=>high?asset('carousel-60.mp4',84782419):asset('carousel-compatible.mp4',34770680),
 hits:()=>asset('carousel-hit.bin',16666084),
 warm(){
  if(navigator.connection?.saveData)return;
  this.quality().then(high=>this.movie(high)).then(()=>this.hits()).then(()=>{
   // During an idle opening, let the browser warm its own HTTP cache.
   // No hidden renderer or camera, and never hold up the visitor's first tap.
   const host=window.ExperienceHost;
   if(host?.active!=='standby'||host.view.document.body.dataset.pending)return;
   const hint=document.createElement('link');
   hint.rel='prefetch';hint.fetchPriority='low';
   hint.href=new URL('./studio/modules/silhouette/assets/mannequin.glb',import.meta.url);
   document.head.append(hint);
  }).catch(()=>{});
 }
};
addEventListener('pagehide',e=>{
 if(e.persisted)return;
 for(const url of carouselURLs)URL.revokeObjectURL(url);
 carouselURLs.clear();carouselJobs.clear();
});
let cycle=null,recycling=false;
const shell=window.ExhibitionShell={
 attach(host){if(cycle?.contentWindow===host.view)window.ExperienceHost=host;},
 ready(source){if(source!==cycle?.contentWindow)return;cycle.style.opacity='1';document.body.dataset.exhibitionState='running';recycling=false;window.openingView?.ready();if(!carouselJobs.size)setTimeout(()=>media.warm(),800);},
 restart(source){if(recycling||source!==cycle?.contentWindow)return;recycling=true;
  document.body.dataset.exhibitionState='renewing';music.setActive(true,{fadeSeconds:1.5});
  const previous=cycle;previous.contentWindow.ExperienceLifecycle?.dispose();window.ExperienceHost=null;vision.reset();
  const count=Number(sessionStorage.getItem('wardrobe-exhibition-visits')||0)+1;sessionStorage.setItem('wardrobe-exhibition-visits',String(count));
  previous.remove();mount();
 }
};
function mount(){
 window.openingView?.begin();
 cycle=document.createElement('iframe');cycle.id='exhibition-cycle';cycle.allow='camera; autoplay';cycle.title='共谋的衣橱 / The Complicit Wardrobe';cycle.src='experience-cycle.html?v=carousel17c';cycle.style.opacity='0';document.body.append(cycle);
 document.body.dataset.exhibitionVisits=sessionStorage.getItem('wardrobe-exhibition-visits')||'0';
}
addEventListener('message',event=>{if(event.origin!==location.origin||event.source!==cycle?.contentWindow)return;if(event.data?.type==='exhibition:ready')shell.ready(event.source);if(event.data?.type==='exhibition:restart')shell.restart(event.source);});
mount();
