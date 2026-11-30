import {fitMeshGroup} from './calibration.js';
import * as T from 'three';
import {GLTFLoader} from '../vendor/GLTFLoader.js';


const stage=document.querySelector('#stage'),canvas=document.querySelector('#render');
function fit(){const s=Math.max(innerWidth/2048,innerHeight/1152);stage.style.transform=`translate(${(innerWidth-2048*s)/2}px,${(innerHeight-1152*s)/2}px) scale(${s})`;}
fit();window.addEventListener('resize',fit);

let renderer,frame;
try{
 const loader=new T.TextureLoader();
 const [photo,clean,{scene:model}]=await Promise.all([loader.loadAsync('assets/room-original.png'),loader.loadAsync('assets/local-cleanplate.png'),new GLTFLoader().loadAsync('assets/furniture-static.glb')]);
 photo.colorSpace=clean.colorSpace=T.SRGBColorSpace;
 renderer=new T.WebGLRenderer({canvas,alpha:true,antialias:true});renderer.setSize(2048,1152,false);renderer.setClearColor(0,0);renderer.outputColorSpace=T.SRGBColorSpace;renderer.toneMapping=T.NoToneMapping;
 const scene=new T.Scene(),camera=new T.OrthographicCamera(-1.05*16/9/2,1.05*16/9/2,.525,-.525,.01,20);
 camera.position.set(.3,.328,4);camera.lookAt(.3,.328,0);camera.updateMatrixWorld();
 // Only reference furniture silhouettes reveal the reconstruction plate.
 const masks=[];
 function patch(key,polygons,lines=[]){const c=document.createElement('canvas');c.width=2048;c.height=1152;const ctx=c.getContext('2d');ctx.fillStyle='white';for(const pts of polygons){ctx.beginPath();ctx.moveTo(...pts[0]);pts.slice(1).forEach(p=>ctx.lineTo(...p));ctx.closePath();ctx.fill();}ctx.strokeStyle='white';ctx.lineWidth=4;for(const [a,b] of lines){ctx.beginPath();ctx.moveTo(...a);ctx.lineTo(...b);ctx.stroke();}const tex=new T.CanvasTexture(c);const mesh=new T.Mesh(new T.PlaneGeometry(1.05*16/9,1.05),new T.MeshBasicMaterial({map:clean,alphaMap:tex,transparent:true,depthWrite:false}));mesh.position.set(.3,.328,-1);mesh.visible=false;scene.add(mesh);masks.push({key,mesh,tex});}
 patch('swing',[[[489,664],[731,660],[731,685],[489,691]]],[[[545,380],[507,667]],[[638,388],[678,666]]]);
 patch('drawer',[[[179,869],[477,858],[475,905],[182,931]]]); scene.add(model);
 const deskParts=[],tableParts=[];
 model.updateMatrixWorld(true);
 model.traverse(o=>{if(!o.isMesh)return;const box=new T.Box3().setFromObject(o);if(o.userData.interaction==='drawer')deskParts.push(o);else if(!o.userData.interaction&&box.max.y<.2)tableParts.push(o);});
 // Transform only independent tabletop/leg meshes; drawer hierarchy stays intact.
 for(const o of tableParts){o.position.x+=.08;o.position.y-=.09;o.scale.y*=1.57;}
 const desk=new T.Group();model.add(desk);
 const drawer=model.getObjectByName('DrawerSlide');
 if(drawer)desk.attach(drawer);
 for(const o of deskParts)if(o.parent!==drawer)desk.attach(o);
 desk.position.set(.018,-.055,0);
 model.updateMatrixWorld(true);
 const swing=model.getObjectByName('SwingPivot');const swingMeshes=[];swing.traverse(o=>{if(o.isMesh)swingMeshes.push(o);});fitMeshGroup(swing,swingMeshes,camera,[490,380,730,688]);
 const drawerMeshes=[];drawer.traverse(o=>{if(o.isMesh)drawerMeshes.push(o);});fitMeshGroup(drawer,drawerMeshes,camera,[179,858,477,931],drawerMeshes.filter(o=>o.name==='DrawerFront'));
 const position=new T.Vector3();
 model.traverse(o=>{if(!o.isMesh)return;
  const geom=o.geometry= o.geometry.clone();const attr=geom.attributes.position,uv=new Float32Array(attr.count*2);
  for(let i=0;i<attr.count;i++){position.fromBufferAttribute(attr,i).applyMatrix4(o.matrixWorld).project(camera);uv[i*2]=(position.x+1)/2;uv[i*2+1]=(position.y+1)/2;}
  geom.setAttribute('uv',new T.BufferAttribute(uv,2));
  // Photograph-baked illumination on real meshes preserves the reference finish at the fixed camera.
  o.material=new T.MeshBasicMaterial({map:photo,side:T.DoubleSide});
 });
 renderer.render(scene,camera);document.body.dataset.ready='true';document.body.dataset.mode='static';
 window.addEventListener('pagehide',()=>{window.removeEventListener('resize',fit);scene.traverse(o=>{o.geometry?.dispose();o.material?.dispose();});photo.dispose();clean.dispose();for(const p of masks)p.tex.dispose();renderer.dispose();},{once:true});
}catch(e){console.error(e);canvas.hidden=true;renderer?.dispose();}
