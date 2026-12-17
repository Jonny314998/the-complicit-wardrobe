import {installWorkingPreview} from '../../working-preview.mjs';
import {layeringFromSelection} from '../../../shared-garments/selection.mjs';
import {createWithdrawalConfirmation} from './withdrawal.js';
import {prepareHandTracking} from '/the-complicit-wardrobe/shared/hand-tracking.mjs';
const preparedTracker=prepareHandTracking(.42);
const withdrawal=createWithdrawalConfirmation();
let completing=false,restacked=false;
// Preserve the fresh-frame withdrawal rule. If the camera stalls, give the
// visitor a way to confirm the current order without guessing their gesture.
let lastSample=0,lastLiveFeed=0;
addEventListener('layering:intro-complete',()=>{
  lastLiveFeed=performance.now();
  const watch=setInterval(()=>{
    if(completing||!Experience.active){clearInterval(watch);return;}
    if(document.hidden||Experience.visualsPaused){lastLiveFeed=performance.now();return;}
    if(performance.now()-lastLiveFeed>=5000){
      clearInterval(watch);
      parent.postMessage({type:'atelier:layering-stalled'},location.origin);
    }
  },500);
  window.ExperienceLifecycle?.onDispose(()=>clearInterval(watch));
},{once:true});
const FRAME_W=2048,FRAME_H=1152;
const viewport=document.querySelector('#viewport');
const frame=document.querySelector('#frame');
const layerRoot=document.querySelector('#layers');
const plane=document.querySelector('#paperPlane');
const status=document.querySelector('#status');
const gestureButton=document.querySelector('#gestureButton');
const handCursor=document.querySelector('#handCursor');

const definitions=[
  {id:'close',name:'贴身层 / CLOSE-FITTING',shortZh:'贴身',shortEn:'CLOSE',tabY:18,src:'./assets/pattern-close.png',image:[62,88,1,0,-2],accent:'#c9b49a'},
  {id:'structure',name:'结构层 / STRUCTURE',shortZh:'结构',shortEn:'STRUCT',tabY:34,src:'./assets/pattern-structure.png',image:[65,86,0,1,1],accent:'#b6ab91'},
  {id:'volume',name:'体积层 / VOLUME',shortZh:'体积',shortEn:'VOLUME',tabY:50,src:'./assets/pattern-volume.png',image:[88,72,0,8,0],accent:'#b88878'},
  {id:'drape',name:'垂坠层 / DRAPE',shortZh:'垂坠',shortEn:'DRAPE',tabY:66,src:'./assets/pattern-drape.png',image:[54,91,0,0,1],accent:'#98a6a4'},
  {id:'cover',name:'覆盖层 / COVER',shortZh:'覆盖',shortEn:'COVER',tabY:82,src:'./assets/pattern-cover.png',image:[88,77,0,4,-1],accent:'#cfb78d'},
];

const storageKey='pattern-layer-order-v4';
const removedStorageKey='pattern-layer-removed-v3';
const saved=JSON.parse(localStorage.getItem(storageKey)||'null');
let order=Array.isArray(saved)&&saved.length===definitions.length?saved:[...definitions.map(d=>d.id)];
if(new Set(order).size!==definitions.length||definitions.some(d=>!order.includes(d.id)))order=definitions.map(d=>d.id);
const savedRemoved=JSON.parse(localStorage.getItem(removedStorageKey)||'[]');
let removed=new Set(Array.isArray(savedRemoved)?savedRemoved.filter(id=>order.includes(id)):[]);
if(removed.size>=definitions.length)removed.clear();
let linkedDrape=.54;
const previewFan=new URLSearchParams(location.search).get('preview')==='fan';
let spread=0,targetSpread=previewFan?1:0;
let active=null;
let gestureEnabled=false;
let handSeenAt=-Infinity;
let lastFrame=performance.now();
const nodes=new Map();

