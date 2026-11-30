import * as THREE from '../explore/vendor/three.module.js';
export function clothBackMaterial(texture){
 const material=new THREE.MeshPhysicalMaterial({map:texture,roughness:.86,metalness:0,side:THREE.DoubleSide,envMapIntensity:.38});
 material.onBeforeCompile=shader=>{shader.fragmentShader=shader.fragmentShader.replace('#include <map_fragment>',`#ifdef USE_MAP
 vec2 clothPatch=vec2(.43,.34)+fract(vMapUv*vec2(3.,5.))*.08;
 vec4 clothSample=texture2D(map,clothPatch);diffuseColor*=vec4(clothSample.rgb,1.);
 #endif`);};material.customProgramCacheKey=()=> 'original-toile-fabric-patch';return material;
}
export function wrapSection(tailoring,plan,row){
 if(tailoring.sectionForPlan)return tailoring.sectionForPlan(plan,row);
 const y=plan.top-row*plan.height,s=tailoring.bodySection(y),flare=THREE.MathUtils.smoothstep(row,.12,.86);
 return{y,center:s.center,half:s.half+.018*flare,depth:s.depth+plan.depth+(.045+.02*(1-(plan.drape??.6)))*flare};
}
export function rearShell(section,material,{start=0,end=1,originX=0,originY=0,name='Cloth rear shell'}={}){
 const cols=64,rows=192,positions=[],uv=[],indices=[];
 for(let r=0;r<=rows;r++){const row=start+(end-start)*r/rows,s=section(row);for(let c=0;c<=cols;c++){const first=s.startAngle??Math.PI/2,last=s.endAngle??3*Math.PI/2,phi=first+c/cols*(last-first);positions.push(s.center+s.half*Math.sin(phi)-originX,s.y-originY,s.depth*Math.cos(phi));uv.push(c/cols,r/rows);}}
 for(let r=0;r<rows;r++)for(let c=0;c<cols;c++){const a=r*(cols+1)+c,b=a+cols+1;indices.push(a,b,a+1,b,b+1,a+1);}
 const geometry=new THREE.BufferGeometry();geometry.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));geometry.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));geometry.setIndex(indices);geometry.computeVertexNormals();
 const normal=geometry.attributes.normal;
 for(let r=0;r<=rows;r++){const row=start+(end-start)*r/rows,s=section(row),a=section(Math.max(start,row-.008)),b=section(Math.min(end,row+.008)),dy=b.y-a.y,dc=Math.abs(dy)>.00001?THREE.MathUtils.clamp((b.center-a.center)/dy,-1.2,1.2):0,dh=Math.abs(dy)>.00001?THREE.MathUtils.clamp((b.half-a.half)/dy,-1.2,1.2):0,dd=Math.abs(dy)>.00001?THREE.MathUtils.clamp((b.depth-a.depth)/dy,-1.2,1.2):0;for(let c=0;c<=cols;c++){const first=s.startAngle??Math.PI/2,last=s.endAngle??3*Math.PI/2,phi=first+c/cols*(last-first),x=Math.sin(phi),z=Math.cos(phi),v=new THREE.Vector3(x*s.depth,-x*s.depth*dc-x*x*s.depth*dh-z*z*s.half*dd,z*s.half).normalize();normal.setXYZ(r*(cols+1)+c,v.x,v.y,v.z)}}
 const mesh=new THREE.Mesh(geometry,material);mesh.name=name;mesh.castShadow=true;mesh.receiveShadow=true;mesh.userData.wrapsAroundBack=true;return mesh;
}
