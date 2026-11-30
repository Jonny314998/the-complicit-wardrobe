import * as THREE from '../explore/vendor/three.module.js';
import {createInsertionRoute} from './insertion-route.mjs';
import {createEdgeRoute} from './edge-route.mjs';
let prepared;
export function prepareSlots(){return prepared??=fetch(new URL('./slot-layout.json',import.meta.url)).then(r=>{if(!r.ok)throw Error('Wardrobe layout unavailable');return r.json();});}
export class NoWardrobeSpace extends Error{constructor(){super('No clear wardrobe bay fits this garment');}}
export function planPlacement(garment,layout,records=[]){
 const asBox=o=>new THREE.Box3(new THREE.Vector3().fromArray(o.min),new THREE.Vector3().fromArray(o.max));
 const obstacles=layout.obstacles.map(o=>({name:o.name,box:asBox(o)}));
 for(const record of records)if(record.placement)obstacles.push({name:record.id,box:asBox(record.placement.bounds)});
 const available=layout.bays.map(bay=>({...bay,occupants:obstacles.filter(o=>o.box.max.z>bay.minZ&&o.box.min.z<bay.maxZ&&o.box.min.x*bay.x>0&&o.box.max.y>1.2&&o.box.min.y<2.6).length})).sort((a,b)=>a.occupants-b.occupants||b.centerZ-a.centerZ||a.x-b.x);
 for(const bay of available){
  garment.position.set(0,0,0);garment.quaternion.fromArray(bay.quaternion);garment.updateMatrixWorld(true);
  const bounds=new THREE.Box3().setFromObject(garment);
  const relativeParts=[];garment.traverse(object=>{if(object.isMesh)relativeParts.push(new THREE.Box3().setFromObject(object));});
  const lo=bay.minZ-bounds.min.z+.025,hi=bay.maxZ-bounds.max.z-.025;if(lo>hi)continue;
  const candidates=[(lo+hi)/2];for(let z=lo;z<=hi;z+=.045)candidates.push(z);
  for(const z of candidates){
   const target=new THREE.Vector3(bay.x,bay.y,z),box=new THREE.Box3(bounds.min.clone().add(target),bounds.max.clone().add(target));
   if(obstacles.some(o=>box.clone().expandByScalar(.025).intersectsBox(o.box)&&relativeParts.some(part=>part.clone().translate(target).expandByScalar(.012).intersectsBox(o.box))))continue;
   try{
    let route,routeVariant='straight',entryZ;
    try{route=createInsertionRoute(bounds,target,bay,obstacles);}
    catch{routeVariant='edge-on';entryZ=z-.12;route=createEdgeRoute(garment,target,new THREE.Quaternion().fromArray(bay.quaternion),bay,obstacles,entryZ);}
    const neighbours=layout.garments.slice().sort((a,b)=>Math.hypot((a.min[0]+a.max[0])/2-target.x,(a.min[2]+a.max[2])/2-z)-Math.hypot((b.min[0]+b.max[0])/2-target.x,(b.min[2]+b.max[2])/2-z)).slice(0,3).map(o=>o.name);
    return{bay:bay.id,side:bay.side,target:target.toArray(),quaternion:[...bay.quaternion],reference:bay.reference,routeVariant,...(entryZ===undefined?{}:{entryZ}),opening:{frontX:bay.frontX,backX:bay.backX,minZ:bay.minZ,maxZ:bay.maxZ,minY:bay.minY,maxY:bay.maxY},bounds:{min:box.min.toArray(),max:box.max.toArray()},clearance:route.minimumClearance,effectTargets:neighbours};
   }catch{/* Try the next actual empty interval, keeping existing contents fixed. */}
  }
 }
 throw new NoWardrobeSpace();
}
