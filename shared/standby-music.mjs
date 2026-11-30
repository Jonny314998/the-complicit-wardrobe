import {MUSIC_LEVELS} from './music-levels.mjs';

// One player belongs to the outer page, so replacing a standby iframe does not
// replace the media element that the visitor already allowed to play.
export function createStandbyMusic({AudioClass,document:doc,requestFrame,cancelFrame,now,level=MUSIC_LEVELS.standby}){
 const music=new AudioClass();music.src='/the-complicit-wardrobe/standby/assets/audio/times-gaze-preview.mp3';music.preload='auto';music.loop=true;music.volume=level;
 const listeners=new Set();let active=false,unlocked=false,disposed=false,fade=0,generation=0,error=null;
 const state=()=>({active,playing:!music.paused&&!music.ended,muted:music.muted,volume:music.volume,time:music.currentTime||0,unlocked,error});
 function notify(){const value=state();if(doc.body)doc.body.dataset.standbyAudio=JSON.stringify(value);for(const fn of listeners)fn(value)}
 function cancelFade(){generation++;cancelFrame(fade);fade=0}
 async function play(){
  if(disposed||!active)return false;
  try{await music.play();unlocked=true;error=null;if(!active){music.pause();return false}notify();return true}
  catch(cause){error=cause.name||cause.message;notify();return false}
 }
 async function setActive(value,{fadeSeconds=1.5}={}){
  if(disposed)return false;value=!!value;
  if(value===active){if(value&&music.paused)return play();return true}
  cancelFade();active=value;
  if(!active){music.pause();music.volume=level;notify();return true}
  music.muted=false;music.volume=fadeSeconds>0?0:level;const ticket=generation;
  if(!await play()){music.volume=level;notify();return false;}
  if(ticket!==generation||!active)return false;
  if(fadeSeconds<=0){music.volume=level;notify();return true}
  const start=now();function tick(){if(disposed||!active||ticket!==generation)return;const p=Math.min(1,(now()-start)/(fadeSeconds*1000));music.volume=level*(p*p*(3-2*p));if(p<1)fade=requestFrame(tick);else{fade=0;notify()}}fade=requestFrame(tick);return true;
 }
 async function prime(){
  if(disposed)return false;if(active)return music.paused?play():true;if(unlocked)return true;
  music.volume=0;try{await music.play();unlocked=true;error=null;if(!active){music.pause();music.volume=level}notify();return true}catch(cause){error=cause.name||cause.message;notify();return false}
 }
 const visibility=()=>{if(!active||disposed)return;if(doc.hidden){cancelFade();music.pause();music.volume=level;notify()}else play()};
 doc.addEventListener('visibilitychange',visibility);
 const reflect=()=>{if(!disposed)notify()};for(const type of ['playing','pause','ended','error','timeupdate'])music.addEventListener(type,reflect);
 const api={setActive,prime,get state(){return state()},subscribe(fn){listeners.add(fn);fn(state());return()=>listeners.delete(fn)},toggle(){music.muted=!music.muted;notify()},dispose(){if(disposed)return;disposed=true;cancelFade();music.pause();music.removeAttribute('src');music.load();doc.removeEventListener('visibilitychange',visibility);listeners.clear()}};
 return api;
}

export function getStandbyMusic(view=window){
 let owner=view;try{if(view.top.location.origin===view.location.origin)owner=view.top}catch{}
 if(!owner.ExperienceStandbyMusic){owner.ExperienceStandbyMusic=createStandbyMusic({AudioClass:owner.Audio,document:owner.document,requestFrame:fn=>owner.requestAnimationFrame(fn),cancelFrame:id=>owner.cancelAnimationFrame(id),now:()=>owner.performance.now()});owner.addEventListener('pagehide',()=>owner.ExperienceStandbyMusic.dispose(),{once:true})}
 return owner.ExperienceStandbyMusic;
}