function dataState(){
  const visible=visibleOrder();
  return{order:[...order],visible,removed:[...removed],front:visible.at(-1)||null};
}
function emitDataAction(type,detail={}){
  dispatchEvent(new CustomEvent('layering:action',{detail:{type,...detail,state:dataState()}}));
}
function emitDataComplete(reason){
  dispatchEvent(new CustomEvent('layering:complete',{detail:{reason,state:dataState()}}));
}

for(const definition of definitions){
  const button=document.createElement('div');
  button.className='pattern';
  button.dataset.id=definition.id;
  button.setAttribute('role','group');
  button.setAttribute('aria-label',definition.name);
  button.style.setProperty('--accent',definition.accent);
  button.style.setProperty('--tab-y',`${definition.tabY}%`);
  const surface=document.createElement('span');
  surface.className='sheetSurface';
  surface.innerHTML=`<svg class="sheetGuide" viewBox="0 0 100 100" aria-hidden="true"><path d="M50 7V94 M18 25H82 M23 48H77 M20 70H80"/><path class="body" d="M40 15 Q32 20 29 30 Q37 39 36 48 Q35 60 28 75 Q38 82 50 83 Q62 82 72 75 Q65 60 64 48 Q63 39 71 30 Q68 20 60 15 Q55 18 50 18 Q45 18 40 15Z"/></svg>`;
  const image=document.createElement('img');
  image.className='diagram';
  image.src=definition.src;
  image.alt='';
  image.draggable=false;
  const [imageW,imageH,imageX,imageY,imageRotation]=definition.image;
  image.style.width=`${imageW}%`;image.style.height=`${imageH}%`;
  image.style.transform=`translate(calc(-50% + ${imageX}%),calc(-50% + ${imageY}%)) rotate(${imageRotation}deg)`;
  const caption=document.createElement('span');
  caption.className='sheetCaption';caption.textContent=definition.name;
  const tab=document.createElement('span');
  tab.className='brassTab';tab.innerHTML=`<b>${definition.shortZh} / ${definition.shortEn}</b>`;
  surface.append(image,caption);
  button.append(surface,tab);
  layerRoot.appendChild(button);
  nodes.set(definition.id,{definition,button,dragX:0,dragY:0,removeSide:1});
}

function visibleOrder(){return order.filter(id=>!removed.has(id))}
function rankOf(id){return visibleOrder().indexOf(id)}
function bringToFront(id){order=order.filter(value=>value!==id);order.push(id);persistOrder()}
function sendToBack(id){order=order.filter(value=>value!==id);order.unshift(id);persistOrder()}
function persistLayerPreference(key,value){
  try{localStorage.setItem(key,JSON.stringify(value))}catch{document.body.dataset.historyWarning='archive-storage'}
  render();
}
function persistOrder(){persistLayerPreference(storageKey,order)}
function persistRemoved(){persistLayerPreference(removedStorageKey,[...removed])}
function removeLayer(id,side){
  if(visibleOrder().length<=1)return false;
  removed.add(id);nodes.get(id).removeSide=side||1;persistRemoved();return true;
}
function restoreRemoved(){removed.clear();persistRemoved()}
addEventListener('layering:reset-request',()=>restoreRemoved());

function resize(){
  const scale=Math.min(innerWidth/FRAME_W,innerHeight/FRAME_H);
  const x=(innerWidth-FRAME_W*scale)/2;
  const y=(innerHeight-FRAME_H*scale)/2;
  frame.style.transform=`translate(${x}px,${y}px) scale(${scale})`;
}

