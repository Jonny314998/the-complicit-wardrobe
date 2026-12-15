import {MUSIC_LEVELS} from '/the-complicit-wardrobe/shared/music-levels.mjs';
import {MUSIC_OVERLAP,clamp,musicFade,poseSpeed} from './audio-motion.mjs';
import {FACING as outfit} from './third/scene/outfit-look-config.js';
import {FACING as blue} from './third/scene/blue-look-config.js';
import {FACING as stone} from './third/scene/stone-look-config.js';
import {FACING as scarf} from './third/scene/scarf-look-config.js';
import {FACING as heibai} from './third/scene/heibai-look-config.js';
import {FACING as two} from './third/scene/character-two-look-config.js';
import {FACING as red} from './third/scene/center-red-look-config.js';
import {FACING as far} from './third/scene/far-right-look-config.js';

const frameCounts={'facing-outfit':outfit.frames,'facing-blue':blue.frames,'facing-stone':stone.frames,'facing-scarf':scarf.frames,'facing-heibai':heibai.frames,'facing-two':two.frames,'facing-center-red':red.frames,'facing-far-right':far.frames};
const files={music:'music.wav',leather:'leather.wav',swing:'swing.wav',rolling:'gears.wav',engage:'engage.wav',lock:'settle.wav',confirm:'confirm.wav'};
const base=new URL('./assets/approved-audio/',import.meta.url);
const fadeIn=Float32Array.from({length:65},(_,i)=>musicFade(i/64));
const fadeOut=Float32Array.from(fadeIn,value=>1-value);
const MIX={music:MUSIC_LEVELS.characters,leather:.64,swing:.23,rolling:.22,engage:.50,lock:.45,confirm:.40};

