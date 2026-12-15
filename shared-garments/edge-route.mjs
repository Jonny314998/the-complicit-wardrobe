import * as THREE from '../explore/vendor/three.module.js';
import {meshOBBs,rotateOBB,collides} from './collision.mjs';
const ease=t=>{t=THREE.MathUtils.clamp(t,0,1);return t*t*(3-2*t);};
export function createEdgeRoute(group,target,hanging,opening,obstacles=[],entryZ=target.z-.1,options={}){
 const sign=target.x<0?1:-1,travel=new THREE.Quaternion(),saved=group.quaternion.clone();
 group.position.set(0,0,0);group.quaternion.identity();group.updateMatrixWorld(true);
 const corners=[],meshCorners=[];group.traverse(o=>{if(!o.isMesh)return;o.geometry.computeBoundingBox();const b=o.geometry.boundingBox,points=[];for(const x of [b.min.x,b.max.x])for(const y of [b.min.y,b.max.y])for(const z of [b.min.z,b.max.z])points.push(new THREE.Vector3(x,y,z).applyMatrix4(o.matrixWorld));corners.push(...points);meshCorners.push(points);});
 const orientedParts=meshOBBs(group);group.quaternion.copy(saved);
 const relative=new THREE.Box3().setFromPoints(corners),lowY=Math.max(target.y+(options.lowOffset??-.14),opening.minY-relative.min.y+.025),lift=.045,outside=target.x<0?opening.frontX+(options.outsideMargin??.10)-relative.min.x:opening.frontX-(options.outsideMargin??.10)-relative.max.x,startX=options.nearCabinet?outside:0;
 const start=new THREE.Vector3(startX,Math.max(target.y+lift,lowY+.14),entryZ+.46),lowered=new THREE.Vector3(startX,lowY,entryZ+.46),aligned=new THREE.Vector3(startX,lowY,entryZ),inside=new THREE.Vector3(target.x,lowY,entryZ),raised=new THREE.Vector3(target.x,target.y+lift,target.z),over=target.clone().add(new THREE.Vector3(0,lift,0));
 function positionAt(t){if(t<=2.6)return start.clone();if(t<3.5)return start.clone().lerp(lowered,ease((t-2.6)/.9));if(t<5)return lowered.clone().lerp(aligned,ease((t-3.5)/1.5));if(t<7.4)return aligned.clone().lerp(inside,ease((t-5)/2.4));if(t<8.7)return inside.clone().lerp(raised,ease((t-7.4)/1.3));if(t<8.95)return raised.clone().lerp(over,ease((t-8.7)/.25));return over.clone().lerp(target,ease((t-8.95)/.4));}
 const quaternionAt=t=>travel.clone().slerp(hanging,ease((t-7.4)/1.3));
 function boundsAt(t){const q=quaternionAt(t),p=positionAt(t),box=new THREE.Box3();for(const corner of corners)box.expandByPoint(corner.clone().applyQuaternion(q).add(p));return box;}
 let minimumClearance=Infinity;
 for(let i=0;i<=400;i++){
  const t=i/40,box=boundsAt(t);
  const q=quaternionAt(t),p=positionAt(t);
  const parts=meshCorners.map(points=>new THREE.Box3().setFromPoints(points.map(v=>v.clone().applyQuaternion(q).add(p))));
  const oriented=orientedParts.map(part=>rotateOBB(part,q,p));
  for(const obstacle of obstacles)if(box.intersectsBox(obstacle.box)&&parts.some(part=>part.intersectsBox(obstacle.box))&&collides(oriented,obstacle))throw Error(`Garment turn intersects ${obstacle.name} at ${t.toFixed(2)}s`);
  const insideBay=sign===1?box.min.x<opening.frontX:box.max.x>opening.frontX;if(!insideBay)continue;
  const rear=sign===1?box.min.x-opening.backX:opening.backX-box.max.x;
  const clearance=Math.min(box.min.z-opening.minZ,opening.maxZ-box.max.z,box.min.y-opening.minY,opening.maxY-box.max.y,rear);minimumClearance=Math.min(minimumClearance,clearance);
  if(clearance<.008)throw Error('Turning garment does not clear the bay');
 }
 return{hookContactAt:9.35,positionAt,quaternionAt,boundsAt,phaseAt:t=>t<2.6?'approaching':t<3.5?'lowering':t<7.4?'translating':t<8.7?'lifting':t<9.35?'hooking':t<14?'redistributing':'complete',minimumClearance,loweringDistance:start.y-lowY,waypoints:[start,lowered,aligned,inside,raised,over,target.clone()]};
}
