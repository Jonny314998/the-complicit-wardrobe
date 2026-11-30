(()=>{
 let owner=window;try{if(top.location.origin===location.origin)owner=top}catch{}
 if(owner!==window&&owner.ExperienceFoley){window.ExperienceFoley=owner.ExperienceFoley;return}
 if(window.ExperienceFoley)return;
 const APPROVED=Object.freeze({hanger:true,stitch:true});
 const names={stitch:'stitch-tighten.wav',hanger:'hanger-settle.wav'},bytes=new Map(),buffers=new Map(),voices=new Set(),counts={stitch:0,hanger:0};let context=null,decoding=null,muted=false;
 const prepared=Promise.all(Object.entries(names).map(async([key,file])=>{const response=await fetch('/the-complicit-wardrobe/shared/foley/'+file);if(!response.ok)throw Error(file);bytes.set(key,await response.arrayBuffer())}));prepared.catch(()=>{});
 function mark(){if(document.body){document.body.dataset.foleyCounts=JSON.stringify(counts);document.body.dataset.foleyContext=context?.state||'unprimed';document.body.dataset.foleyMuted=String(muted)}}
 function ensure(){if(context)return;const Audio=window.AudioContext||window.webkitAudioContext;if(!Audio)return;context=new Audio({latencyHint:'interactive'});const master=context.createGain();master.gain.value=.82;const filter=context.createBiquadFilter();filter.type='lowpass';filter.frequency.value=2400;filter.Q.value=.5;const limiter=context.createDynamicsCompressor();limiter.threshold.value=-10;limiter.knee.value=14;limiter.ratio.value=3;const analyser=context.createAnalyser();analyser.fftSize=256;master.connect(filter);filter.connect(limiter);limiter.connect(analyser);analyser.connect(context.destination);context.foleyMaster=master;context.foleyAnalyser=analyser;context.onstatechange=mark;decoding=prepared.then(()=>Promise.all([...bytes].map(async([key,data])=>buffers.set(key,await context.decodeAudioData(data.slice(0))))));decoding.catch(()=>{});mark();}
 function prime(){ensure();if(!context)return Promise.resolve();const resume=context.state==='running'?Promise.resolve():context.resume();return resume.then(()=>decoding).then(mark).catch(error=>{if(document.body)document.body.dataset.foleyError=error.message})}
 async function play(name,{offset=0,duration,pan=0}={}){
  if(APPROVED[name]!==true)return null;
  const requested=performance.now();await prime();if(!context||context.state!=='running'||muted||document.hidden||!buffers.has(name)||performance.now()-requested>400)return null;
  const buffer=buffers.get(name),source=context.createBufferSource(),gain=context.createGain(),stereo=context.createStereoPanner();source.buffer=buffer;stereo.pan.value=Math.max(-.7,Math.min(.7,pan));gain.gain.value=name==='stitch'?.66:.78;source.connect(gain);gain.connect(stereo);stereo.connect(context.foleyMaster);
  const remaining=Math.max(0,Math.min(duration??buffer.duration,buffer.duration-offset));if(remaining<=0)return null;
  const voice={source,gain,stereo,stop(){const now=context.currentTime;gain.gain.cancelScheduledValues(now);gain.gain.setTargetAtTime(0,now,.018);try{source.stop(now+.08)}catch{}}};voices.add(voice);source.onended=()=>{voices.delete(voice);source.disconnect();gain.disconnect();stereo.disconnect()};source.start(0,offset,remaining);counts[name]++;mark();return voice;
 }
 const api=window.ExperienceFoley={prepared,prime,play,stopAll(){for(const voice of voices)voice.stop()},setMuted(value){muted=!!value;if(muted)this.stopAll();mark()},get diagnostics(){const samples=context?new Float32Array(256):null;if(samples)context.foleyAnalyser.getFloatTimeDomainData(samples);return{counts:{...counts},state:context?.state||'unprimed',muted,active:voices.size,peak:samples?Math.max(...samples.map(Math.abs)):0}}};
 document.addEventListener('visibilitychange',()=>{if(document.hidden)api.stopAll()});addEventListener('pagehide',()=>{api.stopAll();context?.close().catch(()=>{})},{once:true});
})();
