import * as THREE from '../explore/vendor/three.module.js';
import {createGarment,prepareGarments} from './garment.mjs';
import {buildGarmentRecord,GARMENTS_KEY,IncompleteChoices} from './selection.mjs';
import {prepareSlots,planPlacement,NoWardrobeSpace} from './slots.mjs';
import {prepareFabricBooks} from './fabric.mjs';
export function installGarmentGeneration({studioSound,notify=()=>{},beforeGenerate=null}){
 const style=document.createElement('style');style.textContent=`.shared-demo-button{position:fixed;right:24px;bottom:22px;z-index:25;border:1px solid #b596615e;background:#24180ec9;color:#dbc39a;padding:10px 15px;font:14px Georgia,'SimSun',serif;letter-spacing:.08em;cursor:pointer}body:not([data-module="room"]) .shared-demo-button{display:none}.shared-demo-button:disabled{opacity:.5;cursor:wait}.shared-assembly{position:fixed;inset:0;z-index:40;background:radial-gradient(ellipse at center,#24180f77,#100c09e6);opacity:0;transition:opacity 1s;pointer-events:none}.shared-assembly.visible{opacity:1}.shared-assembly canvas{width:100%;height:100%;display:block}.shared-return{position:fixed;inset:0;width:100%;height:100%;border:0;z-index:35;opacity:0;pointer-events:none;transition:opacity 1.3s}.shared-return.visible{opacity:1;pointer-events:auto}.shared-replay{z-index:45}`;document.head.append(style);
 const button=document.createElement('button');button.className='shared-demo-button';button.type='button';button.textContent=Experience.t('生成并挂入衣橱','CREATE & HANG');button.setAttribute('aria-label','生成并挂入衣橱 / Create and hang garment');document.body.append(button);
 addEventListener('experience:language',()=>button.textContent=Experience.t('生成并挂入衣橱','CREATE & HANG'));
 let busy=false,returnFrame,display,garment,animation=0,currentRecord=null;
 const prepared=Promise.all([prepareGarments(),prepareSlots(),prepareFabricBooks()]);prepared.then(()=>document.body.dataset.generationReady='true').catch(e=>{document.body.dataset.sharedError=e.message;});
 addEventListener('message',event=>{
  if(event.origin!==location.origin||event.source!==returnFrame?.contentWindow||event.data?.recordId!==currentRecord?.id)return;
  if(event.data.type==='shared-wardrobe:complete')parent.postMessage({type:'experience:cycle-complete'},location.origin);
  if(event.data.type==='shared-wardrobe:idle'){
   returnFrame.contentWindow.postMessage({type:'experience:active',active:false},location.origin);
   if(parent===window){window.AtelierRound?.begin();location.href='/';}
   else parent.postMessage({type:'experience:restart'},location.origin);
  }
 });
 button.addEventListener('click',async()=>{
  if(busy)return;busy=true;button.disabled=true;button.setAttribute('aria-busy','true');studioSound.prime();const clickedAt=performance.now();
  try{
   const choices=window.AtelierRound.read(),confirmations=[];
   const record=buildGarmentRecord(choices,confirmations,{since:Number(sessionStorage.getItem('atelier-cycle-started-at')||0)});
   if(beforeGenerate&&!await beforeGenerate(record)){busy=false;button.disabled=false;button.removeAttribute('aria-busy');return;}
   document.body.dataset.sharedPhase='preparing';await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));document.body.dataset.sharedResponseMs=(performance.now()-clickedAt).toFixed(1);
   const [,layout]=await prepared,buildStarted=performance.now();garment=await createGarment(record);document.body.dataset.sharedBuildMs=(performance.now()-buildStarted).toFixed(1);
   let history=JSON.parse(sessionStorage.getItem(GARMENTS_KEY)||'[]');
   const placementStarted=performance.now();record.placement=planPlacement(garment.group,layout,history);document.body.dataset.sharedPlacementMs=(performance.now()-placementStarted).toFixed(1);currentRecord=record;
   history.push(record);sessionStorage.setItem(GARMENTS_KEY,JSON.stringify(history));
   await window.StitchTransition.run('09-generate',{language:Experience.language});
   document.body.removeAttribute('data-shared-error');
   document.body.dataset.sharedSelection=JSON.stringify(record);document.body.dataset.sharedPhase='assembling';
   returnFrame=document.createElement('iframe');returnFrame.className='shared-return';returnFrame.title=Experience.t('共享衣橱','Shared Wardrobe');returnFrame.allow='autoplay';returnFrame.inert=true;
   const returnReady=new Promise((resolve,reject)=>{const handle=e=>{if(e.origin!==location.origin||e.source!==returnFrame.contentWindow)return;if(e.data?.type==='experience:ready'){removeEventListener('message',handle);resolve();}if(e.data?.type==='experience:error'){removeEventListener('message',handle);reject(Error('Wardrobe failed to prepare'));}};addEventListener('message',handle);});
   returnFrame.src='/the-complicit-wardrobe/explore/?sharedArrival='+encodeURIComponent(record.id);document.body.append(returnFrame);
   display=document.createElement('div');display.className='shared-assembly';display.setAttribute('aria-label',Experience.t('新衣服正在形成','New garment taking shape'));document.body.append(display);
   const renderer=new THREE.WebGLRenderer({alpha:true,antialias:true});renderer.setPixelRatio(Math.min(devicePixelRatio,1.5));renderer.setSize(innerWidth,innerHeight);renderer.outputColorSpace=THREE.SRGBColorSpace;renderer.toneMapping=THREE.ACESFilmicToneMapping;renderer.toneMappingExposure=1.12;display.append(renderer.domElement);
   const scene=new THREE.Scene();scene.add(garment.group);scene.add(new THREE.HemisphereLight('#fff2dd','#76614b',2.5));const light=new THREE.DirectionalLight('#fff0dc',2.5);light.position.set(-1,2,4);scene.add(light);
   const camera=new THREE.PerspectiveCamera(40,innerWidth/innerHeight,.1,10);camera.position.set(0,-.76,2.8);camera.lookAt(0,-.76,0);
   const resize=()=>{renderer.setSize(innerWidth,innerHeight);camera.aspect=innerWidth/innerHeight;camera.updateProjectionMatrix();};addEventListener('resize',resize);
   let assetsReady=false;returnReady.then(()=>assetsReady=true).catch(e=>{document.body.dataset.sharedError=e.message;});
   const start=performance.now(),assemblyDuration=Math.max(10.5,6.4+garment.parts.length*1.45);let transferring=false;
   requestAnimationFrame(()=>display.classList.add('visible'));
   async function frame(now){const t=(now-start)/1000;garment.assemble(t);garment.group.rotation.y=Math.sin(t*.6)*.075;renderer.render(scene,camera);document.body.dataset.sharedAssemblySeconds=t.toFixed(2);
    if(t<assemblyDuration||!assetsReady){animation=requestAnimationFrame(frame);return;}
    if(transferring)return;transferring=true;document.body.dataset.sharedPhase='returning';
    await window.StitchTransition.run('10-shared',{language:Experience.language,onReveal:()=>{
    Experience.setActive(false);studioSound.setActive(false);
    returnFrame.inert=false;returnFrame.classList.add('visible');returnFrame.contentWindow.postMessage({type:'experience:active',active:true},location.origin);display.classList.remove('visible');button.hidden=true;
    }});
    setTimeout(()=>{display.remove();renderer.dispose();garment.dispose();removeEventListener('resize',resize);document.body.dataset.sharedPhase='wardrobe';},1400);
   }
   animation=requestAnimationFrame(frame);
  }catch(error){document.body.dataset.sharedError=error.message;button.disabled=false;button.removeAttribute('aria-busy');busy=false;
   if(error instanceof IncompleteChoices){const names={colour:['色彩','COLOUR'],silhouette:['轮廓','SILHOUETTE'],layering:['层叠','LAYERING'],materials:['材料','MATERIALS']};notify(Experience.t('请先确认：','Please confirm: ')+error.modules.map(name=>Experience.t(...names[name])).join(Experience.t('、',', ')));}
   else if(error instanceof NoWardrobeSpace){garment?.dispose();notify(Experience.t('当前没有能容纳这件衣服的空位，已保留之前所有衣服','No clear space fits this garment. All previous garments are retained.'));}
   else{notify(Experience.t('衣服未能生成，请重试','Unable to create the garment. Please try again.'));console.error(error);}
  }
 });
 addEventListener('pagehide',()=>{cancelAnimationFrame(animation);returnFrame?.remove();display?.remove();});
 return{prepared};
}
