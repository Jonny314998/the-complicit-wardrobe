import * as THREE from '../explore/vendor/three.module.js';
export function boxOBB(box,matrix=new THREE.Matrix4()){
 const center=box.getCenter(new THREE.Vector3()).applyMatrix4(matrix),size=box.getSize(new THREE.Vector3()).multiplyScalar(.5),e=matrix.elements;
 const axes=[[e[0],e[1],e[2]],[e[4],e[5],e[6]],[e[8],e[9],e[10]]],half=[];
 axes.forEach((axis,i)=>{const length=Math.hypot(...axis);half[i]=size.getComponent(i)*length;for(let n=0;n<3;n++)axis[n]/=length||1;});return {center:center.toArray(),half,axes};
}
export function meshOBBs(group){group.updateMatrixWorld(true);const parts=[];group.traverse(o=>{if(!o.isMesh)return;o.geometry.computeBoundingBox();parts.push(boxOBB(o.geometry.boundingBox,o.matrixWorld));});return parts;}
export function translateOBB(obb,position){return {...obb,center:obb.center.map((v,i)=>v+position.getComponent(i))};}
export function rotateOBB(obb,q,position){return {...obb,center:new THREE.Vector3().fromArray(obb.center).applyQuaternion(q).add(position).toArray(),axes:obb.axes.map(axis=>new THREE.Vector3().fromArray(axis).applyQuaternion(q).toArray())};}
export function overlapsOBB(a,b,padding=0){
 const dot=(x,y)=>x[0]*y[0]+x[1]*y[1]+x[2]*y[2],delta=b.center.map((v,i)=>v-a.center[i]);
 const axes=[...a.axes,...b.axes];for(const u of a.axes)for(const v of b.axes)axes.push([u[1]*v[2]-u[2]*v[1],u[2]*v[0]-u[0]*v[2],u[0]*v[1]-u[1]*v[0]]);
 for(const axis of axes){const length=Math.hypot(...axis);if(length<1e-8)continue;let radius=padding*length;for(let i=0;i<3;i++)radius+=a.half[i]*Math.abs(dot(a.axes[i],axis))+b.half[i]*Math.abs(dot(b.axes[i],axis));if(Math.abs(dot(delta,axis))>radius+1e-7)return false;}return true;
}
export function collides(parts,obstacle,padding=0){const candidates=obstacle.parts||[obstacle.obb||boxOBB(obstacle.box)];return parts.some(part=>candidates.some(other=>overlapsOBB(part,other,padding)));}
