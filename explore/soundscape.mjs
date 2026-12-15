import {MUSIC_LEVELS} from '/the-complicit-wardrobe/shared/music-levels.mjs';
const base=new URL('./assets/audio/',import.meta.url);
const files={music:'reverie.mp3',seat:'seat.wav',cloth:'cloth.wav'};
for(const surface of ['stone','carpet'])for(let i=1;i<=8;i++)files[`${surface}-${i}`]=`${surface}-${i}.wav`;

export class WardrobeSoundscape {
 constructor(){
  this.context=null;this.buffers=new Map();this.fx=new Set();this.previousSample={};this.muted=false;this.exiting=false;this.ready=false;this.stepCount=0;this.seatCount=0;this.lastStepTime=0;this.lastMeter=0;this.seatToken=0;
  document.body.dataset.audio='locked';document.body.dataset.audioSteps='0';document.body.dataset.audioSeats='0';
  this.raw=Promise.all(Object.entries(files).map(async([key,file])=>{const response=await fetch(new URL(file,base));if(!response.ok)throw new Error(`Audio ${file}: ${response.status}`);return [key,await response.arrayBuffer()];}));
  this.raw.catch(error=>this.fail(error));
  window.addEventListener('pointerdown',()=>this.unlock(),{capture:true});
  window.addEventListener('keydown',event=>{this.unlock();if(event.key.toLowerCase()==='m'&&!event.repeat){this.muted=!this.muted;this.setMaster();}}, {capture:true});
  document.addEventListener('visibilitychange',()=>{if(!this.context||this.context.state==='closed')return;if(document.hidden){this.stopEffects();this.context.suspend();}else if(!this.exiting)this.context.resume().catch(error=>this.fail(error));});
  window.addEventListener('pagehide',()=>this.stopEffects());
 }
 fail(error){document.body.dataset.audioError=String(error.message||error);console.error('音频加载失败',error);}
 unlock(){
  if(this.exiting)return;
  if(!this.context){
   const Context=window.AudioContext||window.webkitAudioContext;if(!Context)return;
   this.context=new Context({latencyHint:'interactive'});const ctx=this.context;
   this.master=ctx.createGain();this.master.gain.value=this.muted?0:.8;
   this.compressor=ctx.createDynamicsCompressor();this.compressor.threshold.value=-10;this.compressor.knee.value=12;this.compressor.ratio.value=3;
   this.analyser=ctx.createAnalyser();this.analyser.fftSize=512;this.meter=new Float32Array(512);
   this.master.connect(this.compressor);this.compressor.connect(this.analyser);this.analyser.connect(ctx.destination);
   this.musicGain=ctx.createGain();this.musicGain.gain.value=0;this.musicGain.connect(this.master);
   this.room=ctx.createConvolver();const impulse=ctx.createBuffer(2,Math.floor(ctx.sampleRate*.32),ctx.sampleRate);
   for(let channel=0;channel<2;channel++){const data=impulse.getChannelData(channel);for(let i=0;i<data.length;i++)data[i]=(Math.random()*2-1)*Math.exp(-i/data.length*8)*.12;}
   this.room.buffer=impulse;const wet=ctx.createGain();wet.gain.value=.055;this.room.connect(wet);wet.connect(this.master);
   ctx.onstatechange=()=>{document.body.dataset.audioContext=ctx.state;};
   document.body.dataset.audio='loading';
   this.loading=this.raw.then(entries=>Promise.all(entries.map(async([key,bytes])=>{this.buffers.set(key,await ctx.decodeAudioData(bytes.slice(0)));}))).then(()=>{this.ready=true;document.body.dataset.audio='ready';this.startMusic();}).catch(error=>this.fail(error));
  }
  if(this.context.state!=='running')this.context.resume().catch(error=>this.fail(error));
 }
 startMusic(){
  if(this.musicSource||!this.ready||this.exiting)return;
  const ctx=this.context,source=ctx.createBufferSource();source.buffer=this.buffers.get('music');source.loop=true;source.connect(this.musicGain);source.start();
  source.onended=()=>{this.musicSource=null;document.body.dataset.audioMusic='stopped';if(this.exiting){this.buffers.clear();ctx.close().catch(error=>this.fail(error));}};
  this.musicGain.gain.setValueAtTime(0,ctx.currentTime);this.musicGain.gain.linearRampToValueAtTime(MUSIC_LEVELS.explore,ctx.currentTime+2.8);
  this.musicSource=source;document.body.dataset.audioMusic='playing';
 }
 setMaster(){if(this.master){const t=this.context.currentTime;this.master.gain.cancelScheduledValues(t);this.master.gain.setTargetAtTime(this.muted?0:.8,t,.04);}document.body.dataset.audioMuted=String(this.muted);}
 voice(key,{gain=.25,rate=1,pan=0,when=this.context?.currentTime,kind='foley'}={}){
  if(!this.ready||this.context.state!=='running'||!this.buffers.has(key)||this.exiting)return;
  const ctx=this.context,source=ctx.createBufferSource(),level=ctx.createGain(),panner=ctx.createStereoPanner();
  source.buffer=this.buffers.get(key);source.playbackRate.value=rate;panner.pan.value=pan;when=Math.max(ctx.currentTime,when);
  level.gain.setValueAtTime(0,when);level.gain.linearRampToValueAtTime(gain,when+.006);
  source.connect(level);level.connect(panner);panner.connect(this.master);panner.connect(this.room);
  const voice={source,level,kind,stopping:false};this.fx.add(voice);
  source.onended=()=>{this.fx.delete(voice);source.disconnect();level.disconnect();panner.disconnect();document.body.dataset.audioFxActive=String(this.fx.size);};
  source.start(when);document.body.dataset.audioFxActive=String(this.fx.size);return voice;
 }
 step(contact,surface,speed){
  if(!this.ready||this.context?.state!=='running'||this.exiting||speed<.04||document.hidden)return;
  let index=1+Math.floor(Math.random()*8);if(index===this.previousSample[surface])index=index%8+1;this.previousSample[surface]=index;
  const strength=Math.max(.3,Math.min(1,Math.sqrt(speed/.96))),gain=(surface==='carpet'?.22:.28)*strength*(.94+Math.random()*.12);
  this.voice(`${surface}-${index}`,{gain,rate:.98+Math.random()*.04,pan:contact.foot===0?-.055:.055,kind:'step'});
  const t=this.context.currentTime;document.body.dataset.audioStepInterval=this.lastStepTime?(t-this.lastStepTime).toFixed(3):'';this.lastStepTime=t;
  document.body.dataset.audioSteps=String(++this.stepCount);document.body.dataset.audioSurface=surface;document.body.dataset.audioFoot=contact.foot===0?'L':'R';
 }
 stopEffects(kind){
  if(!this.context)return;const t=this.context.currentTime;
  for(const voice of this.fx){if((kind&&voice.kind!==kind)||voice.stopping)continue;voice.stopping=true;voice.level.gain.cancelScheduledValues(t);voice.level.gain.setTargetAtTime(0,t,.018);try{voice.source.stop(t+.07);}catch{}}
 }
 stopFootsteps(){this.stopEffects('step');}
 seat(sitting,durationMs){
  this.stopFootsteps();const token=++this.seatToken;
  if(!this.context)return;const began=this.context.currentTime,contactAt=began+durationMs/1000*.72;
  const play=()=>{
   if(token!==this.seatToken||this.exiting||document.hidden)return;
   const now=this.context.currentTime;if(now>contactAt+.25)return;
   this.voice('cloth',{gain:sitting?.085:.11,when:Math.max(now,began+.1)});
   if(sitting){this.voice('seat',{gain:.30,when:Math.max(now,contactAt-.21)});document.body.dataset.audioSeats=String(++this.seatCount);}
   this.musicGain.gain.setTargetAtTime(MUSIC_LEVELS.explore*(sitting?.94:1),now,.7);
  };
  if(this.ready)play();else this.loading?.then(play);
 }
 enterNextStage(){
  this.exiting=true;this.seatToken++;this.stopEffects();
  if(this.context&&this.musicGain){const t=this.context.currentTime;this.musicGain.gain.cancelScheduledValues(t);this.musicGain.gain.setTargetAtTime(0,t,.35);if(this.musicSource){try{this.musicSource.stop(t+1.5);}catch{}}}
  document.body.dataset.audioMusic='fading';
 }
 dispose(){this.exiting=true;this.seatToken++;this.stopEffects();try{this.musicSource?.stop()}catch{}this.context?.close().catch(()=>{});}
 tick(now){
  if(!this.analyser||now-this.lastMeter<200)return;this.lastMeter=now;this.analyser.getFloatTimeDomainData(this.meter);let energy=0;for(const sample of this.meter)energy+=sample*sample;
  document.body.dataset.audioLevel=Math.sqrt(energy/this.meter.length).toFixed(5);
 }
}
