import {prepareTabletopReflection} from './reflection-cache.mjs';
import {createScenePreparation} from './scene-preparation.mjs';
import {installCollectiveCaption} from '../shared-garments/collective-caption.mjs';
import {installSharedWardrobe} from "../shared-garments/wardrobe-live.mjs";
import {syncWardrobeLayout} from '../shared-garments/slots.mjs';
import * as THREE from 'three';
import { GLTFLoader } from './vendor/GLTFLoader.js';
import { findPath } from './navigation.mjs';
import { WalkingGait } from './walking-gait.mjs';
import { WardrobeSoundscape } from './soundscape.mjs';
import { installRearMirror } from './rear-mirror.mjs';
const preparation=createScenePreparation();
const isReturnVisit=new URLSearchParams(location.search).has('sharedArrival');
const tabletopReflection=prepareTabletopReflection();
const renderer=new THREE.WebGLRenderer({antialias:true,powerPreference:'high-performance'});window.ExperienceLifecycle?.ownRenderer(renderer);
renderer.setPixelRatio(Math.min(devicePixelRatio,2048/innerWidth,1152/innerHeight));renderer.setSize(innerWidth,innerHeight);
renderer.outputColorSpace=THREE.SRGBColorSpace;renderer.toneMapping=THREE.ACESFilmicToneMapping;renderer.toneMappingExposure=1.0;
renderer.shadowMap.enabled=true;renderer.shadowMap.autoUpdate=false;renderer.shadowMap.needsUpdate=true;renderer.shadowMap.type=THREE.PCFSoftShadowMap;
document.body.prepend(renderer.domElement);
const scene=new THREE.Scene();scene.background=new THREE.Color('#17110d');scene.fog=new THREE.Fog('#38291e',18,31);
const camera=new THREE.PerspectiveCamera(48,innerWidth/innerHeight,.12,38);camera.rotation.order='YXZ';camera.position.set(0,1.77,2.7);camera.rotation.x=-.065;
// Soft interior reflection map: broad ceiling light and warm timber below.
const env=new THREE.Scene();env.background=new THREE.Color('#8a8173');
const room=new THREE.Mesh(new THREE.BoxGeometry(14,7,24),new THREE.MeshBasicMaterial({color:'#75624b',side:THREE.BackSide}));room.position.y=2;env.add(room);
for(const [x,y,z,w,h] of [[0,5,-3,4,9],[-5,3,-1,1,9],[5,3,-2,1,9]]){const p=new THREE.Mesh(new THREE.PlaneGeometry(w,h),new THREE.MeshBasicMaterial({color:x===0?'#fff2d7':'#b4a68f',side:THREE.DoubleSide}));p.position.set(x,y,z);if(x===0)p.rotation.x=Math.PI/2;else p.rotation.y=Math.PI/2;env.add(p);}
const pmrem=new THREE.PMREMGenerator(renderer);scene.environment=pmrem.fromScene(env,.025).texture;env.traverse(o=>{o.geometry?.dispose();o.material?.dispose();});pmrem.dispose();
scene.add(new THREE.HemisphereLight(0xffead0,0x4d3825,.60));
const ceiling=new THREE.DirectionalLight(0xffe2b5,.9);ceiling.position.set(-.8,5,1);ceiling.castShadow=true;ceiling.shadow.mapSize.set(2048,2048);Object.assign(ceiling.shadow.camera,{left:-4,right:4,top:8,bottom:-8,near:.1,far:20});ceiling.shadow.camera.updateProjectionMatrix();ceiling.shadow.bias=-.00025;ceiling.shadow.normalBias=.018;scene.add(ceiling);scene.add(ceiling.target);ceiling.target.position.set(0,0,-4.5);
for(const z of [-2.7,-7,-10.6]){const l=new THREE.PointLight(0xffd5a0,14,7,2);l.position.set(0,2.75,z);scene.add(l);}
for(const [x,y,z] of [[1.73,1.14,.2],[-2.65,1.26,-5]]){const l=new THREE.PointLight(0xffc47e,8,3.5,2);l.position.set(x,y,z);scene.add(l);}
const collectiveCaption=installCollectiveCaption();
let sharedWardrobe=null;
let ready=false,mode='walk',model,sofas=[],curtains=[],rugs=[],obstacles=[],mirrors=[],bootMeshes=[],savedWalk=null,transition=null,loadedAt=0;
const pointer=new THREE.Vector2(),velocity=new THREE.Vector2(),ray=new THREE.Raycaster();
const walk={x:0,z:2.7,yaw:0,pitch:-.065};let pointerPresent=false,lastInput=0;
const keys=new Set();let dragging=false,down=null,route=[],routeIntent=null,exiting=false;
const gait=new WalkingGait();let walkingSpeed=0;
const soundscape=new WardrobeSoundscape(),surfaceRay=new THREE.Raycaster();
Experience.onActive(value=>{if(value)soundscape.unlock();else soundscape.stopEffects();});
function footSurface(){surfaceRay.set(new THREE.Vector3(walk.x,.25,walk.z),new THREE.Vector3(0,-1,0));surfaceRay.far=.35;return surfaceRay.intersectObjects(rugs,false).length?'carpet':'stone';}
const look={dragX:.0045,dragY:.0035,deadX:.6,deadY:.65,yawRate:.55,pitchRate:.35};
const bounds={minX:-2.16,maxX:2.16,minZ:-10.6,maxZ:2.8};
const sofaMarker=document.querySelector('#sofa-marker'),curtainMarker=document.querySelector('#curtain-marker'),nextFrame=document.querySelector('#next-stage'),veil=document.querySelector('#veil');
const sofaAnchor=new THREE.Vector3(),curtainAnchor=new THREE.Vector3(),projected=new THREE.Vector3();
function axis(n,dead){return Math.abs(n)<dead?0:Math.sign(n)*Math.pow((Math.abs(n)-dead)/(1-dead),1.35);}
function blocked(x,z){const r=.18;return obstacles.some(b=>x>b.min.x-r&&x<b.max.x+r&&z>b.min.z-r&&z<b.max.z+r);}
function move(dx,dz){const x=THREE.MathUtils.clamp(walk.x+dx,-2.16,2.16),z=THREE.MathUtils.clamp(walk.z+dz,-10.6,2.8);if(!blocked(x,walk.z))walk.x=x;if(!blocked(walk.x,z))walk.z=z;}
const q=new THREE.Quaternion(),m=new THREE.Matrix4(),up=new THREE.Vector3(0,1,0);
function quaternionAt(position,target){return new THREE.Quaternion().setFromRotationMatrix(m.lookAt(position,target,up));}
function cancelRoute(){route=[];routeIntent=null;document.body.dataset.navigating='false';}
function beginSeat(sitting=mode==='walk',after=null){if(!ready||transition||exiting||mode==='next')return;
 cancelRoute();walkingSpeed=0;gait.reset();if(sitting){savedWalk={...walk};mode='sitting';}else mode='walk';
 const target=sitting?new THREE.Vector3(-.79,1.24,-4.10):new THREE.Vector3(savedWalk.x,1.77,savedWalk.z);
 const targetQ=sitting?quaternionAt(target,new THREE.Vector3(.55,1.18,-2.7)):new THREE.Quaternion().setFromEuler(new THREE.Euler(savedWalk.pitch,savedWalk.yaw,0,'YXZ'));
 transition={start:performance.now(),duration:1500,from:camera.position.clone(),to:target,fromQ:camera.quaternion.clone(),toQ:targetQ,after};
 soundscape.seat(sitting,transition.duration);
 velocity.set(0,0);pointer.set(0,0);lastInput=0;
 if(!sitting)Object.assign(walk,savedWalk);document.body.dataset.mode=mode;
}
function setRay(x,y){ray.setFromCamera(new THREE.Vector2(x/innerWidth*2-1,1-y/innerHeight*2),camera);}
function walkTo(point,intent=null){
 if(mode==='sitting'){beginSeat(false,()=>walkTo(point,intent));return;}
 if(transition||exiting||mode!=='walk')return;
 route=findPath(walk,point,blocked,bounds);routeIntent=route.length?intent:null;
 pointer.set(0,0);lastInput=0;velocity.set(0,0);
 if(route.length){const goal=route.at(-1);document.body.dataset.destination=`${goal.x.toFixed(3)},${goal.z.toFixed(3)}`;}
 document.body.dataset.navigating=String(route.length>0);
}
function requestNextStage(){
 if(isReturnVisit||!ready||transition||exiting||mode==='next')return;
 walkTo({x:curtainAnchor.x,z:bounds.minZ+.25},'next');
}
function approachCurtain(){
 exiting=true;mode='exiting';document.body.dataset.mode=mode;
 // Wait on the room side of the curtain. The host starts the original camera
 // move once the gallery can actually receive the visitor.
 for(const el of document.querySelectorAll('.wardrobe-history-caption,.play-instructions'))el.style.opacity='0';
 window.finishCurtainApproach=()=>new Promise(resolve=>{
   delete window.finishCurtainApproach;
   soundscape.enterNextStage();
   const target=new THREE.Vector3(curtainAnchor.x,1.65,curtainAnchor.z+.32);
   transition={start:performance.now(),duration:1500,from:camera.position.clone(),to:target,fromQ:camera.quaternion.clone(),toQ:quaternionAt(target,new THREE.Vector3(curtainAnchor.x,1.65,curtainAnchor.z)),after:()=>{
     veil.style.opacity='0';mode='next';document.body.dataset.mode=mode;document.body.dataset.stage='two';
     window.dispatchEvent(new CustomEvent('wardrobe:stage-change',{detail:{stage:2}}));
     resolve();
   }};
 });
 Experience.navigate('characters');
}
function updateMarkers(){
 for(const [element,anchor] of [[sofaMarker,sofaAnchor],[curtainMarker,curtainAnchor]]){
  projected.copy(anchor).project(camera);const visible=ready&&!exiting&&mode!=='next'&&!transition&&projected.z>-1&&projected.z<1&&Math.abs(projected.x)<1.05&&Math.abs(projected.y)<1.05;
  element.hidden=!visible;if(visible){element.style.left=`${(projected.x*.5+.5)*innerWidth}px`;element.style.top=`${(-projected.y*.5+.5)*innerHeight}px`;}
 }
 sofaMarker.setAttribute('aria-label',mode==='sitting'?'恢复站立':'坐在沙发上');
}
sofaMarker.addEventListener('click',()=>beginSeat());curtainMarker.addEventListener('click',requestNextStage);
async function roomModel(){
 const loader=new GLTFLoader(),source=top.ExhibitionModel;
 if(!source)return loader.loadAsync('./assets/wardrobe-clean.glb');
 const blob=await source.get();
 return loader.parseAsync(await new Response(blob).arrayBuffer(),new URL('./assets/',import.meta.url).href);
}
roomModel().then(async g=>{
 try{
 model=g.scene;scene.add(model);renderer.shadowMap.needsUpdate=true;model.updateMatrixWorld(true);
 const meshes=[];model.traverse(o=>{if(o.isMesh)meshes.push(o)});
 for(const o of meshes){await preparation.yieldIfNeeded();o.castShadow=true;o.receiveShadow=/Continuous.stone.floor|console|Back.wall|ceiling/i.test(o.name);
  if(/Plaster.ceiling/i.test(o.name))o.castShadow=false;
  const materials=Array.isArray(o.material)?o.material:[o.material];for(const mat of materials){mat.envMapIntensity=.24;if(mat.map)mat.map.anisotropy=Math.min(8,renderer.capabilities.getMaxAnisotropy());mat.side=THREE.DoubleSide;mat.normalMap=null;}
  if(/Rear.folded.wool.stack/i.test(o.name)){
   o.geometry.computeBoundingBox();const box=o.geometry.boundingBox,size=box.getSize(new THREE.Vector3()),center=box.getCenter(new THREE.Vector3());
   const radius=Math.min(.016,size.y*.22),geo=new THREE.BoxGeometry(size.x,size.y,size.z,24,6,18),pos=geo.attributes.position;
   const half=size.clone().multiplyScalar(.5),inner=half.clone().addScalar(-radius),v=new THREE.Vector3(),clamp=new THREE.Vector3(),delta=new THREE.Vector3();
   for(let i=0;i<pos.count;i++){v.fromBufferAttribute(pos,i);clamp.copy(v).clamp(inner.clone().negate(),inner);delta.subVectors(v,clamp).normalize().multiplyScalar(radius);v.copy(clamp).add(delta);v.y+=Math.sin(v.x*26+v.z*14)*.0018;v.z+=Math.sin(v.x*19)*.0013;v.add(center);pos.setXYZ(i,v.x,v.y,v.z);}
   geo.computeVertexNormals();o.geometry=geo;const n=Number(o.name.match(/\d+$/)?.[0]||0);o.rotation.y+=(n%3-1)*.012;
   o.material=new THREE.MeshStandardMaterial({color:n%2?0x9c8b6d:0xaa997b,roughness:.93,metalness:0,envMapIntensity:.12});
   o.material.onBeforeCompile=shader=>{shader.vertexShader='varying vec3 vClothPosition;\n'+shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nvClothPosition=position;');shader.fragmentShader='varying vec3 vClothPosition;\n'+shader.fragmentShader.replace('#include <color_fragment>','#include <color_fragment>\nfloat weave=sin(vClothPosition.x*2600.0)*sin(vClothPosition.z*2600.0);diffuseColor.rgb*=1.0+weave*0.018;');};
  }
  if(/LEFT.bay|RIGHT.bay/.test(o.name))for(const mat of materials){mat.metalness=0;mat.roughness=/original[268]$/.test(o.name)?.76:.84;}
  if(/original.boots/i.test(o.name)){bootMeshes.push(o);for(const mat of materials){mat.metalness=0;mat.roughness=.34;}}
  if(/Supplied.original.ceramic/i.test(o.name))for(const mat of materials){mat.metalness=0;mat.roughness=.23;mat.envMapIntensity=.65;}
  if(/original4$|Burgundy.coffee.table/i.test(o.name)){
   const base=o.material;o.material=new THREE.MeshPhysicalMaterial({color:base.color,map:base.map,normalMap:base.normalMap,normalScale:base.normalScale,roughness:/original4$/.test(o.name)?.21:.20,metalness:.07,clearcoat:.65,clearcoatRoughness:.17,envMapIntensity:.55,side:THREE.DoubleSide});
  }
  if(/Rear.mirror.planar|Tabletop.mirror.reflective/i.test(o.name))mirrors.push(o);
  if(/Foreground.amber.mushroom.lamp|Left.cabinet.lamp|Pendant.globe/i.test(o.name)){
   o.geometry.computeBoundingBox();const box=o.geometry.boundingBox,globe=/Pendant.globe/i.test(o.name);const mat=o.material.clone();o.material=mat;
   mat.onBeforeCompile=shader=>{
    shader.uniforms.lampMinY={value:box.min.y};shader.uniforms.lampHeight={value:Math.max(.001,box.max.y-box.min.y)};
    shader.vertexShader='varying float vLampHeight;uniform float lampMinY;uniform float lampHeight;\n'+shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nvLampHeight=clamp((position.y-lampMinY)/lampHeight,0.0,1.0);');
    const mask=globe?'1.0-smoothstep(0.33,0.36,vLampHeight)':'smoothstep(0.63,0.70,vLampHeight)';
    shader.fragmentShader='varying float vLampHeight;\n'+shader.fragmentShader.replace('#include <metalnessmap_fragment>',`#include <metalnessmap_fragment>\nfloat lampShade=${mask};metalnessFactor=mix(0.35,0.02,lampShade);diffuseColor.rgb=mix(vec3(0.34,0.19,0.07),diffuseColor.rgb,lampShade);`).replace('#include <roughnessmap_fragment>',`#include <roughnessmap_fragment>\nroughnessFactor=mix(0.65,0.24,${mask});`).replace('#include <emissivemap_fragment>',`#include <emissivemap_fragment>\ntotalEmissiveRadiance+=vec3(1.0,0.57,0.23)*0.28*${mask};`);
    shader.fragmentShader=shader.fragmentShader.replace('#include <opaque_fragment>','if(lampShade<0.01)outgoingLight=vec3(0.16,0.085,0.025)*(0.6+0.4*abs(normal.z));\n#include <opaque_fragment>');
   };mat.customProgramCacheKey=()=>globe?'lamp-globe':'lamp-table';
  }
  if(o.name.includes('Tufted_lounge')||o.name.includes('Tufted lounge'))sofas.push(o);
  if(/Velvet.curtains/i.test(o.name))curtains.push(o);
  if(/rug|carpet/i.test(o.name))rugs.push(o);
  if(/Tufted|Burgundy.coffee|console.*tabletop|console.*cabinet.body|Rear.dress/.test(o.name)){
   const box=new THREE.Box3().setFromObject(o);if(box.max.y>.4&&box.min.y<1.8)obstacles.push(box);
  }
 }
 await preparation.checkpoint('mesh-preparation');
 const variations=[[/RIGHT.bay3.original7/,/LEFT.bay3.original8/,'grey-cardigan'],[/RIGHT.bay4.original7/,/LEFT.bay2.original6/,'ivory-shirt']];
 const replaced=[];
 for(const [targetPattern,sourcePattern,kind] of variations){
  let target,source;model.traverse(o=>{if(!o.isMesh)return;if(targetPattern.test(o.name))target=o;if(sourcePattern.test(o.name))source=o;});
  if(target&&source){
   const oldTop=new THREE.Box3().setFromObject(target).max.y;
   target.geometry=source.geometry;target.material=Array.isArray(source.material)?source.material.map(m=>m.clone()):source.material.clone();
   target.updateMatrixWorld(true);target.position.y+=oldTop-new THREE.Box3().setFromObject(target).max.y;
   target.userData.displayGarment=kind;replaced.push(kind);
  }
 }
 document.body.dataset.rightClothing=replaced.join(',');
 const shelves=[];model.traverse(o=>{if(o.isMesh&&/Wardrobe.bay/i.test(o.name))shelves.push(o);});
 for(const boots of bootMeshes){
  await preparation.checkpoint('boot-placement');
  boots.position.x-=.12;boots.position.z+=.35;model.updateMatrixWorld(true);
  const bounds=new THREE.Box3().setFromObject(boots),center=bounds.getCenter(new THREE.Vector3());
  const downRay=new THREE.Raycaster(new THREE.Vector3(center.x,.9,center.z),new THREE.Vector3(0,-1,0),0,1);
  const support=downRay.intersectObjects(shelves,false).find(h=>h.point.y>.08&&h.point.y<.86);
  const shelfY=support?support.point.y:.42;boots.position.y+=shelfY+.008-bounds.min.y;
 }
 model.updateMatrixWorld(true);
 if(!sofas.length)model.traverse(o=>{if(o.isMesh&&/lounge/i.test(o.name))sofas.push(o);});
 const sofaBounds=new THREE.Box3();for(const sofa of sofas)sofaBounds.union(new THREE.Box3().setFromObject(sofa));
 sofaBounds.getCenter(sofaAnchor);sofaAnchor.y=sofaBounds.max.y-.16;sofaAnchor.z-=.12;
 const curtainBounds=new THREE.Box3();for(const curtain of curtains)curtainBounds.union(new THREE.Box3().setFromObject(curtain));
 curtainAnchor.set(curtainBounds.min.x+(curtainBounds.max.x-curtainBounds.min.x)*.73,1.42,curtainBounds.max.z+.045);
 // Preserve the tabletop capture; the rear glass uses a sharp, view-dependent plane.
 await preparation.prepareRenderer(renderer,scene,camera);
 renderer.render(scene,camera);await preparation.checkpoint('first-room-draw');renderer.shadowMap.autoUpdate=false;
 for(const mirror of mirrors)mirror.visible=false;
 for(const mirror of mirrors){
  await preparation.checkpoint('mirror-preparation');
  if(/Rear.mirror.planar/i.test(mirror.name))continue;
  const center=new THREE.Box3().setFromObject(mirror).getCenter(new THREE.Vector3());center.z+=.045;
  const cached=await tabletopReflection;
  if(cached){mirror.material=mirror.material.clone();mirror.material.envMap=cached;mirror.material.envMapIntensity=1.0;mirror.material.metalness=1;mirror.material.roughness=.025;mirror.material.needsUpdate=true;document.body.dataset.tabletopReflection='lossless-cache';}
  else{const rt=new THREE.WebGLCubeRenderTarget(256,{type:THREE.HalfFloatType});const cube=new THREE.CubeCamera(.025,40,rt);cube.position.copy(center);scene.add(cube);cube.update(renderer,scene);scene.remove(cube);
  const gen=new THREE.PMREMGenerator(renderer);const captured=gen.fromCubemap(rt.texture);mirror.material=mirror.material.clone();mirror.material.envMap=captured.texture;mirror.material.envMapIntensity=1.0;mirror.material.metalness=1;mirror.material.roughness=.025;mirror.material.needsUpdate=true;gen.dispose();rt.dispose();document.body.dataset.tabletopReflection='live-fallback';}
 }
 for(const mirror of mirrors)mirror.visible=true;
 const rearMirror=mirrors.find(o=>/Rear.mirror.planar/i.test(o.name));
 if(rearMirror)installRearMirror(rearMirror,scene,renderer,camera);
 await preparation.checkpoint('mirrors-complete');
 await syncWardrobeLayout(model);await preparation.checkpoint('wardrobe-layout');sharedWardrobe=await installSharedWardrobe({scene,model,camera,renderer});
 if(isReturnVisit&&!sharedWardrobe)throw Error('The new garment could not be placed');
 await preparation.prepareRenderer(renderer,scene,camera);
 renderer.shadowMap.needsUpdate=true;ready=true;loadedAt=performance.now();document.body.dataset.ready='true';document.body.dataset.mode='walk';document.body.dataset.surface='original-uv-welded';document.body.dataset.version='integrated-explore-v11';
 renderer.render(scene,camera);await preparation.checkpoint('scene-ready');Experience.ready();
 }catch(error){document.body.dataset.error=error.message;parent.postMessage({type:'experience:error'},location.origin);console.error(error);}
},error=>{document.body.dataset.error='model';parent.postMessage({type:'experience:error'},location.origin);console.error(error);});
const el=renderer.domElement;
el.addEventListener('pointermove',e=>{pointerPresent=true;lastInput=performance.now();pointer.set(e.clientX/innerWidth*2-1,e.clientY/innerHeight*2-1);
 if(down){
  const wasDragging=dragging;if(Math.hypot(e.clientX-down.x,e.clientY-down.y)>7)dragging=true;
  if(dragging&&!transition&&!exiting&&mode!=='next'){
   const dx=e.clientX-(wasDragging?down.lastX:down.x),dy=e.clientY-(wasDragging?down.lastY:down.y);
   if(mode==='sitting'){seatYaw-=dx*look.dragX;seatPitch=THREE.MathUtils.clamp(seatPitch-dy*look.dragY,-.9,.65);}
   else{walk.yaw-=dx*look.dragX;walk.pitch=THREE.MathUtils.clamp(walk.pitch-dy*look.dragY,-.9,.65);}
  }
  down.lastX=e.clientX;down.lastY=e.clientY;
 }
 el.style.cursor=dragging?'grabbing':mode==='sitting'?'grab':'default';
});
el.addEventListener('pointerdown',e=>{down={x:e.clientX,y:e.clientY,lastX:e.clientX,lastY:e.clientY};dragging=false;el.setPointerCapture(e.pointerId);});
el.addEventListener('pointerup',e=>{
 if(!dragging&&ready&&!transition&&!exiting&&mode!=='next'){
  setRay(e.clientX,e.clientY);const hit=ray.intersectObject(model,true)[0];
  if(hit&&sofas.includes(hit.object))beginSeat();
  else if(hit&&curtains.includes(hit.object))requestNextStage();
  else if(hit&&/Continuous.stone.floor|rug/i.test(hit.object.name))walkTo(hit.point);
 }
 if(dragging){pointer.set(0,0);lastInput=0;}
 down=null;if(el.hasPointerCapture(e.pointerId))el.releasePointerCapture(e.pointerId);
 if(e.pointerType==='touch'){pointer.set(0,0);pointerPresent=false;}
 dragging=false;
 el.style.cursor=mode==='sitting'?'grab':'default';
});
el.addEventListener('pointercancel',()=>{down=null;dragging=false;pointer.set(0,0);});
el.addEventListener('pointerleave',()=>{pointerPresent=false;pointer.set(0,0);});
addEventListener('blur',()=>{pointerPresent=false;pointer.set(0,0);keys.clear();velocity.set(0,0);});
document.addEventListener('visibilitychange',()=>{if(document.hidden){pointerPresent=false;pointer.set(0,0);keys.clear();}});
addEventListener('keydown',e=>{if(mode==='next'||exiting)return;if(['ArrowUp','ArrowDown','ArrowLeft','ArrowRight','w','a','s','d'].includes(e.key)){e.preventDefault();cancelRoute();keys.add(e.key);}if(e.key==='Escape'&&mode==='sitting')beginSeat();});
addEventListener('keyup',e=>keys.delete(e.key));
el.addEventListener('dblclick',()=>{if(mode==='sitting'&&!transition)beginSeat();});
el.addEventListener('wheel',e=>{e.preventDefault();},{passive:false});
let lastDrawAt=0;let last=performance.now(),seatYaw=0,seatPitch=0,fps=60,qualityChecked=false;
function frame(now){requestAnimationFrame(frame);if(now-lastDrawAt<15)return;lastDrawAt=now;if(Experience.visualsPaused){last=now;return;}const rawDt=(now-last)/1000,dt=Math.min(rawDt,.045);fps=THREE.MathUtils.lerp(fps,1/Math.max(rawDt,.001),.025);last=now;if(!ready)return;
 if(mode==='next'||!Experience.active)return;
 if(sharedWardrobe){renderer.shadowMap.needsUpdate=true;const result=sharedWardrobe.tick(now);if(result?.done){Object.assign(walk,result.walk);sharedWardrobe=null;curtainMarker.style.display='none';}else if(result){sofaMarker.hidden=true;curtainMarker.hidden=true;renderer.render(scene,camera);return;}}

 if(mode!=='walk'||transition)soundscape.stopFootsteps();
 if(!qualityChecked&&now-loadedAt>8000){qualityChecked=true;if(fps<27)renderer.setPixelRatio(1);}
 if(transition){const t=THREE.MathUtils.clamp((now-transition.start)/transition.duration,0,1),ease=t*t*(3-2*t);camera.position.lerpVectors(transition.from,transition.to,ease);camera.quaternion.slerpQuaternions(transition.fromQ,transition.toQ,ease);if(t===1){const after=transition.after;transition=null;if(mode==='sitting'){const eu=new THREE.Euler().setFromQuaternion(camera.quaternion,'YXZ');seatYaw=eu.y;seatPitch=eu.x;}after?.();}}
 else if(exiting)return;
 else if(mode==='walk'){
  const live=pointerPresent&&now-lastInput<250;
  const previousX=walk.x,previousZ=walk.z;
  // View direction stays independent of the route, including while walking.
  const turn=(!down&&live?axis(pointer.x,look.deadX)*look.yawRate:0)-(keys.has('ArrowLeft')||keys.has('a')?.75:0)+(keys.has('ArrowRight')||keys.has('d')?.75:0);
  walk.yaw-=turn*dt;
  if(!down&&live)walk.pitch=THREE.MathUtils.clamp(walk.pitch-axis(pointer.y,look.deadY)*look.pitchRate*dt,-.9,.65);
  if(route.length){
   const target=route[0],dx=target.x-walk.x,dz=target.z-walk.z,distance=Math.hypot(dx,dz);
   const pace=Math.min(.96,route.length===1?Math.max(.12,distance*2.5):.96);
   walkingSpeed=THREE.MathUtils.damp(walkingSpeed,pace,4,dt);
   const step=Math.min(distance,walkingSpeed*gait.pace()*dt);
   if(distance>.001)move(dx/distance*step,dz/distance*step);
   if(distance<.012){walk.x=target.x;walk.z=target.z;route.shift();if(!route.length){const intent=routeIntent;cancelRoute();if(intent==='next')approachCurtain();}}
  }else{
   walkingSpeed=THREE.MathUtils.damp(walkingSpeed,0,8,dt);
   const pace=((keys.has('ArrowUp')||keys.has('w')?1:0)-(keys.has('ArrowDown')||keys.has('s')?1:0))*.74;
   velocity.x=THREE.MathUtils.damp(velocity.x,-Math.sin(walk.yaw)*pace,4,dt);velocity.y=THREE.MathUtils.damp(velocity.y,-Math.cos(walk.yaw)*pace,4,dt);move(velocity.x*dt*gait.pace(),velocity.y*dt*gait.pace());
  }
  const travelled=Math.hypot(walk.x-previousX,walk.z-previousZ),contacts=gait.update(travelled,dt);
  if(travelled<.00015)soundscape.stopFootsteps();
  if(contacts.length){const surface=footSurface();for(const contact of contacts)soundscape.step(contact,surface,travelled/dt);}
  camera.position.set(walk.x+Math.cos(walk.yaw)*gait.sway,1.77+gait.height,walk.z-Math.sin(walk.yaw)*gait.sway);
  camera.rotation.set(walk.pitch+gait.pitch,walk.yaw,0,'YXZ');
  document.body.dataset.footfall=gait.strength.toFixed(3);
 }else{
  const live=pointerPresent&&now-lastInput<250;const turn=!down&&live?axis(pointer.x,look.deadX):0;seatYaw-=turn*look.yawRate*dt;
  if(!down&&live)seatPitch=THREE.MathUtils.clamp(seatPitch-axis(pointer.y,look.deadY)*look.pitchRate*dt,-.9,.65);
  camera.rotation.set(seatPitch,seatYaw,0,'YXZ');
 }
 document.body.dataset.position=`${camera.position.x.toFixed(3)},${camera.position.y.toFixed(3)},${camera.position.z.toFixed(3)}`;
 document.body.dataset.fps=fps.toFixed(1);
 document.body.dataset.view=`${camera.rotation.x.toFixed(3)},${camera.rotation.y.toFixed(3)}`;
 updateMarkers();
 soundscape.tick(now);
 renderer.render(scene,camera);
}
requestAnimationFrame(frame);addEventListener('resize',()=>{camera.aspect=innerWidth/innerHeight;camera.updateProjectionMatrix();renderer.setPixelRatio(Math.min(devicePixelRatio,2048/innerWidth,1152/innerHeight));renderer.setSize(innerWidth,innerHeight);});

window.ExperienceLifecycle?.onDispose(()=>soundscape.dispose());