function mix(a,b,t){return a+(b-a)*t}
function render(){
  const visible=visibleOrder();
  for(const [id,node] of nodes){
    if(removed.has(id)){
      node.button.classList.add('is-removed');
      node.button.style.zIndex='1';
      node.button.style.transform=`translate(-50%,-50%) translate3d(${node.removeSide*1320}px,250px,0) rotate(${node.removeSide*18}deg) scale(.62)`;
      continue;
    }
    node.button.classList.remove('is-removed');
    const rank=rankOf(id);
    const rankOffset=rank-(visible.length-1)/2;
    const fanY=-112+Math.pow(Math.abs(rankOffset),1.62)*54;
    const x=mix(rankOffset*20,rankOffset*220,spread)+node.dragX;
    const y=mix(Math.abs(rankOffset)*7,fanY,spread)+node.dragY;
    const rotation=mix(rankOffset*.7,rankOffset*6.5,spread);
    const scale=mix(.98,.88,spread);
    const lift=rank*5+(active?.id===id?34:0);
    node.button.dataset.rank=String(rank);
    node.button.classList.toggle('is-front',rank===visible.length-1);
    node.button.style.zIndex=String(10+rank);
    node.button.style.transform=`translate(-50%,-50%) translate3d(${x}px,${y}px,${lift}px) rotate(${rotation}deg) scale(${scale})`;
    const drapeShift=Math.sin(performance.now()*.0017+rank*.75)*linkedDrape*linkedDrape*7*spread;node.button.querySelector('.diagram').style.translate=`0 ${drapeShift.toFixed(2)}px`;
  }
  document.body.dataset.spread=spread.toFixed(3);
  document.body.dataset.order=order.join(',');
  document.body.dataset.removed=[...removed].join(',');
}

function animate(now){
  const dt=Math.min((now-lastFrame)/1000,.05);lastFrame=now;
  if(!Experience.active){requestAnimationFrame(animate);return;}
  const follow=1-Math.exp(-7*dt);
  spread+= (targetSpread-spread)*follow;
  if(Math.abs(targetSpread-spread)<.001)spread=targetSpread;
  render();
  if(completing&&spread===0&&!restacked){
    restacked=true;
    dispatchEvent(new CustomEvent('layering:restacked'));
  }
  requestAnimationFrame(animate);
}

function framePoint(event){
  const rect=frame.getBoundingClientRect();
  return{x:(event.clientX-rect.left)/rect.width*FRAME_W,y:(event.clientY-rect.top)/rect.height*FRAME_H};
}
function nearestLayer(clientX,clientY){
  let best=null;
  for(const [id,node] of nodes){
    if(removed.has(id))continue;
    const rect=node.button.getBoundingClientRect();
    const x=rect.left+rect.width/2,y=rect.top+rect.height/2;
    const distance=Math.hypot(clientX-x,clientY-y);
    if(!best||distance<best.distance)best={id,distance};
  }
  return best;
}

