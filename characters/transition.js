import {CharacterSoundscape} from './soundscape.mjs';
const previous=document.querySelector('#previous'),next=document.querySelector('#next');
// Temporary preview shortcut. Set false to restore selection-only navigation.
const PREVIEW_CLICK_TO_STUDIO=true;
const previewDocuments=new WeakSet();
const characterSound=new CharacterSoundscape();let audioAttached=false;
window.ExperienceLifecycle?.onDispose(()=>characterSound.dispose());
window.ExperienceAudio={prime:()=>characterSound.prime()};
Experience.onActive(value=>{
 characterSound.setActive(value);
 const complete=document.body.dataset.transition==='complete';
 previous.contentWindow.postMessage({type:'experience:active',active:value&&!complete},location.origin);
 next.contentWindow.postMessage({type:'experience:active',active:value&&complete},location.origin);
});
window.addEventListener('message',event=>{
 if(event.origin===location.origin&&event.source===next.contentWindow&&event.data?.type==='character:selected'){characterSound.confirm();Experience.navigate('studio');}
 if(event.origin===location.origin&&event.source===next.contentWindow&&event.data?.type==='turntable:motion')characterSound.drive(event.data);
});
const confirmationDocuments=new WeakSet();
let assetsReady=false,confirmed=false;
let prepareFailed=false;
function failPreparation(){
 if(assetsReady||prepareFailed)return;
 prepareFailed=true;
 parent.postMessage({type:'experience:error',reason:'characters'},location.origin);
}
for(const frame of [previous,next])frame.addEventListener('load',()=>{
 if(!frame.contentDocument?.querySelector('#stage'))failPreparation();
});
const interactions=[],active=new Map();
window.addEventListener('message',event=>{
 if(event.origin===location.origin&&event.data?.type==='experience:error'&&
   (event.source===previous.contentWindow||event.source===next.contentWindow))failPreparation();
 if(event.origin!==location.origin||event.source!==previous.contentWindow||event.data?.type!=='character-interaction'||confirmed)return;
 const {id,active:entered}=event.data,now=performance.now();
 characterSound.focus(id,entered);
 if(entered)active.set(id,now);
 else if(active.has(id)){interactions.push({character:id,durationMs:Math.round(now-active.get(id))});active.delete(id);}
});
function confirmRecord(){
 if(confirmed||!Experience.active)return;
 const now=performance.now();
 const record={version:1,confirmedAt:new Date().toISOString(),interactions:[...interactions,...Array.from(active,([character,start])=>({character,durationMs:Math.round(now-start)}))]};
 try{localStorage.setItem('wardrobe.characterRecord',JSON.stringify(record));}
 catch(error){console.error('人物记录保存失败',error);return;}
 characterSound.confirm();confirmed=true;
 previous.contentWindow.dispatchEvent(new Event('character:confirmed'));
 if(assetsReady)startTransition();
}
let running=false,finished=false;
const ease='cubic-bezier(.45,0,.2,1)';
const fadeDuration=750,fadeEasing='ease-in-out';
const furnitureDuration=2300,roomCompleteAt=4700;
const lampOutline=[[460,0],[925,0],[925,400],[724,400],[724,800],[704,835],[724,890],[765,905],[765,936],[597,936],[597,900],[640,890],[640,800],[645,400],[460,400]];
const lampClip='polygon('+lampOutline.map(([x,y])=>`${x/2048*100}% ${y/1152*100}%`).join(',')+')';
function checkReady(){
 if(prepareFailed)return;
 const a=previous.contentDocument,b=next.contentDocument;
 if(b?.body&&!previewDocuments.has(b)){
  previewDocuments.add(b);
  b.addEventListener('click',()=>{
   if(!PREVIEW_CLICK_TO_STUDIO||!Experience.active||document.body.dataset.transition!=='complete'||b.body.dataset.selectedCharacter)return;
   characterSound.confirm();Experience.navigate('studio');
  });
  b.body.dataset.previewNext=PREVIEW_CLICK_TO_STUDIO?'click-anywhere':'selection-only';
 }
 if(a?.body&&!confirmationDocuments.has(a)){
  confirmationDocuments.add(a);
  a.addEventListener('click',confirmRecord,{capture:true});
  a.body.style.cursor='pointer';
 }
 if(a?.body?.dataset.ready&&b?.body?.dataset.characters==='8'&&b?.body?.dataset.discs==='8'&&b?.body?.dataset.lamp==='ready'){
  const players=a.querySelectorAll('canvas[data-frame]');
  if(players.length<8){requestAnimationFrame(checkReady);return;}
  if(!audioAttached){characterSound.attachGallery(a);characterSound.attachInput(b);audioAttached=true;}
  document.body.dataset.ready='true';assetsReady=true;Experience.ready();if(confirmed)startTransition();return;
 }
 requestAnimationFrame(checkReady);
}
requestAnimationFrame(checkReady);
let interludeRunning=false;
async function startTransition(){
 if(finished||running||interludeRunning)return;interludeRunning=true;
 try{
  // Confirmation is recorded on the click, but do not cover an action which
  // has only just become visible after a delayed frame.
  while(Experience.active&&[...previous.contentDocument.querySelectorAll('canvas[data-motion-playing]')].some(c=>c.dataset.motionPlaying==='true'))await new Promise(resolve=>setTimeout(resolve,25));
  await window.StitchTransition.run('03-carousel',{language:Experience.language,onReveal:performTransition});
 }
 finally{interludeRunning=false;}
}
function performTransition(){
 if(finished||running)return;
 running=true;document.body.dataset.transition='running';characterSound.setPhase('transition');
 const doc=previous.contentDocument,stage=doc.querySelector('#stage');
 stage.style.pointerEvents='none';
 const freeze=doc.createElement('style');freeze.textContent='canvas{display:none!important}';doc.head.append(freeze);
 doc.querySelectorAll('img.replacement').forEach(e=>{e.style.visibility='visible';e.style.opacity='1';});
 // People leave in place, completely before the next group appears. No gathering or shrinking.
 const characters=['#character-center-red','#character-scarf','#chair','#character-heibai','#character-two','#outfit-one-new','#character-far-right','#character-stone'];
 const exitStart=doc.timeline.currentTime;
 const fadeOut=el=>{const animation=el.animate([{opacity:1},{opacity:0}],{duration:fadeDuration,easing:fadeEasing,fill:'forwards'});animation.startTime=exitStart;};
 characters.forEach(selector=>{const el=doc.querySelector(selector);if(el)fadeOut(el);});
 doc.querySelectorAll('img[src$=".svg"],#swing-cords').forEach(fadeOut);
 const furniture=doc.querySelector('#furniture');
 const lamp=document.createElement('img');lamp.src='third/assets/furniture-without-swing.png';lamp.id='moving-lamp';
 Object.assign(lamp.style,{position:'absolute',inset:'0',width:'100%',height:'100%',zIndex:'4',pointerEvents:'none',clipPath:lampClip,transformOrigin:`${680/2048*100}% ${920/1152*100}%`});
 document.querySelector('#space').append(lamp);
 // Complementary masks leave only furniture in the old frame, with one persistent lamp above both frames.
 const furnitureCopy=furniture.cloneNode();furnitureCopy.removeAttribute('id');
 furnitureCopy.style.clipPath='polygon(0 67%,25% 67%,25% 100%,0 100%)';furniture.after(furnitureCopy);
 furnitureCopy.animate([{transform:'translateX(0)',opacity:1},{transform:'translateX(-420px)',opacity:0}],{duration:furnitureDuration,delay:fadeDuration,easing:ease,fill:'forwards'});
 const table=furniture.cloneNode();table.removeAttribute('id');table.style.clipPath='polygon(37.5% 68%,65% 68%,65% 100%,37.5% 100%)';furniture.after(table);
 table.animate([{transform:'translateX(0)',opacity:1},{transform:'translateX(440px)',opacity:0}],{duration:furnitureDuration,delay:fadeDuration,easing:ease,fill:'forwards'});
 furniture.style.display='none';
 const swing=doc.querySelector('#swing-separated');if(swing)swing.animate([{opacity:1},{opacity:0,transform:'translateY(-100px)'}],{duration:furnitureDuration,delay:fadeDuration,easing:ease,fill:'forwards'});
 lamp.animate([{transform:'translate(0,0) scale(1,1)'},{transform:`translate(${344/2048*100}%,${-85/1152*100}%) scale(1.9,1.25)`}],{duration:4000,delay:700,easing:ease,fill:'forwards'});
 setTimeout(()=>document.body.dataset.transition='lamp-moving',2300);
 previous.animate([{opacity:1},{opacity:0}],{duration:2200,delay:2500,easing:'ease-in-out',fill:'forwards'});
 next.animate([{opacity:0},{opacity:1}],{duration:2200,delay:2500,easing:'ease-in-out',fill:'forwards'});
 setTimeout(async()=>{
  previous.style.visibility='hidden';
  // Transfer the stationary lamp below the depth-rendered canvas BEFORE people
  // appear. The matching underlay keeps the lamp solid during the canvas fade,
  // while the scene lamp correctly occludes only people behind it.
  lamp.style.transform=`translate(${344/2048*100}%,${-85/1152*100}%) scale(1.9,1.25)`;
  lamp.getAnimations().forEach(animation=>animation.cancel());
  lamp.style.zIndex='1';
  // Keep the source URL when adopting this image into the turntable document.
  lamp.src=lamp.src;
  next.contentDocument.querySelector('#stage').append(lamp);
  document.body.dataset.transition='people-entering';
  const entrance=next.contentDocument.querySelector('#model').animate([{opacity:0},{opacity:1}],{duration:fadeDuration,easing:fadeEasing,fill:'forwards'});
  await entrance.finished;
  // Identical texture, outline and transform in the scene; depth now handles front/back occlusion.
  lamp.remove();next.style.pointerEvents='auto';characterSound.setPhase('carousel');
  previous.contentWindow.postMessage({type:'experience:active',active:false},location.origin);
  next.contentWindow.postMessage({type:'experience:active',active:true},location.origin);
  next.contentWindow.postMessage({type:'turntable-start'},location.origin);
  finished=true;running=false;document.body.dataset.transition='complete';
 },roomCompleteAt);
}

