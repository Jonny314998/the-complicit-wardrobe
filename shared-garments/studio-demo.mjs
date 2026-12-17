import * as THREE from '../explore/vendor/three.module.js';
import {createGarment,prepareGarments} from './garment.mjs';
import {buildGarmentRecord,GARMENTS_KEY,IncompleteChoices} from './selection.mjs';
import {prepareSlots,planPlacement,NoWardrobeSpace} from './slots.mjs';
import {prepareFabricBooks} from './fabric.mjs';
import {preparePlacement,planPlacementAsync} from './placement-service.mjs';
import {readGarments,writeGarments} from './garment-store.mjs';
export function installGarmentGeneration({studioSound,notify=()=>{},beforeGenerate=null}){
 const style=document.createElement('style');style.textContent=`.shared-demo-button{position:fixed;right:24px;bottom:22px;z-index:25;border:1px solid #b596615e;background:#24180ec9;color:#dbc39a;padding:10px 15px;font:14px Georgia,'SimSun',serif;letter-spacing:.08em;cursor:pointer}body:not([data-module="room"]) .shared-demo-button{display:none}.shared-demo-button:disabled{opacity:.5;cursor:wait}.shared-assembly{position:fixed;inset:0;z-index:40;background:radial-gradient(ellipse at center,#24180f77,#100c09e6);opacity:0;transition:opacity 1s;pointer-events:none}.shared-assembly.visible{opacity:1}.shared-assembly canvas{width:100%;height:100%;display:block}.shared-return{position:fixed;inset:0;width:100%;height:100%;border:0;z-index:35;opacity:0;pointer-events:none;transition:opacity 1.3s}.shared-return.visible{opacity:1;pointer-events:auto}.shared-replay{z-index:45}`;document.head.append(style);
 const button=document.createElement('button');button.className='shared-demo-button';button.type='button';button.textContent=Experience.t('生成并挂入衣橱','CREATE & HANG');button.setAttribute('aria-label','生成并挂入衣橱 / Create and hang garment');document.body.append(button);
 addEventListener('experience:language',()=>button.textContent=Experience.t('生成并挂入衣橱','CREATE & HANG'));
 let busy=false,returnFrame,display,garment,animation=0,currentRecord=null,assemblyRenderer=null,assemblyResize=null,readinessCleanup=null,finished=false,rollbackArchive;
 function cleanupAssembly(){cancelAnimationFrame(animation);if(assemblyResize)removeEventListener('resize',assemblyResize);assemblyResize=null;if(assemblyRenderer){window.ExperienceLifecycle?.releaseRenderer(assemblyRenderer);assemblyRenderer=null;}display?.remove();display=null;garment?.dispose();garment=null;}
 const buttonLabel=()=>Experience.t('生成并挂入衣橱','CREATE & HANG');
 const studioRoom=document.querySelector('#room');
 function fail(error){
  studioRoom.inert=false;
  busy=true;button.disabled=true;button.textContent=Experience.t('正在恢复，请稍候…','RECOVERING…');const failedRecord=currentRecord;
  readinessCleanup?.();readinessCleanup=null;returnFrame?.contentWindow.ExperienceLifecycle?.dispose();returnFrame?.remove();returnFrame=null;cleanupAssembly();
  // Only roll back this unfinished transaction, never previous visitors' garments.
  if(failedRecord&&!finished&&rollbackArchive!==undefined){try{sessionStorage.setItem(GARMENTS_KEY,rollbackArchive);}catch{document.body.dataset.archiveRollbackError='Archive restoration unavailable';}}rollbackArchive=undefined;
  currentRecord=null;document.body.dataset.sharedError=error.message;document.body.dataset.sharedPhase='retry';button.hidden=false;button.disabled=false;button.textContent=buttonLabel();button.removeAttribute('aria-busy');busy=false;
  notify(Experience.t('衣服未能完成，选择已保留，请点击重试','Unable to finish. Your choices are kept; click to retry.'));console.error(error);
 }
 window.ExperienceLifecycle?.onDispose(()=>{readinessCleanup?.();cleanupAssembly();});
 const prepared=Promise.all([prepareGarments(),prepareSlots(),prepareFabricBooks(),preparePlacement()]);prepared.then(()=>document.body.dataset.generationReady='true').catch(e=>{document.body.dataset.sharedError=e.message;});
 addEventListener('message',event=>{
  if(event.origin!==location.origin||event.source!==returnFrame?.contentWindow||event.data?.recordId!==currentRecord?.id)return;
  if(event.data.type==='shared-wardrobe:complete'){finished=true;rollbackArchive=undefined;parent.postMessage({type:'experience:cycle-complete'},location.origin);}
  if(event.data.type==='shared-wardrobe:idle'){
   returnFrame.contentWindow.postMessage({type:'experience:active',active:false},location.origin);
   if(parent===window){window.AtelierRound?.begin();location.href='/';}
   else parent.postMessage({type:'experience:restart'},location.origin);
  }
 });
 button.addEventListener('click',async()=>{
  if(busy||studioRoom.inert)return;busy=true;finished=false;button.disabled=true;button.setAttribute('aria-busy','true');studioSound.prime();const clickedAt=performance.now();
  try{
   const choices=window.AtelierRound.read(),confirmations=[];
   const record=buildGarmentRecord(choices,confirmations,{since:Number(sessionStorage.getItem('atelier-cycle-started-at')||0)});
   if(beforeGenerate&&!await beforeGenerate(record)){busy=false;button.disabled=false;button.removeAttribute('aria-busy');return;}
   studioRoom.inert=true;
   button.textContent=Experience.t('正在制作衣服…','CREATING YOUR GARMENT…');
   document.body.dataset.sharedPhase='preparing';await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));document.body.dataset.sharedResponseMs=(performance.now()-clickedAt).toFixed(1);
   const [,layout]=await prepared,buildStarted=performance.now();garment=await createGarment(record);document.body.dataset.sharedBuildMs=(performance.now()-buildStarted).toFixed(1);
   let history=await readGarments();
   button.textContent=Experience.t('正在安排挂衣位置…','FINDING A HANGING SPACE…');const placementStarted=performance.now();record.placement=await planPlacementAsync(garment.group,layout,history);document.body.dataset.sharedPlacementMs=(performance.now()-placementStarted).toFixed(1);currentRecord=record;
   rollbackArchive=sessionStorage.getItem(GARMENTS_KEY)||'[]';history.push(record);await writeGarments(history);
   await window.StitchTransition.run('09-generate',{language:Experience.language});
   document.body.removeAttribute('data-shared-error');
   document.body.dataset.sharedSelection=JSON.stringify(record);document.body.dataset.sharedPhase='assembling';
   returnFrame=document.createElement('iframe');returnFrame.className='shared-return';returnFrame.title=Experience.t('共享衣橱','Shared Wardrobe');returnFrame.allow='autoplay';returnFrame.inert=true;
   const returnReady=new Promise((resolve,reject)=>{let timer;const clear=()=>{clearTimeout(timer);removeEventListener('message',handle);readinessCleanup=null;};const handle=e=>{if(e.origin!==location.origin||e.source!==returnFrame?.contentWindow)return;if(e.data?.type==='experience:ready'){clear();resolve();}if(e.data?.type==='experience:error'){clear();reject(Error('Wardrobe failed to prepare'));}};readinessCleanup=clear;timer=setTimeout(()=>{clear();reject(Error('Wardrobe preparation timed out'));},180000);addEventListener('message',handle);});
   returnFrame.src='/the-complicit-wardrobe/explore/?sharedArrival='+encodeURIComponent(record.id);document.body.append(returnFrame);
   display=document.createElement('div');display.className='shared-assembly';display.setAttribute('aria-label',Experience.t('新衣服正在形成','New garment taking shape'));document.body.append(display);
   const renderer=assemblyRenderer=new THREE.WebGLRenderer({alpha:true,antialias:true});window.ExperienceLifecycle?.ownRenderer(renderer);renderer.setPixelRatio(Math.min(devicePixelRatio,2048/innerWidth,1152/innerHeight));renderer.setSize(innerWidth,innerHeight);renderer.outputColorSpace=THREE.SRGBColorSpace;renderer.toneMapping=THREE.ACESFilmicToneMapping;renderer.toneMappingExposure=1.12;display.append(renderer.domElement);
   const scene=new THREE.Scene();scene.add(garment.group);scene.add(new THREE.HemisphereLight('#fff2dd','#76614b',2.5));const light=new THREE.DirectionalLight('#fff0dc',2.5);light.position.set(-1,2,4);scene.add(light);
   const camera=new THREE.PerspectiveCamera(40,innerWidth/innerHeight,.1,10);camera.position.set(0,-.76,2.8);camera.lookAt(0,-.76,0);
   const resize=assemblyResize=()=>{renderer.setSize(innerWidth,innerHeight);camera.aspect=innerWidth/innerHeight;camera.updateProjectionMatrix();};addEventListener('resize',resize);
   let assetsReady=false;returnReady.then(()=>assetsReady=true).catch(fail);
   const start=performance.now(),assemblyDuration=Math.max(10.5,6.4+garment.parts.length*1.45);let transferring=false;
   requestAnimationFrame(()=>display.classList.add('visible'));
   const schedule=()=>{animation=requestAnimationFrame(now=>frame(now).catch(fail));};
   async function frame(now){if(!busy||!garment)return;const t=(now-start)/1000;garment.assemble(t);garment.group.rotation.y=Math.sin(t*.6)*.075;renderer.render(scene,camera);document.body.dataset.sharedAssemblySeconds=t.toFixed(2);
    if(t<assemblyDuration||!assetsReady){schedule();return;}
    if(transferring)return;transferring=true;document.body.dataset.sharedPhase='returning';let returnRevealedAt=0;
    await window.StitchTransition.run('10-shared',{language:Experience.language,onReveal:()=>{
    returnRevealedAt=performance.now();
    Experience.setActive(false);studioSound.setActive(false);
    returnFrame.inert=false;returnFrame.classList.add('visible');returnFrame.contentWindow.postMessage({type:'experience:active',active:true},location.origin);display.classList.remove('visible');button.hidden=true;
    }});
    // The 1.3s wardrobe fade overlaps the overlay exit; do not count it twice.
    setTimeout(()=>{cleanupAssembly();document.body.dataset.sharedPhase='wardrobe';},Math.max(0,1400-(performance.now()-returnRevealedAt)));
   }
   schedule();
  }catch(error){studioRoom.inert=false;document.body.dataset.sharedError=error.message;button.disabled=false;button.textContent=buttonLabel();button.removeAttribute('aria-busy');busy=false;
   if(error instanceof IncompleteChoices){const names={colour:['色彩','COLOUR'],silhouette:['轮廓','SILHOUETTE'],layering:['层叠','LAYERING'],materials:['材料','MATERIALS']};notify(Experience.t('请先确认：','Please confirm: ')+error.modules.map(name=>Experience.t(...names[name])).join(Experience.t('、',', ')));}
   else if(error instanceof NoWardrobeSpace){cleanupAssembly();document.body.dataset.sharedPhase='needs-space';notify(Experience.t('当前造型仍无法安全挂入，可调整轮廓或层叠；所有记录已保留','This shape cannot be hung safely. Adjust its silhouette or layers; all records are kept.'));}
   else fail(error);
  }
 });
 addEventListener('pagehide',()=>{cancelAnimationFrame(animation);returnFrame?.remove();display?.remove();});
 return{prepared};
}