async function startHandTracking(){
  if(gestureEnabled||!Experience.active)return;
  gestureButton.disabled=true;
  status.textContent='正在启动手势识别… / STARTING GESTURE TRACKING…';
  try{
    const landmarker=await preparedTracker;
    if(!landmarker)throw Error('Gesture engine unavailable');
    const video=document.createElement('video');
    video.muted=true;video.playsInline=true;Object.assign(video.style,{position:'fixed',width:'1px',height:'1px',left:'0',bottom:'0',opacity:'.001',pointerEvents:'none'});
    document.body.appendChild(video);
    video.srcObject=await window.ExperienceCamera.acquire();
    await video.play();
    gestureEnabled=true;
    gestureButton.disabled=false;
    gestureButton.setAttribute('aria-pressed','true');
    gestureButton.querySelector('em').innerHTML='手势已启用<br><small>GESTURE ON</small>';
    status.textContent='张开手掌展开 · 捏合抓取 · 收回手确认 / OPEN · PINCH · WITHDRAW TO CONFIRM';
    let lastVideoTime=-1;
    let fistStarted=0,fistLatched=false,pinchStarted=0;
    const distance=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
    const loop=async()=>{
      if(!gestureEnabled)return;
      if(completing)return;
      if(!Experience.active||Experience.visualsPaused||document.hidden){requestAnimationFrame(loop);return;}
      if(globalThis.__layeringIntroActive){
        handCursor.style.display='none';
        requestAnimationFrame(loop);
        return;
      }
      if(video.readyState>=2&&video.currentTime!==lastVideoTime){
        lastVideoTime=video.currentTime;
        let result;try{result=await landmarker.detectForVideo(video,performance.now())}catch(error){document.body.dataset.handTrackingError=error.message;requestAnimationFrame(loop);return;}if(!Experience.active||Experience.visualsPaused){requestAnimationFrame(loop);return;}
        const hand=result.landmarks?.[0];
        const sampleTime=performance.now();
        if(lastSample&&sampleTime-lastSample<=500)lastLiveFeed=sampleTime;
        lastSample=sampleTime;
        const withdrawn=withdrawal.observe(!!hand,sampleTime);
        if(hand){
          handSeenAt=performance.now();
          const palm=Math.max(distance(hand[0],hand[9]),.035);
          const pinch=distance(hand[4],hand[8])/palm;
          const tip=hand[8];
          const clientX=(1-tip.x)*innerWidth;
          const clientY=tip.y*innerHeight;
          handCursor.style.display='block';
          const p=framePoint({clientX,clientY});
          handCursor.style.transform=`translate(${p.x}px,${p.y}px)`;
          const wrist=hand[0];
          const extended=[8,12,16,20].filter((tipIndex,index)=>distance(wrist,hand[tipIndex])>distance(wrist,hand[[6,10,14,18][index]])*1.15).length;
          const openPalm=extended>=3&&pinch>.48;
          if(openPalm&&!active){
            withdrawal.arm();
            if(targetSpread<.5)emitDataAction('open_fan');
            targetSpread=1;
          }
          const isPinching=pinch<.38;
          const closedFist=extended<=1&&pinch>.48;
          if(closedFist&&!active){
            if(!fistStarted)fistStarted=performance.now();
            if(!fistLatched&&performance.now()-fistStarted>750){
              fistLatched=true;
              if(removed.size)restoreRemoved();
              status.textContent='纸样已恢复，收回手确认 / RESTORED · WITHDRAW HAND TO CONFIRM';
            }
          }else{fistStarted=0;fistLatched=false}
          handCursor.classList.toggle('pinch',isPinching);
          if(isPinching&&!active&&spread>.42){
            if(!pinchStarted)pinchStarted=performance.now();
            if(performance.now()-pinchStarted>180){
              const nearest=nearestLayer(clientX,clientY);
              if(nearest&&nearest.distance<Math.min(innerWidth,innerHeight)*.34){
                active={id:nearest.id,startX:clientX,startY:clientY,lastX:clientX,lastY:clientY,source:'gesture'};
                nodes.get(active.id).button.classList.add('grabbed');
                emitDataAction('pinch_start',{layer:active.id});
              }
            }
          }else if(isPinching&&active?.source==='gesture'){
            const node=nodes.get(active.id);
            const frameScale=frame.getBoundingClientRect().width/FRAME_W;
            node.dragX+=(clientX-active.lastX)/frameScale;
            node.dragY+=(clientY-active.lastY)/frameScale;
            active.lastX=clientX;active.lastY=clientY;
          }else if(!isPinching&&active?.source==='gesture'){
            pinchStarted=0;
            const node=nodes.get(active.id);
            const delta=clientY-active.startY;
            const frameRect=frame.getBoundingClientRect();
            const outsideLeft=clientX<frameRect.left+frameRect.width*.1;
            const outsideRight=clientX>frameRect.right-frameRect.width*.1;
            const draggedOut=Math.abs(clientX-active.startX)>innerWidth*.1;
            if(draggedOut&&(outsideLeft||outsideRight)&&removeLayer(active.id,outsideLeft?-1:1)){
              emitDataAction('remove',{layer:active.id,side:outsideLeft?'left':'right'});
              status.textContent=`${node.definition.name.split(" / ")[Experience.language==="en"?1:0]} · ${Experience.t('已移出','REMOVED')}`;
            }else if(delta<-38){
              bringToFront(active.id);emitDataAction('move_front',{layer:active.id});status.textContent=`${node.definition.name.split(" / ")[Experience.language==="en"?1:0]} · ${Experience.t('已置于前层','MOVED TO FRONT')}`;
            }else if(delta>38){
              sendToBack(active.id);emitDataAction('move_back',{layer:active.id});status.textContent=`${node.definition.name.split(" / ")[Experience.language==="en"?1:0]} · ${Experience.t('已置于后层','MOVED TO BACK')}`;
            }else{
              bringToFront(active.id);emitDataAction('select_front',{layer:active.id});status.textContent=`${node.definition.name.split(" / ")[Experience.language==="en"?1:0]} · ${Experience.t('已选择','SELECTED')}`;
            }
            node.dragX=0;node.dragY=0;
            node.button.classList.remove('grabbed');
            active=null;
          }else if(!isPinching){
            pinchStarted=0;
          }
        }else{
          handCursor.style.display='none';
          fistStarted=0;fistLatched=false;pinchStarted=0;
          if(active&&performance.now()-handSeenAt>250){
            const node=nodes.get(active.id);
            node.dragX=0;node.dragY=0;node.button.classList.remove('grabbed');active=null;
          }
          if(withdrawn){
            completing=true;
            emitDataComplete('hand-withdrawn');
            targetSpread=0;
            status.textContent='已确认，纸样收拢中… / CONFIRMED · RESTACKING…';
          }
        }
      }
      requestAnimationFrame(loop);
    };
    requestAnimationFrame(loop);
  }catch(error){
    console.error(error);
    gestureButton.disabled=false;
    status.textContent='手势识别未启动，请点击右下角重试 / GESTURE UNAVAILABLE — TAP TO RETRY';
  }
}

