import {influenceStory} from './influence-story.mjs';
import {installFinishLink} from './finish-link.mjs';
import * as THREE from '../explore/vendor/three.module.js';
import {createGarment} from './garment.mjs';
import {GARMENTS_KEY} from './selection.mjs';
import {prepareSlots} from './slots.mjs';
import {createInsertionRoute} from './insertion-route.mjs';
import {createEdgeRoute} from './edge-route.mjs';
import {createIdleReturn} from './idle-return.mjs';
import {meshOBBs} from './collision.mjs';
import {visibleLayout,retiredOriginals,displayedRecords} from './wardrobe-policy.mjs';
import {readGarments} from './garment-store.mjs';
const ease=t=>{t=THREE.MathUtils.clamp(t,0,1);return t*t*(3-2*t);};
const nameKey=name=>name.replace(/[\s.]+/g,'_');
const toBox=value=>new THREE.Box3(new THREE.Vector3().fromArray(value.min),new THREE.Vector3().fromArray(value.max));
export async function installSharedWardrobe({scene,model,camera,renderer}){
 let records=await readGarments();
 if(!records.length)return null;
 const allRecords=records;records=displayedRecords(allRecords);
 const arrivalId=new URLSearchParams(location.search).get('sharedArrival'),current=records.find(r=>r.id===arrivalId),residents=[];
 const objects=new Map();model.traverse(o=>{if(o.isMesh)objects.set(nameKey(o.name),o);});
 const retired=retiredOriginals(allRecords);for(const name of retired){const object=objects.get(name);if(object)object.visible=false;}
 document.body.dataset.replacedOriginals=JSON.stringify([...retired]);
 document.body.dataset.sharedTotalRecords=String(allRecords.length);document.body.dataset.sharedStoredCount=String(allRecords.length-records.length);
 for(const record of records){
  if(!record.placement)continue;
  const garment=await createGarment(record),root=garment.group;
  root.position.fromArray(record.placement.target);root.quaternion.fromArray(record.placement.quaternion);scene.add(root);
  root.visible=record.id!==arrivalId;residents.push({record,garment,root});
 }
 document.body.dataset.sharedGarmentCount=String(residents.length);
 document.body.dataset.sharedResidents=JSON.stringify(residents.map(({record})=>({id:record.id,colour:record.colour.hex,family:record.base.family,fabric:record.materials.fabricId,bay:record.placement.bay,target:record.placement.target})));
 const baselines=new Map();
 for(const record of records)for(const name of record.placement?.effectTargets||[]){const object=objects.get(nameKey(name));if(!object||baselines.has(object))continue;const array=Array.isArray(object.material);object.material=array?object.material.map(m=>m.clone()):object.material.clone();const mats=array?object.material:[object.material];baselines.set(object,{mats,colours:mats.map(m=>m.color.clone()),roughness:mats.map(m=>m.roughness)});}
 function influence(amount,reduction=amount){
  for(const item of baselines.values())item.mats.forEach((m,i)=>{m.color.copy(item.colours[i]);m.roughness=item.roughness[i];});
  for(const record of records){const level=record.id===arrivalId?amount:1,dim=record.id===arrivalId?reduction:1,colour=new THREE.Color(record.colour.hex);(record.placement?.effectTargets||[]).forEach((name,index)=>{const object=objects.get(nameKey(name)),base=baselines.get(object);if(!base)return;for(const material of base.mats){if(index===0){material.color.lerp(colour,.18*level).multiplyScalar(1+.28*level);material.roughness=THREE.MathUtils.lerp(material.roughness,record.materials.roughness,.16*level);}else material.color.multiplyScalar(1-(index===1?.34:.12)*dim);}});}
 }
 influence(0);renderer.shadowMap.needsUpdate=true;
 if(!current){document.body.dataset.sharedGarment='resident';return null;}
 const selected=residents.find(r=>r.record.id===arrivalId);if(!selected)throw Error('Selected garment is unavailable');
 const {root}=selected,placement=current.placement,target=new THREE.Vector3().fromArray(placement.target),hanging=new THREE.Quaternion().fromArray(placement.quaternion);
 const layout=visibleLayout(await prepareSlots(),allRecords),obstacles=layout.obstacles.map(o=>({name:o.name,box:toBox(o),obb:o.obb}));
 for(const record of records)if(record.id!==arrivalId&&record.placement)obstacles.push({name:record.id,box:toBox(record.placement.bounds),parts:record.placement.parts});
 root.position.set(0,0,0);root.quaternion.copy(hanging);root.updateMatrixWorld(true);
 const relativeBounds=new THREE.Box3().setFromObject(root);
 const route=placement.routeVariant==='edge-on'?createEdgeRoute(root,target,hanging,placement.opening,obstacles,placement.entryZ,placement.pathOptions):createInsertionRoute(relativeBounds,target,placement.opening,obstacles,{...placement.pathOptions,parts:meshOBBs(root)});
 root.position.copy(target);root.quaternion.copy(hanging);
 document.body.dataset.sharedSelection=JSON.stringify({id:current.id,colour:current.colour.hex,hue:current.colour.selectedHue,family:current.base.family,base:current.base.asset,materials:current.materials.fabricId,layering:current.layering.layers,order:current.layering.order,synthetic:false});
 document.body.dataset.sharedHanging=JSON.stringify({reference:placement.reference,yawDegrees:THREE.MathUtils.radToDeg(new THREE.Euler().setFromQuaternion(hanging,'YXZ').y),bay:placement.bay,hangerMatchesReference:true});
 document.body.dataset.sharedRoute=JSON.stringify({phases:['lower-outside','translate-low','lift-to-rail','settle-hook'],variant:placement.routeVariant,loweringDistance:route.loweringDistance,minimumCabinetClearance:route.minimumClearance,waypoints:route.waypoints.map(p=>p.toArray())});
 document.body.dataset.sharedLayering=JSON.stringify(root.userData.layering);document.body.dataset.sharedRecord=current.id;document.body.dataset.sharedGarment='prepared';
 const returnToStandby=()=>{idle.stop();document.body.dataset.sharedIdle='expired';parent.postMessage({type:'shared-wardrobe:idle',recordId:current.id},location.origin);};
 const idle=createIdleReturn({onIdle:returnToStandby});
 const activity=event=>{if(event.isTrusted&&Experience.active)idle.activity();};
 for(const type of ['pointermove','pointerdown','keydown','touchstart','wheel'])document.addEventListener(type,activity,{passive:true,capture:true});
 Experience.onActive(active=>{if(!active)idle.stop();});
 addEventListener('pagehide',()=>{idle.stop();for(const type of ['pointermove','pointerdown','keydown','touchstart','wheel'])document.removeEventListener(type,activity,{capture:true});},{once:true});
 let activatedAt=null,finished=false,lastShadow=0,hangerPlayed=false;
 const cameraStart=new THREE.Vector3(0,1.77,2.7),cameraEnd=new THREE.Vector3(placement.side==='left'?.8:-.8,1.8,Math.min(2.5,target.z+1.9)),lookTarget=target.clone().add(new THREE.Vector3(0,-.78,0));
 const finalQ=new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().lookAt(cameraEnd,lookTarget,new THREE.Vector3(0,1,0))),startQ=camera.quaternion.clone();

 const targetObjects=placement.effectTargets.map(name=>objects.get(nameKey(name))),focusPoint=object=>object?new THREE.Box3().setFromObject(object).getCenter(new THREE.Vector3()):lookTarget.clone();
 const focusPose=object=>{const point=focusPoint(object),position=new THREE.Vector3(point.x>0?-.8:.8,1.8,THREE.MathUtils.clamp(point.z+2.1,-8.3,2.5)),rotation=new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().lookAt(position,point,new THREE.Vector3(0,1,0)));return{point,position,rotation}};
 const enhancedPose=focusPose(targetObjects[0]),reducedPose=focusPose(targetObjects[1]);
 const focusLight=new THREE.SpotLight('#ffe4bf',0,7,Math.PI/7,.8,2);focusLight.position.set(cameraEnd.x,2.8,cameraEnd.z);scene.add(focusLight);scene.add(focusLight.target);
 const caption=document.createElement('p');caption.className='shared-impact-caption';caption.setAttribute('role','status');caption.style.cssText='position:fixed;left:50%;bottom:5%;transform:translateX(-50%);z-index:12;margin:0;max-width:85vw;padding:10px 18px;border-left:2px solid #b69259;background:#24180ed4;color:#e5d0aa;font:14px/1.7 Georgia,Microsoft YaHei,serif;text-align:center;pointer-events:none;opacity:0;transition:opacity .6s';document.body.append(caption);
 let lastCaption='';
 function showImpact(story){const text=story.phase==='enhanced-garment'?Experience.t('新衣加入后，这件旧衣获得更多光线。','Your garment joins the wardrobe. This existing piece gains more light.'):story.phase==='reduced-garment'?Experience.t('与此同时，另一件旧衣逐渐退入阴影。','At the same time, another existing piece recedes into shadow.'):story.phase==='return-to-new'?Experience.t('你的选择，成为下一位观众看见的环境。','Your choices become part of what the next visitor sees.'):'';if(text!==lastCaption){caption.textContent=text;caption.style.opacity=text?'1':'0';lastCaption=text;}}
 function tick(now){
  if(finished)return false;if(!Experience.active)return true;if(activatedAt===null)activatedAt=now;const t=(now-activatedAt)/1000;
  if(!hangerPlayed&&t>=route.hookContactAt){hangerPlayed=true;window.ExperienceFoley?.play('hanger',{pan:placement.side==='left'?-.15:.15});document.body.dataset.hangerSound='played';document.body.dataset.hangerSoundAt=t.toFixed(3);}
  const travel=ease(t/2.6);camera.position.lerpVectors(cameraStart,cameraEnd,travel);camera.quaternion.slerpQuaternions(startQ,finalQ,travel);
  root.visible=t>2.3;root.position.copy(route.positionAt(t));root.quaternion.copy(route.quaternionAt?route.quaternionAt(t):hanging);
  const story=influenceStory(t);influence(story.enhance,story.reduce);showImpact(story);
  if(t>=10.5){camera.position.lerpVectors(cameraEnd,enhancedPose.position,story.toEnhanced);camera.quaternion.slerpQuaternions(finalQ,enhancedPose.rotation,story.toEnhanced);}
  if(t>=15.3){camera.position.lerpVectors(enhancedPose.position,reducedPose.position,story.toReduced);camera.quaternion.slerpQuaternions(enhancedPose.rotation,reducedPose.rotation,story.toReduced);}
  if(t>=20.3){camera.position.lerpVectors(reducedPose.position,cameraEnd,story.toNew);camera.quaternion.slerpQuaternions(reducedPose.rotation,finalQ,story.toNew);}
  focusLight.position.copy(camera.position).add(new THREE.Vector3(0,.9,0));focusLight.target.position.copy(enhancedPose.point);focusLight.intensity=t>=10.5&&t<15.3?7*Math.sin(Math.PI*ease((t-10.5)/4.8)):0;
  document.body.dataset.sharedImpact=story.phase;document.body.dataset.sharedEnhance=story.enhance.toFixed(3);document.body.dataset.sharedReduce=story.reduce.toFixed(3);
  document.body.dataset.sharedFocus=story.phase==='enhanced-garment'?placement.effectTargets[0]:story.phase==='reduced-garment'?placement.effectTargets[1]:current.id;
  document.body.dataset.sharedGarment=route.phaseAt(t);document.body.dataset.sharedHangProgress=ease((t-2.6)/6.75).toFixed(3);document.body.dataset.sharedInfluence=story.reduce.toFixed(3);
  document.body.dataset.sharedAffected=JSON.stringify(placement.effectTargets.map((name,index)=>({name,change:index===0?'enhanced':'reduced'})));
  if(now-lastShadow>120){renderer.shadowMap.needsUpdate=true;lastShadow=now;}
  if(story.complete){finished=true;focusLight.removeFromParent();focusLight.target.removeFromParent();caption.style.opacity='0';root.position.copy(target);root.quaternion.copy(hanging);influence(1,1);document.body.dataset.sharedGarment='complete';document.body.dataset.sharedIdle='armed';idle.arm();parent.postMessage({type:'shared-wardrobe:complete',recordId:current.id},location.origin);installFinishLink({onReturn:returnToStandby});return{done:true,walk:{x:camera.position.x,z:camera.position.z,yaw:camera.rotation.y,pitch:camera.rotation.x}};}
  return true;
 }
 return{tick};
}
