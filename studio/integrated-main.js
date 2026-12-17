import {choiceContext} from './choice-context.mjs';
import {installChoiceReview} from './choice-review.mjs';
import {installGarmentGeneration} from "../shared-garments/studio-demo.mjs?v=curtain17b";
import {StudioSoundscape} from './soundscape.mjs';
const studioSound=new StudioSoundscape();
window.ExperienceAudio={prime:()=>studioSound.prime()};
addEventListener('pagehide',()=>studioSound.dispose(),{once:true});
window.ExperienceLifecycle?.onDispose(()=>studioSound.dispose());
for(const type of ['pointerdown','keydown'])document.addEventListener(type,event=>{if(event.isTrusted&&Experience.active)studioSound.prime();},{capture:true,passive:true});
const panel=document.querySelector('#detail'),room=document.querySelector('#room'),notice=document.querySelector('#notice');
const modules=['layering','colour','materials','silhouette'],pool=new Map(),prepared=new Set(),used=new Set();
let requested=null;const materialReceipts=new Map();
let current=null,frame=null,returning=false,noticeTimer;
const round=parent===window?AtelierRound.begin():AtelierRound.ensure(),roundId=round.id;
const names={layering:['层叠特写','Layering Study'],colour:['色彩转盘特写','Colour Wheel Study'],materials:['材料特写','Material Study'],silhouette:['轮廓特写','Silhouette Study']};
function read(){return AtelierRound.read(roundId)}
function context(){return {...choiceContext(read(),[],round.startedAt),roundId};}
function sendContext(iframe){iframe?.contentWindow.postMessage({type:'atelier:context',context:context()},location.origin);}
function broadcastContext(){for(const iframe of pool.values())sendContext(iframe);dispatchEvent(new CustomEvent('atelier:choices-updated',{detail:context()}));}
function sync(){const choices=read();document.querySelectorAll('[data-module]').forEach(button=>button.classList.toggle('saved',!!choices[button.dataset.module]));document.body.dataset.records=JSON.stringify(choices);broadcastContext();}
function say(text){notice.textContent=text;notice.classList.add('show');clearTimeout(noticeTimer);noticeTimer=setTimeout(()=>notice.classList.remove('show'),3000);}
const save=document.createElement('button');save.className='save-preference';save.type='button';
function translateUI(){
 const captions={layering:['层叠','LAYERING'],colour:['色彩','COLOUR'],materials:['材料','MATERIALS'],silhouette:['轮廓','SILHOUETTE']};
 for(const [name,pair] of Object.entries(captions))document.querySelector(`[data-module="${name}"] b`).textContent=Experience.t(...pair);
 save.textContent=Experience.t('记录个人喜好','SAVE MY PREFERENCES');
 for(const [name,iframe] of pool)iframe.title=Experience.t(...names[name]);
}
save.addEventListener('click',()=>frame?.contentWindow.postMessage({type:'atelier:record'},location.origin));
panel.hidden=false;panel.inert=true;save.hidden=true;panel.append(save);
function warm(name){
 const iframe=document.createElement('iframe');iframe.title=Experience.t(...names[name]);
 iframe.allow='camera; autoplay';iframe.loading='eager';iframe.className='study';iframe.dataset.module=name;
 iframe.inert=true;iframe.setAttribute('aria-hidden','true');iframe.tabIndex=-1;
 iframe.addEventListener('load',()=>{
   if(pool.get(name)!==iframe||prepared.has(name))return;
   const target={layering:'#viewport',colour:'#stage',materials:'#fabric-stage',silhouette:'#viewport'}[name];
   if(!iframe.contentDocument?.querySelector(target))studyFailed(name);
 },{once:true});
 pool.set(name,iframe);iframe.src=`modules/${name}/index.html?v=curtain17b`;panel.append(iframe);
 return iframe;
}
function activateStudy(iframe,value){
 iframe.inert=!value;iframe.tabIndex=value?0:-1;
 iframe.classList.toggle('active',value);
 if(value)iframe.removeAttribute('aria-hidden');else iframe.setAttribute('aria-hidden','true');
 iframe.contentWindow.postMessage({type:'experience:active',active:value},location.origin);
}
let editTimer=0;
function editPending(name){
 clearTimeout(editTimer);
 requested=name;room.inert=!!name;
 document.querySelector('.shared-demo-button').inert=!!name;
 if(name)editTimer=setTimeout(()=>studyFailed(name),45000);
}
function studyFailed(name){
 if(requested===name){
   editPending(null);used.add(name);
   say(Experience.t('载入中断，请重新点击这项选择。','Loading was interrupted. Select this study again to retry.'));
 }else if(!document.body.dataset.prepared){
   parent.postMessage({type:'experience:error',reason:name},location.origin);
 }
}
async function openModule(name){
 if(current||requested||!Experience.active||room.inert)return;
 if(used.has(name)){editPending(name);used.delete(name);prepared.delete(name);pool.get(name)?.contentWindow.ExperienceLifecycle?.dispose();pool.get(name)?.remove();warm(name);return;}
 if(!prepared.has(name)){say(Experience.t('场景准备未完成，请稍候再试。','The scene is still preparing. Please try again shortly.'));return;}
 current=name;frame=pool.get(name);returning=false;room.inert=true;
 if(name==='materials')frame.contentWindow.postMessage({type:'atelier:materials-arm',roundId,since:Date.now()},location.origin);
 const text={layering:'05-layering',colour:'06-colour',silhouette:'07-silhouette',materials:'08-material'}[name];
 await window.StitchTransition.run(text,{language:Experience.language,onReveal:()=>{
 panel.inert=false;save.hidden=name==='layering'||name==='materials';
 sendContext(frame);activateStudy(frame,true);panel.classList.add('visible');room.inert=true;
 document.body.dataset.module=name;
 studioSound.changeScene(name);
 }});
}
function returnToRoom(){
 if(returning)return;returning=true;panel.classList.remove('visible');
 studioSound.changeScene('studio');
 const completed=current,old=frame;
 old.contentWindow.postMessage({type:'experience:active',active:false},location.origin);
 setTimeout(()=>{
  activateStudy(old,false);panel.inert=true;save.hidden=true;room.inert=false;
  document.querySelector(`[data-module="${completed}"]`)?.focus({preventScroll:true});
  current=null;frame=null;returning=false;document.body.dataset.module='room';sync();
  // Keep the completed study paused. Rebuilding its WebGL/gesture engine here
  // blocks the room and final generation click; reset only on a real revisit.
  used.add(completed);
 },720);
}
window.addEventListener('message',event=>{
 if(event.origin!==location.origin)return;
 const name=[...pool].find(([,iframe])=>iframe.contentWindow===event.source)?.[0];
 if(!name)return;
 if(event.data?.type==='experience:error'){studyFailed(name);return;}
 if(event.data?.type==='experience:ready'){
  prepared.add(name);sendContext(pool.get(name));document.body.dataset.preparedModules=[...prepared].join(',');
  if(requested===name){editPending(null);openModule(name);}
  if(prepared.size===modules.length)Promise.all([...room.querySelectorAll('img')].map(image=>image.decode()).concat(studioSound.prepared,generation.prepared)).then(()=>Experience.ready()).catch(error=>{document.body.dataset.audioError=error.message;parent.postMessage({type:'experience:error'},location.origin);});
  return;
 }
 if(event.source!==frame?.contentWindow||returning)return;
 if(event.data?.type==='atelier:layering-stalled'&&current==='layering'){
  save.hidden=false;
  say(Experience.t('手势信号不稳定，可点击「记录个人喜好」确认当前层叠。','Hand tracking is unstable. Select SAVE MY PREFERENCES to confirm this arrangement.'));
  return;
 }
 if(event.data?.type==='atelier:audio-motion'&&event.data.module===current){studioSound.motionSample(current,event.data);return;}
 if(event.data?.type==='atelier:audio-mute'&&event.data.module===current){studioSound.muted=!studioSound.muted;studioSound.setMaster(.82,.18);return;}
 if(event.data?.type==='atelier:record-error'){say(event.data.message);return;}
 const materialCommit=event.data?.type==='atelier:materials-confirm'&&current==='materials';
 const contourCommit=event.data?.type==='atelier:completed'&&current==='silhouette'&&event.data.requestId;
 if((!materialCommit&&event.data?.type!=='atelier:completed')||event.data.module!==current||!Experience.active)return;
 const receipt=event.data.requestId;
 const acknowledge=(accepted,message='')=>{if(materialCommit||contourCommit)event.source.postMessage({type:materialCommit?'atelier:materials-ack':'atelier:contour-ack',requestId:receipt,accepted,message},location.origin);};
 if(roundId!==AtelierRound.id||(materialCommit&&event.data.roundId!==roundId)){acknowledge(false,'本轮已结束');return;}
 if((materialCommit||contourCommit)&&materialReceipts.has(receipt)){acknowledge(true);return;}
 studioSound.confirm();
 try{
  const record=AtelierRound.confirm(current,event.data.selection,roundId);
  try{const history=JSON.parse(localStorage.getItem('atelier-history-v1')||'[]');history.push(record);localStorage.setItem('atelier-history-v1',JSON.stringify(history.slice(-100)));}catch{document.body.dataset.historyWarning='archive-storage';}
  sync();if(materialCommit||contourCommit){materialReceipts.set(receipt,record);if(materialCommit)document.body.dataset.materialSaved=JSON.stringify(record);acknowledge(true);}
  setTimeout(returnToRoom,materialCommit?1100:500);
 }catch{acknowledge(false,Experience.t('浏览器存储空间不足','Browser storage unavailable'));say(Experience.t('记录未能保存，请检查浏览器存储空间','Unable to save. Please check browser storage.'));}

});
Experience.onActive(value=>{studioSound.setActive(value);if(frame)frame.contentWindow.postMessage({type:'experience:active',active:value&&!returning},location.origin);});
for(const name of modules)warm(name);
document.querySelectorAll('[data-module]').forEach(button=>button.addEventListener('click',()=>openModule(button.dataset.module)));
addEventListener('experience:language',translateUI);translateUI();sync();document.body.dataset.module='room';

const review=installChoiceReview({onEdit:openModule});
const generation=installGarmentGeneration({studioSound,notify:say,beforeGenerate:record=>review.show(record)});