export class CharacterSoundscape {
  constructor(){
    this.active=false;this.ready=false;this.phase='gallery';this.context=null;
    this.buffers=new Map();this.heads=new Map();this.poses=new Map();this.clips=new Set();this.fx=new Set();
    this.focusId=null;this.mechanical=null;this.mechanicalState=null;this.observers=[];this.inputDocuments=new WeakSet();
    this.muted=false; // New approved mix starts audible; M remains available.
    this.counts={turn:0,reset:0,engage:0,lock:0,loops:0};
    document.body.dataset.audio='preparing';
    this.prepared=this.prepare();
    this.prepared.catch(error=>this.disableAudio(error));
    this.timer=setInterval(()=>this.tick(),25);
    this.attachInput(document);
    document.addEventListener('visibilitychange',()=>{
      if(!this.context||this.context.state==='closed')return;
      if(document.hidden){this.stopHeads();this.stopSwing();this.stopMechanical();this.context.suspend();}
      else if(this.active)this.unlock();
    });
    addEventListener('pagehide',()=>this.dispose(),{once:true});
  }
  disableAudio(error){
    this.unavailable=true;this.ready=false;
    document.body.dataset.audio='unavailable';document.body.dataset.audioError=error.message;
  }
  async prepare(){
    const Decoder=window.OfflineAudioContext||window.webkitOfflineAudioContext;
    if(!Decoder||!(window.AudioContext||window.webkitAudioContext))throw Error('Web Audio unavailable');
    const decoder=new Decoder(2,1,48000);
    const results=await Promise.all(Object.entries(files).map(async([name,file])=>{
      const response=await fetch(new URL(file,base));if(!response.ok)throw Error(`Audio ${file}: ${response.status}`);
      const buffer=await decoder.decodeAudioData(await response.arrayBuffer());
      return [name,buffer];
    }));
    if(this.unavailable||this.disposed)return;
    for(const [name,buffer] of results)this.buffers.set(name,buffer);
    this.ready=true;document.body.dataset.audio='prepared';
    document.body.dataset.audioLoop=JSON.stringify({start:20,end:20+this.buffers.get('music').duration,overlap:MUSIC_OVERLAP,period:this.buffers.get('music').duration-MUSIC_OVERLAP});
    if(this.active)this.unlock();
  }
  attachInput(doc){
    if(!doc||this.inputDocuments.has(doc))return;
    this.inputDocuments.add(doc);
    doc.addEventListener('pointerdown',()=>this.unlock(),{capture:true,passive:true});
    doc.addEventListener('keydown',event=>{
      if(!this.active)return;
      this.unlock();
      if(event.key.toLowerCase()==='m'&&!event.repeat){this.muted=!this.muted;localStorage.setItem('wardrobe.audioMuted',String(this.muted));this.setMaster();}
    },{capture:true});
  }
  setActive(value){
    this.active=!!value;
    if(this.active){this.closing=false;this.unlock();this.setMaster(1.2);}
    else if(this.context){
      this.closing=true;this.stopHeads();this.stopSwing();this.stopMechanical();
      const t=this.context.currentTime;
      this.master.gain.cancelScheduledValues(t);this.master.gain.setTargetAtTime(0,t,.16);
      setTimeout(()=>{if(!this.active)this.dispose();},800);
    }
  }
  setPhase(phase){
    this.phase=phase;document.body.dataset.audioPhase=phase;
    if(phase!=='gallery'){this.focusId=null;this.stopHeads();this.stopSwing();}
    if(phase!=='carousel')this.stopMechanical();
  }
  ensureContext(){
    if(!this.context){
      const Context=window.AudioContext||window.webkitAudioContext;
      this.context=new Context({latencyHint:'interactive'});
      const ctx=this.context;
      this.master=ctx.createGain();this.master.gain.value=0;
      this.compressor=ctx.createDynamicsCompressor();this.compressor.threshold.value=-10;this.compressor.knee.value=12;this.compressor.ratio.value=3;
      this.analyser=ctx.createAnalyser();this.analyser.fftSize=512;this.meter=new Float32Array(512);
      this.master.connect(this.compressor);this.compressor.connect(this.analyser);this.analyser.connect(ctx.destination);
      this.effects=ctx.createGain();this.effects.gain.value=1;this.effectsMeter=ctx.createAnalyser();this.effectsMeter.fftSize=512;
      this.effects.connect(this.effectsMeter);this.effectsMeter.connect(this.master);
      this.musicGain=ctx.createGain();this.musicGain.gain.value=MIX.music;this.musicGain.connect(this.master);
      this.room=ctx.createConvolver();const impulse=ctx.createBuffer(2,Math.round(ctx.sampleRate*.28),ctx.sampleRate);
      for(let channel=0;channel<2;channel++){
        const data=impulse.getChannelData(channel);
        for(let i=0;i<data.length;i++)data[i]=(Math.random()*2-1)*Math.exp(-i/data.length*9)*.08;
      }
      this.room.buffer=impulse;this.wet=ctx.createGain();this.wet.gain.value=.045;this.room.connect(this.wet);this.wet.connect(this.master);
      ctx.onstatechange=()=>{document.body.dataset.audioContext=ctx.state;};
      document.body.dataset.audioContext=ctx.state;
      this.nextMusicAt=ctx.currentTime+.035;if(this.active)this.setMaster(1.2);
    }
  }
  prime(){
    if(this.closing||this.disposed||this.unavailable)return;
    try{this.ensureContext();}catch(error){this.context?.close().catch(()=>{});this.context=null;this.disableAudio(error);return;}
    if(this.context.state!=='running')this.context.resume().then(()=>{document.body.dataset.audioPrimed=String(this.context.state==='running');if(this.active)this.tick();}).catch(()=>{document.body.dataset.audioPrimed='false';});
    else document.body.dataset.audioPrimed='true';
  }
  unlock(){
    if(!this.active||document.hidden||this.closing||this.disposed)return;
    this.prime();
    if(this.ready){document.body.dataset.audio='ready';this.tick();}
  }
  setMaster(seconds=.12){
    if(!this.context)return;const t=this.context.currentTime;
    this.master.gain.cancelScheduledValues(t);this.master.gain.setTargetAtTime(this.muted?0:.78,t,seconds/4);
    document.body.dataset.audioMuted=String(this.muted);
  }
  scheduleMusic(){
    const ctx=this.context,buffer=this.buffers.get('music');
    if(this.nextMusicAt<ctx.currentTime)this.nextMusicAt=ctx.currentTime+.025;
    while(this.nextMusicAt<ctx.currentTime+.25){
      const start=this.nextMusicAt,end=start+buffer.duration,source=ctx.createBufferSource(),gain=ctx.createGain();
      source.buffer=buffer;source.connect(gain);gain.connect(this.musicGain);
      gain.gain.setValueCurveAtTime(fadeIn,start,MUSIC_OVERLAP);
      gain.gain.setValueCurveAtTime(fadeOut,end-MUSIC_OVERLAP,MUSIC_OVERLAP);
      source.start(start);source.stop(end+.002);
      const clip={source,gain};this.clips.add(clip);
      source.onended=()=>{this.clips.delete(clip);source.disconnect();gain.disconnect();};
      this.nextMusicAt+=buffer.duration-MUSIC_OVERLAP;
      document.body.dataset.audioMusic='playing';document.body.dataset.audioLoops=String(++this.counts.loops);
    }
  }
  loop(name,level,pan=0,rate=1){
    const ctx=this.context,source=ctx.createBufferSource(),gain=ctx.createGain(),panner=ctx.createStereoPanner();
    source.buffer=this.buffers.get(name);source.loop=true;source.playbackRate.value=rate;
    gain.gain.value=0;panner.pan.value=pan;
    source.connect(gain);gain.connect(panner);panner.connect(this.effects);panner.connect(this.room);
    const voice={source,gain,panner,level};this.fx.add(voice);
    source.onended=()=>{this.fx.delete(voice);source.disconnect();gain.disconnect();panner.disconnect();};
    source.start(0,Math.random()*source.buffer.duration*.35);
    return voice;
  }
  release(voice,seconds=.06){
    if(voice.stopping)return;voice.stopping=true;
    const t=this.context.currentTime;voice.gain.gain.cancelScheduledValues(t);voice.gain.gain.setTargetAtTime(0,t,seconds/4);
    try{voice.source.stop(t+seconds);}catch{}
  }
  focus(id,entered){
    if(entered){
      this.focusId=id;
      for(const [other,head] of this.heads)if(other!==id){for(const voice of head.voices)this.release(voice,.075);this.heads.delete(other);}
    }else if(this.focusId===id)this.focusId=null;
  }
  attachGallery(doc){
    this.attachInput(doc);
    const stage=doc?.querySelector('#stage');if(!stage)return;
    for(const canvas of stage.querySelectorAll('canvas[data-subframe]'))this.poses.set(canvas.id,{frame:Number(canvas.dataset.subframe),at:performance.now()});
    const observer=new MutationObserver(records=>{
      const canvases=new Set(records.map(record=>record.target));
      for(const canvas of canvases){if(canvas.id==='swing-assembly')this.swingPose(canvas);else this.pose(canvas,doc);}
    });
    observer.observe(stage,{subtree:true,attributes:true,attributeFilter:['data-subframe','data-angle']});this.observers.push(observer);
  }
  pose(canvas,doc){
    const now=performance.now(),frame=Number(canvas.dataset.subframe),previous=this.poses.get(canvas.id);
    this.poses.set(canvas.id,{frame,at:now});
    if(!previous||!this.active||this.phase!=='gallery'||!this.ready||this.context?.state!=='running'||document.hidden)return;
    if(this.focusId&&canvas.id!==this.focusId)return;
    const delta=frame-previous.frame;if(Math.abs(delta)<.0001)return;
    const speed=poseSpeed(previous.frame,frame,frameCounts[canvas.id]||31,(now-previous.at)/1000);
    if(speed<.005)return;
    const rect=canvas.getBoundingClientRect(),pan=clamp((rect.left+rect.width*.5)/doc.defaultView.innerWidth*2-1,-.72,.72);
    const size=clamp(rect.height/doc.defaultView.innerHeight,.3,1);
    let head=this.heads.get(canvas.id);
    if(!head){
      const rate=.95+Math.random()*.1;
      head={voices:[this.loop('leather',MIX.leather,pan,rate)],direction:Math.sign(delta),last:now};
      this.heads.set(canvas.id,head);this.counts[delta>0?'turn':'reset']++;
    }else if(head.direction!==Math.sign(delta)){head.direction=Math.sign(delta);this.counts[delta>0?'turn':'reset']++;}
    head.last=now;
    const strength=Math.sqrt(clamp(speed*1.5))*(.48+.52*size);
    for(const voice of head.voices){voice.gain.gain.setTargetAtTime(voice.level*strength,this.context.currentTime,.022);voice.panner.pan.setTargetAtTime(pan,this.context.currentTime,.05);}
    document.body.dataset.audioPose=canvas.id;document.body.dataset.audioPoseDirection=delta>0?'turn':'reset';document.body.dataset.audioPosePan=pan.toFixed(3);
    document.body.dataset.audioTurns=String(this.counts.turn);document.body.dataset.audioResets=String(this.counts.reset);
  }