gestureButton.addEventListener('click',startHandTracking);
addEventListener('resize',resize);
status.textContent='张开手掌展开 · 捏合抓取 · 收回手确认 / OPEN · PINCH · WITHDRAW TO CONFIRM';
resize();render();requestAnimationFrame(animate);
Experience.whenActive(()=>{if(!previewFan)setTimeout(startHandTracking,350);});
Promise.all([...document.images].map(image=>image.decode()).concat(preparedTracker)).then(values=>{
  if(!values.at(-1))throw Error('Gesture engine unavailable');
  Experience.ready();
}).catch(()=>parent.postMessage({type:'experience:error',reason:'layering'},location.origin));


const linkedPreview=installWorkingPreview({kind:'layering',getLayers:()=>layeringFromSelection({final:dataState()})});
const colourFilter=document.createElementNS('http://www.w3.org/2000/svg','svg');colourFilter.setAttribute('width','0');colourFilter.setAttribute('height','0');colourFilter.style.position='absolute';colourFilter.innerHTML='<defs><filter id="linked-pattern-colour" color-interpolation-filters="sRGB"><feColorMatrix type="matrix"/></filter></defs>';document.body.append(colourFilter);
addEventListener('atelier:context',event=>{
 const context=event.detail,previous=context.selections?.layering?.final;
 if(previous?.order?.length===definitions.length&&new Set(previous.order).size===definitions.length&&definitions.every(d=>previous.order.includes(d.id))){order=[...previous.order];removed=new Set((previous.removed||[]).filter(id=>order.includes(id)));}
 else{order=definitions.map(d=>d.id);removed.clear();}
 linkedDrape=context.materials?.drape??.54;
 if(context.colour){const rgb=context.colour.hex.slice(1).match(/../g).map(v=>parseInt(v,16)/255),values=rgb.flatMap(v=>[.2126*.85*v,.7152*.85*v,.0722*.85*v,0,.15*v]).concat([0,0,0,1,0]);colourFilter.querySelector('feColorMatrix').setAttribute('values',values.join(' '));for(const node of nodes.values())node.button.querySelector('.diagram').style.filter='url(#linked-pattern-colour) contrast(1.08)';}
 if(!context.colour)for(const node of nodes.values())node.button.querySelector('.diagram').style.filter='';
 document.body.dataset.linkedMaterial=JSON.stringify(context.materials||null);render();linkedPreview.refresh();
});
