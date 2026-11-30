import * as T from 'three';
// Calibrate real mesh vertices in the fixed reference view; preserve their depth.
export function fitMeshGroup(root,meshes,camera,rect,referenceMeshes=meshes){
 root.updateWorldMatrix(true,true);
 const points=[],v=new T.Vector3();
 for(const mesh of referenceMeshes){const a=mesh.geometry.attributes.position;for(let i=0;i<a.count;i++){v.fromBufferAttribute(a,i).applyMatrix4(mesh.matrixWorld).project(camera);points.push([1024*(v.x+1),576*(1-v.y)]);}}
 const xs=points.map(p=>p[0]),ys=points.map(p=>p[1]);
 const minX=xs.reduce((a,b)=>Math.min(a,b),Infinity),maxX=xs.reduce((a,b)=>Math.max(a,b),-Infinity),minY=ys.reduce((a,b)=>Math.min(a,b),Infinity),maxY=ys.reduce((a,b)=>Math.max(a,b),-Infinity);
 function map(world){const p=world.clone().project(camera);const x=1024*(p.x+1),y=576*(1-p.y);p.x=2*(rect[0]+(x-minX)/(maxX-minX)*(rect[2]-rect[0]))/2048-1;p.y=1-2*(rect[1]+(y-minY)/(maxY-minY)*(rect[3]-rect[1]))/1152;return p.unproject(camera);}
 for(const mesh of meshes){mesh.geometry=mesh.geometry.clone();const a=mesh.geometry.attributes.position,inv=mesh.matrixWorld.clone().invert();for(let i=0;i<a.count;i++){v.fromBufferAttribute(a,i).applyMatrix4(mesh.matrixWorld);v.copy(map(v)).applyMatrix4(inv);a.setXYZ(i,v.x,v.y,v.z);}a.needsUpdate=true;mesh.geometry.computeVertexNormals();mesh.geometry.computeBoundingSphere();}
 // Move the joint to the calibrated anchor while preserving the rest pose.
 const origin=map(root.getWorldPosition(new T.Vector3()));const matrices=root.children.map(c=>c.matrixWorld.clone());root.position.copy(root.parent.worldToLocal(origin));root.updateWorldMatrix(true,false);root.children.forEach((c,i)=>{c.matrix.copy(root.matrixWorld.clone().invert().multiply(matrices[i]));c.matrix.decompose(c.position,c.quaternion,c.scale);});root.updateWorldMatrix(true,true);
}