  confirm(){
    if(!this.active||!this.ready)return;this.unlock();
    if(this.context?.state==='running'){this.oneShot('confirm',MIX.confirm);document.body.dataset.audioConfirm=String((this.confirmCount||0)+1);this.confirmCount=(this.confirmCount||0)+1;}
  }
  swingPose(assembly){
    const now=performance.now(),angle=Number(assembly.dataset.angle),last=this.swingSample;
    this.swingSample={angle,at:now};
    if(!last||!this.active||!this.ready||this.phase!=='gallery'||this.context?.state!=='running'||document.hidden)return;
    const dt=(now-last.at)/1000,speed=dt>0&&dt<.25?Math.abs(angle-last.angle)/dt:0;
    if(speed<.03)return;
    if(!this.swingVoice)this.swingVoice=this.loop('swing',MIX.swing,-.40,1);
    this.swingLast=now;
    const strength=Math.sqrt(clamp(speed/14));
    this.swingVoice.gain.gain.setTargetAtTime(MIX.swing*strength,this.context.currentTime,.04);
    this.swingVoice.source.playbackRate.setTargetAtTime(.90+.15*strength,this.context.currentTime,.08);
    document.body.dataset.audioSwing='moving';document.body.dataset.audioSwingLevel=strength.toFixed(3);
  }
  stopSwing(){
    if(this.swingVoice){this.release(this.swingVoice,.10);this.swingVoice=null;}
    document.body.dataset.audioSwing='rest';document.body.dataset.audioSwingLevel='0';
  }
  stopHeads(){
    if(!this.context)return;
    for(const head of this.heads.values())for(const voice of head.voices)this.release(voice);
    this.heads.clear();document.body.dataset.audioHeads='0';
  }
  oneShot(name,gain,rate=1){
    const ctx=this.context,source=ctx.createBufferSource(),level=ctx.createGain();
    source.buffer=this.buffers.get(name);source.playbackRate.value=rate;level.gain.value=gain;
    source.connect(level);level.connect(this.effects);level.connect(this.room);source.start();
    const voice={source,gain:level};this.fx.add(voice);
    source.onended=()=>{this.fx.delete(voice);source.disconnect();level.disconnect();};
  }
  drive(state){
    if(!this.active||this.phase!=='carousel'||!this.ready||this.context?.state!=='running'||document.hidden)return;
    const previous=this.mechanicalState;this.mechanicalState={...state,received:performance.now()};
    if(state.moving){
      if(!this.mechanical){
        this.mechanical=[this.loop('rolling',MIX.rolling)];
        this.oneShot('engage',MIX.engage,.80);document.body.dataset.audioEngages=String(++this.counts.engage);
      }
      const speed=clamp(state.speed);
      for(const voice of this.mechanical){voice.gain.gain.setTargetAtTime(voice.level*Math.pow(speed,.65),this.context.currentTime,.022);voice.source.playbackRate.setTargetAtTime(.64+.36*speed,this.context.currentTime,.025);}
      document.body.dataset.audioDrive='rotating';document.body.dataset.audioDriveSpeed=speed.toFixed(3);
    }else{
      if(previous?.moving&&previous.cycle===state.cycle){this.oneShot('lock',MIX.lock,.68);document.body.dataset.audioLocks=String(++this.counts.lock);}
      this.stopMechanical();document.body.dataset.audioDrive='dwell';document.body.dataset.audioDriveSpeed='0.000';
    }
  }
  stopMechanical(){
    if(!this.context)return;
    if(this.mechanical)for(const voice of this.mechanical)this.release(voice,.055);
    this.mechanical=null;
  }
  tick(){
    if(!this.active||!this.ready||this.context?.state!=='running'||this.closing||document.hidden)return;
    this.scheduleMusic();const now=performance.now();
    for(const [id,head] of this.heads)if(now-head.last>85){for(const voice of head.voices)this.release(voice,.06);this.heads.delete(id);}
    if(this.mechanical&&now-this.mechanicalState.received>180)this.stopMechanical();
    if(this.swingVoice&&now-this.swingLast>100)this.stopSwing();
    const duck=(this.heads.size||this.swingVoice)?.60:this.mechanical?.80:1;
    if(this.musicDuck!==duck){this.musicDuck=duck;this.musicGain.gain.setTargetAtTime(MIX.music*duck,this.context.currentTime,duck<1?.04:.18);}
    document.body.dataset.audioHeads=String(this.heads.size);document.body.dataset.audioEffects=String(this.fx.size);
    if(!this.lastMeter||now-this.lastMeter>200){
      this.lastMeter=now;this.analyser.getFloatTimeDomainData(this.meter);let sum=0;for(const value of this.meter)sum+=value*value;
      document.body.dataset.audioLevel=Math.sqrt(sum/this.meter.length).toFixed(5);
      this.effectsMeter.getFloatTimeDomainData(this.meter);sum=0;for(const value of this.meter)sum+=value*value;
      document.body.dataset.audioEffectsLevel=Math.sqrt(sum/this.meter.length).toFixed(5);
    }
  }
  dispose(){
    this.disposed=true;
    clearInterval(this.timer);for(const observer of this.observers)observer.disconnect();
    if(this.context&&this.context.state!=='closed')this.context.close().catch(()=>{});
    this.clips.clear();this.fx.clear();this.heads.clear();this.buffers.clear();document.body.dataset.audioMusic='stopped';
  }
}
