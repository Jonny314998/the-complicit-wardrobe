import {MUSIC_LEVELS} from '/the-complicit-wardrobe/shared/music-levels.mjs';
import {clamp} from './rope-motion.mjs';
export const MIX={studio:MUSIC_LEVELS.studio,layering:.24,colour:.245,materials:.225,silhouette:.235,paper:.54,mechanical:.26,fabric:.48,elastic:.46,confirm:.32};
const ROOT=new URL('./assets/audio/',import.meta.url);
const assets={studio:'music-studio-manami-single-v4.mp3',paper:'fx-paper.mp3',mechanical:'fx-mechanical-continuous.mp3',fabric:'fx-fabric.mp3',elastic:'fx-elastic-gentle.mp3',confirm:'confirm.wav'};
const musicNames=new Set(['studio','layering','colour','materials','silhouette']);
export class StudioSoundscape{
 constructor({AudioContextClass=globalThis.AudioContext||globalThis.webkitAudioContext,fetcher=globalThis.fetch,body=document.body}={}){
  this.AudioContextClass=AudioContextClass;this.body=body;this.bytes=new Map();this.buffers=new Map();this.music=new Map();this.fx=new Map();this.offsets=new Map();
  this.scene='studio';this.active=false;this.muted=false;this.visible=!document.hidden;this.disposed=false;this.motion={};this.peaks={};this.fxStarts={};this.stops=new Set();this.counts={transitions:0,motion:0,confirm:0};
  this.prepared=Promise.all(Object.entries(assets).map(async([name,file])=>{
   const response=await fetcher(new URL(file,ROOT));if(!response.ok)throw Error(`${name}: HTTP ${response.status}`);
   this.bytes.set(name,await response.arrayBuffer());
  })).then(async()=>{this.body.dataset.audioAssets='ready';if(this.context)await this.decode();return true;}).catch(error=>{this.body.dataset.audioError=error.message;this.body.dataset.audio='unavailable';return false;});
  this.prepared.catch(()=>{});
  this.visibility=()=>{this.visible=!document.hidden;this.reconcile();};document.addEventListener('visibilitychange',this.visibility);
  this.key=event=>{if(this.active&&event.code==='KeyM'&&!event.repeat){this.muted=!this.muted;this.setMaster(this.active&&this.visible?.82:0,.18);}};
  addEventListener('keydown',this.key);
  this.timer=setInterval(()=>this.tick(),40);
 }
 ensureContext(){
  if(this.context||this.disposed)return;
  const ctx=this.context=new this.AudioContextClass({latencyHint:'interactive'});
  this.master=ctx.createGain();this.master.gain.value=0;
  const compressor=this.compressor=ctx.createDynamicsCompressor();compressor.threshold.value=-8;compressor.knee.value=12;compressor.ratio.value=2.5;
  this.analyser=ctx.createAnalyser();this.analyser.fftSize=512;this.samples=new Float32Array(512);
  this.fxAnalyser=ctx.createAnalyser();this.fxAnalyser.fftSize=512;this.fxSamples=new Float32Array(512);this.fxAnalyser.connect(this.master);
  this.master.connect(compressor);compressor.connect(this.analyser);this.analyser.connect(ctx.destination);
  ctx.onstatechange=()=>{this.body.dataset.audioContext=ctx.state;};
  this.body.dataset.audioContext=ctx.state;
 }
 prime(){
  if(this.disposed)return;
  if(!this.AudioContextClass){this.body.dataset.audio='unavailable';return;}
  try{this.ensureContext();}catch(error){this.body.dataset.audioError=error.message;this.context?.close().catch(()=>{});this.context=null;return;}
  const resume=this.context.state==='running'?Promise.resolve():this.context.resume();
  resume.then(()=>this.prepared).then(ok=>ok?this.decode():null).then(()=>{if(!this.ready)return;this.body.dataset.audioPrimed='true';this.reconcile();}).catch(error=>{this.body.dataset.audioError=error.message;});
 }
 decode(){
  if(!this.context)return Promise.resolve();
  if(!this.decoding)this.decoding=Promise.all([...this.bytes].map(async([name,data])=>{this.buffers.set(name,await this.context.decodeAudioData(data.slice(0)));})).then(()=>{this.ready=true;this.body.dataset.audio='ready';});
  return this.decoding;
 }
 setMaster(level,seconds=.15){
  if(!this.context)return;const t=this.context.currentTime,p=this.master.gain;
  p.cancelScheduledValues(t);p.setTargetAtTime(this.muted?0:level,t,seconds/4);this.body.dataset.audioMuted=String(this.muted);
 }
 setActive(value){this.active=!!value;this.reconcile();}
 reconcile(){
  if(!this.context||!this.ready||this.context.state!=='running')return;
  const audible=this.active&&this.visible&&!this.disposed;
  this.setMaster(audible?.82:0,audible?1:.55);
  if(audible){this.changeScene(this.scene);}
  else{for(const voice of this.music.values())this.retireMusic(voice,.5,true);for(const voice of this.fx.values())this.releaseFx(voice,.12);this.motion={};}
 }
 // Analytical envelopes let interrupted fades continue from their current level.
 valueAt(voice,time){const e=voice.envelope;if(!e)return 0;const p=clamp((time-e.at)/e.duration),shape=e.to>=e.from?Math.sin(p*Math.PI/2):1-Math.cos(p*Math.PI/2);return e.from+(e.to-e.from)*shape;}
 fade(voice,target,seconds){
  const ctx=this.context,t=ctx.currentTime,from=this.valueAt(voice,t),p=voice.gain.gain;
  p.cancelScheduledValues(t);p.setValueAtTime(from,t);
  const curve=Float32Array.from({length:65},(_,i)=>from+(target-from)*(target>=from?Math.sin(i/64*Math.PI/2):1-Math.cos(i/64*Math.PI/2)));
  p.setValueCurveAtTime(curve,t,Math.max(.01,seconds));voice.envelope={from,to:target,at:t,duration:seconds};
 }
 changeScene(name){
  if(!musicNames.has(name))return;const changed=this.scene!==name;this.scene=name;
  this.body.dataset.audioScene=name;this.body.dataset.audioMusic='studio';
  if(changed){this.motion={};for(const effect of this.fx.values())this.releaseFx(effect,.12);}
  if(!this.context||!this.ready||!this.active||!this.visible||this.context.state!=='running')return;
  const t=this.context.currentTime;
  // Every study shares this one running music source. Its playhead, gain and
  // loop remain unchanged while only the interaction-effect scene changes.
  const musicName='studio';
  let voice=this.music.get(musicName);
  if(voice){
   if(voice.stopTimer){clearTimeout(voice.stopTimer);this.stops.delete(voice.stopTimer);voice.stopTimer=null;}
   if(voice.retiring){voice.retiring=false;this.fade(voice,MIX.studio,2);}
   return;
  }
  const source=this.context.createBufferSource(),gain=this.context.createGain();source.buffer=this.buffers.get(musicName);source.loop=true;gain.gain.value=0;source.connect(gain);gain.connect(this.master);
  const offset=(this.offsets.get(musicName)||0)%source.buffer.duration;
  voice={name:musicName,source,gain,offset,started:t,envelope:{from:0,to:0,at:t,duration:1}};this.music.set(musicName,voice);
  source.onended=()=>{source.disconnect();gain.disconnect();};source.start(t,offset);this.fade(voice,MIX.studio,2);
  this.counts.transitions++;
 }
 retireMusic(voice,seconds,force=false){
  if(voice.retiring&&!force)return;
  if(voice.stopTimer){clearTimeout(voice.stopTimer);this.stops.delete(voice.stopTimer);voice.stopTimer=null;}
  voice.retiring=true;this.fade(voice,0,seconds);
  voice.stopTimer=setTimeout(()=>{this.stops.delete(voice.stopTimer);voice.stopTimer=null;this.stopMusic(voice);},seconds*1000+30);this.stops.add(voice.stopTimer);
 }
 stopMusic(voice){
  if(this.music.get(voice.name)!==voice)return;
  if(voice.stopTimer){clearTimeout(voice.stopTimer);this.stops.delete(voice.stopTimer);voice.stopTimer=null;}
  this.offsets.set(voice.name,(voice.offset+this.context.currentTime-voice.started)%voice.source.buffer.duration);
  try{voice.source.stop();}catch{}this.music.delete(voice.name);
 }
 makeFx(name){
  let voice=this.fx.get(name);if(voice&&!voice.stopping)return voice;
  const ctx=this.context,source=ctx.createBufferSource(),gain=ctx.createGain(),pan=ctx.createStereoPanner();
  source.buffer=this.buffers.get(name);source.loop=true;gain.gain.value=0;source.connect(gain);gain.connect(pan);pan.connect(this.fxAnalyser);
  voice={name,source,gain,pan};this.fx.set(name,voice);this.fxStarts[name]=(this.fxStarts[name]||0)+1;source.start(0,0);
  source.onended=()=>{if(this.fx.get(name)===voice)this.fx.delete(name);source.disconnect();gain.disconnect();pan.disconnect();};return voice;
 }
 releaseFx(voice,seconds=.2){
  if(voice.stopping)return;voice.stopping=true;const t=this.context.currentTime;
  voice.gain.gain.cancelScheduledValues(t);voice.gain.gain.setTargetAtTime(0,t,seconds/4);try{voice.source.stop(t+seconds);}catch{}
 }
 motionSample(module,data){
  if(!this.active||!this.visible||module!==this.scene)return;
  this.motion[module]={at:performance.now(),speed:clamp(data.speed),stretch:clamp(data.stretch,-1,1),tension:clamp(data.tension),pan:clamp(data.pan,-.7,.7)};
  this.counts.motion++;
 }
 confirm(){
  if(!this.ready||!this.active||!this.visible||!this.context||this.context.state!=='running')return;
  const source=this.context.createBufferSource(),gain=this.context.createGain();source.buffer=this.buffers.get('confirm');gain.gain.value=MIX.confirm;source.connect(gain);gain.connect(this.fxAnalyser);source.start();source.onended=()=>{source.disconnect();gain.disconnect();};this.counts.confirm++;
 }
 tick(){
  if(!this.context||!this.ready||this.disposed)return;
  const ctx=this.context,now=performance.now(),audible=this.active&&this.visible&&ctx.state==='running';
  const sample=this.motion[this.scene],fresh=sample&&now-sample.at<220;
  const speed=fresh?sample.speed:0;
  const levels={paper:0,mechanical:0,fabric:0,elastic:0};
  if(audible){
   if(this.scene==='colour')levels.mechanical=MIX.mechanical*(.45+.55*speed);
   if(this.scene==='layering'&&speed>.012)levels.paper=MIX.paper*Math.pow(speed,.65);
   if(this.scene==='materials'&&speed>.012)levels.fabric=MIX.fabric*Math.pow(speed,.7);
   if(this.scene==='silhouette'&&speed>.016)levels.elastic=MIX.elastic*Math.pow(speed,.75)*(sample?.stretch<0?.70:1);
  }
  for(const [name,level] of Object.entries(levels)){
   let voice=this.fx.get(name);
   if(level>0){
    if(!voice||voice.stopping)voice=this.makeFx(name);voice.lastMotion=now;
    const release=name==='elastic'?.09:.045;
    voice.gain.gain.setTargetAtTime(level,ctx.currentTime,release);
    voice.pan.pan.setTargetAtTime(name==='mechanical'?0:(sample?.pan||0),ctx.currentTime,.10);
    const rate=name==='elastic'?.82+.12*speed+.035*(sample?.tension||0):name==='mechanical'?.83+.12*speed:.92+.10*speed;
    voice.source.playbackRate.setTargetAtTime(rate,ctx.currentTime,.16);
   }else if(voice&&!voice.stopping){
    voice.gain.gain.setTargetAtTime(0,ctx.currentTime,name==='elastic'?.085:.05);
    if(!voice.lastMotion||now-voice.lastMotion>450)this.releaseFx(voice,.16);
   }
  }
  this.analyser.getFloatTimeDomainData(this.samples);this.fxAnalyser.getFloatTimeDomainData(this.fxSamples);
  const rms=a=>Math.sqrt(a.reduce((sum,x)=>sum+x*x,0)/a.length);
  const fxRms=rms(this.fxSamples);this.peaks[this.scene]=Math.max(this.peaks[this.scene]||0,fxRms);
  Object.assign(this.body.dataset,{audioRms:rms(this.samples).toFixed(5),audioFxRms:fxRms.toFixed(5),audioFxPeaks:JSON.stringify(this.peaks),audioFxStarts:JSON.stringify(this.fxStarts),audioScene:this.scene,audioMusicVoices:String(this.music.size),audioEffects:[...this.fx].filter(([,v])=>!v.stopping).map(([n])=>n).join(','),audioMotion:String(speed.toFixed(4)),audioMotionSamples:String(this.counts.motion),audioConfirmCount:String(this.counts.confirm),audioTransitions:String(this.counts.transitions)});
 }
 dispose(){
  if(this.disposed)return;this.disposed=true;clearInterval(this.timer);for(const timer of this.stops)clearTimeout(timer);this.stops.clear();
  document.removeEventListener('visibilitychange',this.visibility);removeEventListener('keydown',this.key);
  for(const v of [...this.music.values()])this.stopMusic(v);for(const v of this.fx.values())this.releaseFx(v,.04);
  if(this.context)this.context.close().catch(()=>{});
 }
}
