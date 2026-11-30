import * as THREE from '../explore/vendor/three.module.js';
import {GLTFLoader} from '../explore/vendor/GLTFLoader.js';
import {createTailoringPlan,profileAt} from './tailoring.mjs';
import {clothBackMaterial,rearShell,wrapSection} from './volume.mjs';
import {prepareFabric,applyFabric} from './fabric.mjs';
import {fabricProfile} from './fabric-profiles.mjs';
import {createCleanHanger} from './hanger.mjs';
import {closeClothSheet} from './cloth-seams.mjs';
import {createClothGeometry,clothProfileAt,prepareClothTemplates} from './masked-cloth.mjs';
import {shoulderSupports} from './shoulder-support.mjs';
const asset=new URL('./assets/',import.meta.url),loader=new THREE.TextureLoader();let prepared;
function smoothSectionNormals(geometry,sectionAt){
 const p=geometry.attributes.position,n=geometry.attributes.normal;
 // Derive normals from the continuous cloth volume, rather than the staircase
 // formed by alpha-cut image rows. This removes horizontal highlight banding.
 for(let i=0;i<p.count;i++){
  const y=p.getY(i),s=sectionAt(y),lo=sectionAt(y-.012),hi=sectionAt(y+.012),r=THREE.MathUtils.clamp((p.getX(i)-s.center)/Math.max(.001,s.half),-.9999,.9999),root=Math.sqrt(1-r*r);
  const dc=THREE.MathUtils.clamp((hi.center-lo.center)/.024,-1.2,1.2),dh=THREE.MathUtils.clamp((hi.half-lo.half)/.024,-1.2,1.2),dd=THREE.MathUtils.clamp((hi.depth-lo.depth)/.024,-1.2,1.2);
  const v=new THREE.Vector3(r*s.depth,-r*s.depth*dc-r*r*s.depth*dh-root*root*s.half*dd,root*s.half).normalize();n.setXYZ(i,v.x,v.y,v.z);
 }n.needsUpdate=true;
}
export function prepareGarments(){return prepared??=Promise.all([fetch(new URL('anchors-v2.json',asset)).then(r=>{if(!r.ok)throw Error('Garment anchor metadata unavailable');return r.json();}),new GLTFLoader().loadAsync(new URL('original-hanger-v2.glb',asset).href),Promise.all(['toile-1','toile-2','toile-3','toile-4','toile-5','toile-6','piece-1','piece-2','piece-3','piece-4','piece-5'].map(async name=>{const texture=await loader.loadAsync(new URL(name+'.png',asset).href);texture.colorSpace=THREE.SRGBColorSpace;texture.anisotropy=4;return[name,texture];})),fetch(new URL('./cloth-outline.json?v=2',import.meta.url)).then(r=>{if(!r.ok)throw Error('Cloth seams unavailable');return r.json();})]).then(async([images,hanger,textures,outlines])=>{for(const name of Object.keys(images))images[name].necklineT=outlines[name]?.necklineT;await prepareClothTemplates(outlines);return{images,hanger:hanger.scene,textures:new Map(textures),outlines};});}
function surface(name,width,height,assets){
 const info=assets.images[name],geo=createClothGeometry(width,height,assets.outlines?.[name]),uv=geo.attributes.uv,[x0,y0,x1,y1]=info.bounds;
 for(let i=0;i<uv.count;i++)uv.setXY(i,(x0+uv.getX(i)*(x1-x0))/info.width,1-(y1-uv.getY(i)*(y1-y0))/info.height);
 const material=new THREE.MeshPhysicalMaterial({map:assets.textures.get(name),side:THREE.DoubleSide,roughness:.84,metalness:0,alphaTest:.12,envMapIntensity:.38});
 const mesh=new THREE.Mesh(geo,material);mesh.name=name;mesh.castShadow=true;mesh.receiveShadow=true;mesh.userData.height=height;return mesh;
}
export async function createGarment(record){
 if(record.materials?.fabricId)record={...record,materials:{...record.materials,...fabricProfile(record.materials.fabricId)}};
 const [assets,fabricTexture]=await Promise.all([prepareGarments(),prepareFabric(record.materials)]);
 return buildGarment(record,assets,fabricTexture);
}
export function buildGarment(record,assets,fabricTexture=null){
 const group=new THREE.Group(),clothRoot=new THREE.Group();group.name='Shared garment '+record.id;clothRoot.name='Fitted cloth layers';group.add(clothRoot);
 const tailoring=createTailoringPlan(record,assets.images),{height:h,width:w,top}=tailoring;
 const base=surface(record.base.asset,w,h,assets);base.position.y=top-h/2;const position=base.geometry.attributes.position;
 for(let i=0;i<position.count;i++){const y=position.getY(i)+base.position.y,t=(top-y)/h,source=clothProfileAt(assets.outlines?.[record.base.asset],t)||profileAt(assets.images[record.base.asset],t),section=tailoring.bodySection(y),fraction=THREE.MathUtils.clamp((position.getX(i)/w-(source.left+source.right)/2)/Math.max(.0001,(source.right-source.left)/2),-1,1),x=section.center+fraction*section.half;position.setXYZ(i,x,position.getY(i),section.depth*Math.sqrt(Math.max(0,1-fraction*fraction)));}base.geometry.computeVertexNormals();clothRoot.add(base);
 smoothSectionNormals(base.geometry,y=>tailoring.bodySection(y+base.position.y));
 const baseBack=rearShell(row=>({y:top-row*h,...tailoring.bodySection(top-row*h)}),clothBackMaterial(assets.textures.get(record.base.asset)),{start:.045,end:.995,originY:base.position.y,name:'Inner toile side and back volume'});base.add(baseBack);
 closeClothSheet(base,assets.outlines?.[record.base.asset],(u,row)=>{const y=top-row*h,x=(u-.5)*w*tailoring.widthFactor(row)+tailoring.centerOffset(row);return new THREE.Vector3(x,y-base.position.y,tailoring.bodyDepth(x,y));},assets.textures.get(record.base.asset),{thickness:Math.max(.0004,(record.materials.thickness||.004)*.4)});
 const parts=[];
 for(const plan of tailoring.plans){
  const mesh=surface('piece-'+plan.id,plan.width,plan.height,assets),pos=mesh.geometry.attributes.position,bodyUV=new Float32Array(pos.count*2),[bx0,by0,bx1,by1]=assets.images[record.base.asset].bounds,bi=assets.images[record.base.asset];
  function pointAt(u,row){
   const y=plan.height*(.5-row),globalY=y+plan.y,s=tailoring.sectionForPlan(plan,row),body=tailoring.bodySection(globalY),native=(u-.5)*plan.width;
   const source=clothProfileAt(assets.outlines?.['piece-'+plan.id],row)||profileAt(assets.images['piece-'+plan.id],row);
   let globalX;
   if(plan.id===1||plan.id===2){const middle=(source.left+source.right)/2*plan.width,half=Math.max(.01,(source.right-source.left)/2*plan.width),fraction=THREE.MathUtils.clamp((native-middle)/half,-1,1);globalX=s.center+s.half*fraction;}
   else{const sourceHalf=(source.right-source.left)*plan.width/2,scale=s.half/Math.max(.03,body.half,plan.id===5?0:sourceHalf);globalX=body.center+(native+plan.x-body.center)*scale;}
   const radius=(globalX-s.center)/s.half,relief=plan.id===5?.007*Math.sin(Math.PI*row)*(1.4-.8*plan.drape)*Math.max(0,1-radius*radius):0;
   return new THREE.Vector3(globalX-plan.x,y,s.depth*Math.sqrt(Math.max(0,1-radius*radius))+relief);
  }
  for(let i=0;i<pos.count;i++){
   const row=(plan.height/2-pos.getY(i))/plan.height,u=pos.getX(i)/plan.width+.5,p=pointAt(u,row),x=p.x,y=p.y,z=p.z,globalY=y+plan.y;
   const globalX=x+plan.x;pos.setXYZ(i,x,y,z);
   const t=(top-globalY)/h,section=tailoring.sectionForPlan(plan,row),body=tailoring.bodySection(globalY),projectedX=body.center+(globalX-section.center)*body.half/section.half,bodyX=(projectedX-tailoring.centerOffset(t))/tailoring.widthFactor(t);bodyUV[i*2]=(bx0+(bodyX/w+.5)*(bx1-bx0))/bi.width;bodyUV[i*2+1]=1-(by0+t*(by1-by0))/bi.height;
  }
  mesh.geometry.setAttribute('bodyUV',new THREE.BufferAttribute(bodyUV,2));mesh.geometry.computeVertexNormals();mesh.position.set(plan.x,plan.y,0);mesh.userData.destination=mesh.position.clone();mesh.userData.tailoring=plan;
  smoothSectionNormals(mesh.geometry,y=>{const s=tailoring.sectionForPlan(plan,(plan.height/2-y)/plan.height);return{...s,center:s.center-plan.x};});
  if(plan.id===1||plan.id===3){const back=rearShell(row=>{const s=tailoring.sectionForPlan(plan,row);if(plan.id===1)return s;const source=clothProfileAt(assets.outlines?.['piece-3'],row)||profileAt(assets.images['piece-3'],row),left=pointAt(source.left+.5,row).x+plan.x,right=pointAt(source.right+.5,row).x+plan.x;return{...s,startAngle:Math.asin(THREE.MathUtils.clamp((right-s.center)/s.half,-1,1)),endAngle:2*Math.PI+Math.asin(THREE.MathUtils.clamp((left-s.center)/s.half,-1,1))};},clothBackMaterial(assets.textures.get(record.base.asset)),{start:.04,end:.97,originX:plan.x,originY:plan.y,name:plan.id===1?'Waist wrap continuous sides and back':'Shoulder cover continuous sides and back'});mesh.add(back);mesh.userData.envelopsInnerToile=true;}
  if(plan.clipToBody){mesh.material.onBeforeCompile=shader=>{
   shader.uniforms.toileMask={value:assets.textures.get(record.base.asset)};shader.uniforms.tuckY={value:plan.tuckBelow??-100};
   shader.vertexShader='attribute vec2 bodyUV;varying vec2 vToileUV;varying float vAttachmentY;\n'+shader.vertexShader.replace('#include <begin_vertex>',`#include <begin_vertex>\nvToileUV=bodyUV;vAttachmentY=position.y+${plan.y.toFixed(7)};`);
   shader.fragmentShader='uniform sampler2D toileMask;uniform float tuckY;varying vec2 vToileUV;varying float vAttachmentY;\n'+shader.fragmentShader.replace('#include <alphatest_fragment>','#include <alphatest_fragment>\nif(texture2D(toileMask,vToileUV).a<0.49||vAttachmentY<tuckY)discard;');
  };mesh.material.customProgramCacheKey=()=>`supported-drape-${record.base.asset}-${plan.y.toFixed(5)}`;}
  closeClothSheet(mesh,assets.outlines?.['piece-'+plan.id],pointAt,assets.textures.get(record.base.asset),{thickness:.0016+(record.materials.thickness||.004)*.25});
  if(plan.id===2){const section=tailoring.sectionForPlan(plan,.012),band=new THREE.Mesh(new THREE.CylinderGeometry(1,1,.018,64,1,true),clothBackMaterial(assets.textures.get(record.base.asset)));band.scale.set(section.half,1,section.depth);band.position.set(section.center-plan.x,plan.top-plan.y-.006,0);band.name='Skirt panels sewn waist support';mesh.add(band);}
  clothRoot.add(mesh);parts.push(mesh);
 }
 clothRoot.updateMatrixWorld(true);
 for(const root of [base,...parts])root.traverse(mesh=>{if(!mesh.isMesh)return;const pos=mesh.geometry.attributes.position,uv=new Float32Array(pos.count*2),point=new THREE.Vector3();for(let i=0;i<pos.count;i++){point.fromBufferAttribute(pos,i).applyMatrix4(mesh.matrixWorld);uv[i*2]=point.x+.6;uv[i*2+1]=point.y+1.7;}mesh.geometry.setAttribute('fabricUV',new THREE.BufferAttribute(uv,2));applyFabric(mesh.material,record.materials,fabricTexture);});
 const white=new THREE.Color('#ffffff'),dye=new THREE.Color(record.colour.hex),clothMaterials=new Set();
 clothRoot.traverse(mesh=>{if(mesh.isMesh)for(const material of Array.isArray(mesh.material)?mesh.material:[mesh.material]){material.userData.cloth=true;clothMaterials.add(material);}});
 function setDye(amount){for(const material of clothMaterials)material.color.copy(white).lerp(dye,amount);}
 function assemble(t){setDye(THREE.MathUtils.smoothstep(t,1.6,4.7));parts.forEach((mesh,i)=>{const p=THREE.MathUtils.smoothstep(t,4.7+i*1.45,6.25+i*1.45),d=mesh.userData.destination;mesh.visible=p>0;mesh.position.copy(d);mesh.position.x+=(i%2?1:-1)*(1-p)*.50;mesh.position.y+=(1-p)*.16;mesh.position.z+=(1-p)*.25;mesh.rotation.z=(i%2?-.08:.08)*(1-p);});}
 function complete(){setDye(1);parts.forEach(mesh=>{mesh.visible=true;mesh.position.copy(mesh.userData.destination);mesh.rotation.z=0;});}
 function dispose(){for(const root of [base,...parts,hanger])root.traverse(mesh=>{if(mesh.isMesh){mesh.geometry.dispose();mesh.material.dispose();}});}
 complete();
 // Fit the combination to the bay, then calibrate both wooden shoulders to
 // the actual garment seam. The hook/rail anchor stays in its original place.
 clothRoot.rotation.y=THREE.MathUtils.degToRad(24);clothRoot.updateMatrixWorld(true);
 const box=new THREE.Box3().setFromObject(clothRoot),fit=Math.min(1,.49/Math.max(.01,-box.min.x,box.max.x),.46/Math.max(.01,-box.min.z,box.max.z),1.46/Math.max(.01,top-box.min.y));
 clothRoot.rotation.y=0;clothRoot.scale.setScalar(fit);clothRoot.position.y=top*(1-fit);
 const support=shoulderSupports(base,clothRoot,tailoring),hanger=createCleanHanger(assets.hanger,support);group.add(hanger);
 group.userData.hangerSupport={...support,method:'actual alpha-cut shoulder intersections; wood sits 3mm beneath cloth; fixed rail hook'};
 group.userData.clothMaterialCount=clothMaterials.size;
 group.userData.fit=fit;
 group.userData.layering=tailoring.plans.map(({id,anchor,role,depth,tuckBelow})=>({id,anchor,role,depth,tuckBelow}));group.userData.selection={id:record.id,colour:record.colour.hex,base:record.base.asset,materials:record.materials.fabricId,order:record.layering.order};return{group,base,parts,hanger,tailoring,setDye,assemble,complete,dispose};
}
