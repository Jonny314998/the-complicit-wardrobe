import * as THREE from '../explore/vendor/three.module.js';
import {translateOBB,collides} from './collision.mjs';
const ease=t=>{t=THREE.MathUtils.clamp(t,0,1);return t*t*(3-2*t);};
export function createInsertionRoute(relativeBounds,target,opening,obstacles=[],options={}){
 if(target.x<=0)return createLeftInsertionRoute(relativeBounds,target,opening,obstacles,options);
 const mirror=box=>new THREE.Box3(new THREE.Vector3(-box.max.x,box.min.y,box.min.z),new THREE.Vector3(-box.min.x,box.max.y,box.max.z));
 const flip=p=>new THREE.Vector3(-p.x,p.y,p.z);
 const reflect=obb=>({...obb,center:obb.center.map((v,i)=>i===0?-v:v),axes:obb.axes.map(axis=>axis.map((v,i)=>i===0?-v:v))});
 const route=createLeftInsertionRoute(mirror(relativeBounds),flip(target),{...opening,frontX:-opening.frontX,backX:-opening.backX},obstacles.map(o=>({...o,box:mirror(o.box),...(o.obb?{obb:reflect(o.obb)}:{}),...(o.parts?{parts:o.parts.map(reflect)}:{})})),{...options,parts:options.parts?.map(reflect)});
 return{...route,opening,positionAt:t=>flip(route.positionAt(t)),boundsAt:t=>mirror(route.boundsAt(t)),waypoints:route.waypoints.map(flip)};
}
function createLeftInsertionRoute(relativeBounds,target,opening={frontX:-2.575,backX:-3.48,minZ:-5.90,maxZ:-4.48,minY:.92,maxY:2.73},obstacles=[],options={}){
 const lift=.045,outsideX=opening.frontX+(options.outsideMargin??.10)-relativeBounds.min.x,lowY=Math.max(target.y+(options.lowOffset??-.14),opening.minY-relativeBounds.min.y+.025);
 const start=new THREE.Vector3(options.nearCabinet?outsideX:Math.max(0,outsideX+.30),Math.max(target.y+lift,lowY+.14),target.z+.46),lowered=new THREE.Vector3(start.x,lowY,start.z),aligned=new THREE.Vector3(start.x,lowY,target.z),insideLow=new THREE.Vector3(target.x,lowY,target.z),raised=new THREE.Vector3(target.x,target.y+lift,target.z),overHook=target.clone().add(new THREE.Vector3(0,lift,0));
 function positionAt(t){if(t<=2.6)return start.clone();if(t<3.5)return start.clone().lerp(lowered,ease((t-2.6)/.9));if(t<5)return lowered.clone().lerp(aligned,ease((t-3.5)/1.5));if(t<7.4)return aligned.clone().lerp(insideLow,ease((t-5)/2.4));if(t<8.7)return insideLow.clone().lerp(raised,ease((t-7.4)/1.3));if(t<8.95)return raised.clone().lerp(overHook,ease((t-8.7)/.25));return overHook.clone().lerp(target,ease((t-8.95)/.4));}
 function phaseAt(t){return t<2.6?'approaching':t<3.5?'lowering':t<7.4?'translating':t<8.7?'lifting':t<9.35?'hooking':t<14?'redistributing':'complete';}
 function boundsAt(t){const p=positionAt(t);return new THREE.Box3(relativeBounds.min.clone().add(p),relativeBounds.max.clone().add(p));}
 let minimumClearance=Infinity;
 for(let i=0;i<=560;i++){
  const t=i/40,box=boundsAt(t),parts=options.parts?.map(part=>translateOBB(part,positionAt(t)));for(const obstacle of obstacles)if(box.intersectsBox(obstacle.box)&&(!parts||collides(parts,obstacle)))throw Error(`Garment route intersects ${obstacle.name} at ${t.toFixed(2)}s`);if(box.min.x>opening.frontX)continue;
  const clearance=Math.min(box.min.z-opening.minZ,opening.maxZ-box.max.z,box.min.y-opening.minY,opening.maxY-box.max.y,box.min.x-opening.backX);
  minimumClearance=Math.min(minimumClearance,clearance);if(clearance<.008)throw Error(`Garment insertion clearance failed at ${t.toFixed(2)}s (${clearance.toFixed(3)}m)`);
 }
 return{hookContactAt:9.35,positionAt,phaseAt,boundsAt,opening,minimumClearance,loweringDistance:start.y-lowY,waypoints:[start,lowered,aligned,insideLow,raised,overHook,target.clone()]};
}
