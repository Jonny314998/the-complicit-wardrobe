import * as THREE from '../explore/vendor/three.module.js';
import {createInsertionRoute} from './insertion-route.mjs';
import {createEdgeRoute} from './edge-route.mjs';
import {boxOBB,meshOBBs,translateOBB,collides} from './collision.mjs';
import {visibleLayout,replacementCandidates,nameKey,displayedRecords} from './wardrobe-policy.mjs';
let prepared;
function liveLayout(){try{return top.ExperienceWardrobeLayout}catch{return null}}
export async function prepareSlots(){if(liveLayout())return liveLayout();const layout=await(prepared??=fetch(new URL('./slot-layout.json',import.meta.url)).then(r=>{if(!r.ok)throw Error('Wardrobe layout unavailable');return r.json();}));return liveLayout()||layout;}
export async function syncWardrobeLayout(model){
 const template=await prepareSlots(),objects=new Map(),key=name=>name.replace(/[\s.]+/g,'_');model.updateMatrixWorld(true);model.traverse(o=>{if(o.isMesh)objects.set(key(o.name),o);});
 const measure=item=>{const mesh=objects.get(key(item.name));if(!mesh)return item;mesh.geometry.computeBoundingBox();const bounds=new THREE.Box3().setFromObject(mesh);return {...item,min:bounds.min.toArray(),max:bounds.max.toArray(),obb:boxOBB(mesh.geometry.boundingBox,mesh.matrixWorld)};};
 const layout={...template,obstacles:template.obstacles.map(measure),garments:template.garments.map(measure),measuredFrom:'active-rendered-scene'};try{top.ExperienceWardrobeLayout=layout}catch{}return layout;
}
export class NoWardrobeSpace extends Error{constructor(){super('No clear wardrobe bay fits this garment');}}
export function planPlacement(garment,layout,records=[],{allowRotation=true}={}){
 const displayed=displayedRecords(records);
 try{return findWithReplacements(garment,layout,records,displayed);}catch(error){if(!(error instanceof NoWardrobeSpace)||!allowRotation)throw error;}
 const active=visibleLayout(layout,records),rotated=[];
 // Preserve all records. Retire only the earliest displayed visitor garments,
 // and only when both empty gaps and replaceable supplied duplicates fail.
 for(const older of displayed.filter(record=>record.placement)){
  rotated.push(older.id);const remaining=displayed.filter(record=>!rotated.includes(record.id));
  try{return {...findPlacement(garment,active,remaining),rotatedGarments:[...rotated]};}catch(error){if(!(error instanceof NoWardrobeSpace))throw error;}
 }
 throw new NoWardrobeSpace();
}
function findWithReplacements(garment,layout,records,displayed){
 const active=visibleLayout(layout,records);
 try{return findPlacement(garment,active,displayed);}catch(error){if(!(error instanceof NoWardrobeSpace))throw error;}
 const candidates=replacementCandidates(layout,records);
 // Remove as few duplicates as possible, only after all existing empty slots fail.
 // Dry-run the complete route; no scene/store is changed unless it succeeds.
 const replacementBays=[...active.bays].sort((a,b)=>a.centerZ-b.centerZ||a.x-b.x);
 for(let count=1;count<=3;count++)for(const bay of replacementBays){
  const items=candidates.filter(item=>item.min[0]*bay.x>0&&item.max[2]>bay.minZ&&item.min[2]<bay.maxZ);
  function* combinations(start=0,chosen=[]){if(chosen.length===count){yield chosen;return;}for(let i=start;i<items.length;i++)yield* combinations(i+1,[...chosen,items[i]]);}
  for(const removed of combinations()){
   const keys=new Set(removed.map(item=>nameKey(item.name))),preferredZ=removed.reduce((sum,item)=>sum+(item.min[2]+item.max[2])/2,0)/removed.length,trial={...active,bays:[{...bay,preferredZ}],obstacles:active.obstacles.filter(item=>!keys.has(nameKey(item.name))),garments:active.garments.filter(item=>!keys.has(nameKey(item.name)))};
   try{return {...findPlacement(garment,trial,displayed),replacedOriginals:removed.map(item=>item.name)};}catch(error){if(!(error instanceof NoWardrobeSpace))throw error;}
  }
 }
 throw new NoWardrobeSpace();
}
function findPlacement(garment,layout,records=[]){
 const asBox=o=>new THREE.Box3(new THREE.Vector3().fromArray(o.min),new THREE.Vector3().fromArray(o.max));
 const obstacles=layout.obstacles.map(o=>({name:o.name,box:asBox(o),obb:o.obb}));
 for(const record of records)if(record.placement)obstacles.push({name:record.id,box:asBox(record.placement.bounds),parts:record.placement.parts});
 const available=layout.bays.map(bay=>({...bay,occupants:obstacles.filter(o=>o.box.max.z>bay.minZ&&o.box.min.z<bay.maxZ&&o.box.min.x*bay.x>0&&o.box.max.y>1.2&&o.box.min.y<2.6).length})).sort((a,b)=>a.occupants-b.occupants||b.centerZ-a.centerZ||a.x-b.x);
 for(const bay of available){
  garment.position.set(0,0,0);garment.quaternion.fromArray(bay.quaternion);garment.updateMatrixWorld(true);
  const bounds=new THREE.Box3().setFromObject(garment);
  const relativeParts=[];garment.traverse(object=>{if(object.isMesh)relativeParts.push(new THREE.Box3().setFromObject(object));});
  const orientedParts=meshOBBs(garment);
  const lo=bay.minZ-bounds.min.z+.025,hi=bay.maxZ-bounds.max.z-.025;if(lo>hi)continue;
  const candidates=Number.isFinite(bay.preferredZ)?[THREE.MathUtils.clamp(bay.preferredZ,lo,hi),(lo+hi)/2]:[(lo+hi)/2];for(let z=lo;z<=hi;z+=.025)candidates.push(z);
  for(const z of candidates){
   const target=new THREE.Vector3(bay.x,bay.y,z),box=new THREE.Box3(bounds.min.clone().add(target),bounds.max.clone().add(target));
   const placedParts=orientedParts.map(part=>translateOBB(part,target));
   if(obstacles.some(o=>box.clone().expandByScalar(.025).intersectsBox(o.box)&&collides(placedParts,o,.012)))continue;
   try{
    let route,routeVariant='straight',entryZ,pathOptions={};
    try{const variants=[{}, {nearCabinet:true,outsideMargin:.015}, ...[0,.04,.08].flatMap(lowOffset=>[{lowOffset},{nearCabinet:true,outsideMargin:.015,lowOffset}])];let lastError;for(const variant of variants){try{route=createInsertionRoute(bounds,target,bay,obstacles,{...variant,parts:orientedParts});pathOptions=variant;break;}catch(error){lastError=error;}}if(!route)throw lastError;}
    catch{routeVariant='edge-on';let lastError;for(const offset of [-.12,0,.12,-.25,.25]){for(const variant of [{},{lowOffset:.04},{nearCabinet:true,outsideMargin:.015},{nearCabinet:true,outsideMargin:.015,lowOffset:.04}]){try{entryZ=z+offset;route=createEdgeRoute(garment,target,new THREE.Quaternion().fromArray(bay.quaternion),bay,obstacles,entryZ,variant);pathOptions=variant;break;}catch(error){lastError=error;}}if(route)break;}if(!route)throw lastError;}
    const neighbours=layout.garments.slice().sort((a,b)=>Math.hypot((a.min[0]+a.max[0])/2-target.x,(a.min[2]+a.max[2])/2-z)-Math.hypot((b.min[0]+b.max[0])/2-target.x,(b.min[2]+b.max[2])/2-z)).slice(0,3).map(o=>o.name);
    return{bay:bay.id,side:bay.side,target:target.toArray(),quaternion:[...bay.quaternion],reference:bay.reference,routeVariant,pathOptions,parts:placedParts,...(entryZ===undefined?{}:{entryZ}),opening:{frontX:bay.frontX,backX:bay.backX,minZ:bay.minZ,maxZ:bay.maxZ,minY:bay.minY,maxY:bay.maxY},bounds:{min:box.min.toArray(),max:box.max.toArray()},clearance:route.minimumClearance,effectTargets:neighbours};
   }catch{/* Try the next actual empty interval, keeping existing contents fixed. */}
  }
 }
 throw new NoWardrobeSpace();
}
