import {driveSpeed} from '../audio-motion.mjs';
import * as THREE from 'three';
import {GLTFLoader} from './vendor/GLTFLoader.js';
const W=2048,H=1152,stage=document.querySelector('#stage');
// Reference-space rectangles, back to front. Original mesh data stays untouched.
const originalFootprints=[
 {x:1019,y:700,w:140,h:35}, {x:658,y:726,w:184,h:44},
 {x:1404,y:730,w:190,h:46}, {x:282,y:834,w:258,h:74},
 {x:1783,y:832,w:258,h:74}, {x:445,y:960,w:264,h:93},
 {x:1624,y:961,w:282,h:98}, {x:1024,y:991,w:386,h:115}
];
// Keep the photo cleanup fixed while moving the models onto the outer rail.
const placements=originalFootprints.map((p,i)=>({...p,...[
 {x:1019,y:700}, {x:658,y:718}, {x:1404,y:722},
 {x:165,y:875}, {x:1890,y:875}, {x:375,y:1012},
 {x:1700,y:1012}, {x:1024,y:1050}
][i]}));
// One shared disc diameter; only floor depth changes its projected size.
// This replaces the unrelated widths inherited from the reference footprints.
const discDiameter=240, floorHorizonY=300, referenceDepthY=875;
placements.forEach(p=>{
 const perspective=(p.y-floorHorizonY)/(referenceDepthY-floorHorizonY);
 p.w=discDiameter*perspective;
 p.h=p.w*(.22+.08*perspective);
});
const patches=[...originalFootprints,{x:375,y:761,w:130,h:40}];
const masks=patches.map(p=>`radial-gradient(ellipse ${p.w*.59/W*100}% ${p.h*.78/H*100}% at ${p.x/W*100}% ${p.y/H*100}%,#000 70%,transparent 100%)`).join(',');
document.querySelector('#restoration').style.maskImage=masks;
const renderer=new THREE.WebGLRenderer({alpha:true,antialias:true});renderer.domElement.id='model';
renderer.setPixelRatio(Math.min(devicePixelRatio,2));renderer.outputColorSpace=THREE.SRGBColorSpace;
renderer.toneMapping=THREE.ACESFilmicToneMapping;renderer.toneMappingExposure=.85;stage.append(renderer.domElement);
const scene=new THREE.Scene(),camera=new THREE.OrthographicCamera(-W/2,W/2,H/2,-H/2,.1,5000);camera.position.z=2500;
// Put the existing pole-base occlusion below the people, above the rear disc.
document.querySelector('#pole').style.display='none';
document.querySelector('#stage>img').src='assets/room-without-lamp.png';
document.querySelector('#restoration').style.display='none';
renderer.domElement.style.opacity='0';
new THREE.TextureLoader().load('assets/source-lamp.png',texture=>{
 texture.colorSpace=THREE.SRGBColorSpace;
 const outline=[[460,0],[925,0],[925,400],[724,400],[724,800],[704,835],[724,890],[765,905],[765,936],[597,936],[597,900],[640,890],[640,800],[645,400],[460,400]];
 const shape=new THREE.Shape();outline.forEach(([x,y],i)=>{const method=i?'lineTo':'moveTo';shape[method](x-W/2,H/2-y);});shape.closePath();
 const geometry=new THREE.ShapeGeometry(shape),positions=geometry.attributes.position,uv=geometry.attributes.uv;
 for(let i=0;i<positions.count;i++){
  const x=positions.getX(i)+W/2,y=H/2-positions.getY(i);
  uv.setXY(i,x/W,1-y/H);
  positions.setXY(i,(x-680)*1.9+1024-W/2,H/2-((y-920)*1.25+835));
 }
 const pole=new THREE.Mesh(geometry,new THREE.MeshBasicMaterial({map:texture,toneMapped:false,transparent:true,alphaTest:.04}));
 pole.position.z=400;scene.add(pole);document.body.dataset.lamp='ready';render();
});
scene.add(new THREE.HemisphereLight(0xffe1bb,0x504235,1.8));
const key=new THREE.DirectionalLight(0xffdfb4,2.3);key.position.set(-300,900,1000);scene.add(key);
const fill=new THREE.DirectionalLight(0xb3bcc4,.3);fill.position.set(900,0,700);scene.add(fill);
// Use the room's own colours as soft environment reflection for aged bronze.
new THREE.TextureLoader().load('assets/reference.png',texture=>{
 texture.colorSpace=THREE.SRGBColorSpace;texture.mapping=THREE.EquirectangularReflectionMapping;
 const pmrem=new THREE.PMREMGenerator(renderer);scene.environment=pmrem.fromEquirectangular(texture).texture;pmrem.dispose();texture.dispose();render();
});
const shadowCanvas=document.createElement('canvas');shadowCanvas.width=128;shadowCanvas.height=128;
const ctx=shadowCanvas.getContext('2d'),grad=ctx.createRadialGradient(64,64,12,64,64,64);grad.addColorStop(0,'rgba(25,14,5,.55)');grad.addColorStop(.6,'rgba(25,14,5,.30)');grad.addColorStop(1,'rgba(25,14,5,0)');ctx.fillStyle=grad;ctx.fillRect(0,0,128,128);
const shadowTexture=new THREE.CanvasTexture(shadowCanvas);
const platformOrder=[7,5,3,1,0,2,4,6];
const carriers=placements.map((p,i)=>{
 const carrier=new THREE.Group();carrier.name=`platform-${i}`;scene.add(carrier);
 return {carrier,angle:platformOrder.indexOf(i)*Math.PI/4,rotors:[]};
});
let readyDiscs=false,readyPeople=false,transitionReleased=false;
window.addEventListener('message',event=>{
 if(event.origin===location.origin&&event.source===parent&&event.data?.type==='turntable-start'){
  transitionReleased=true;motionTime=0;lastTime=null;
 }
});
// Uniform mechanical indexing: 45 degrees in 4 seconds, then a 1-second dwell.
const travelSeconds=4,dwellSeconds=1,stepAngle=Math.PI/4;
// Brief motor acceleration/braking; the middle 76% remains constant-speed.
// Integral of a smoothstep velocity ramp, continuous in speed and acceleration.
function mechanicalProgress(t){
 const ramp=.12,cruise=1/(1-ramp);
 const integral=u=>u*u*u-.5*u*u*u*u;
 if(t<ramp)return cruise*ramp*integral(t/ramp);
 if(t>1-ramp)return 1-cruise*ramp*integral((1-t)/ramp);
 return cruise*(t-ramp*.5);
}
let motionTime=0,lastTime=null,lastAudioReport=0,lastAudioState='';
function updatePlatforms(phase){
 carriers.forEach(({carrier,angle,rotors})=>{
  const theta=angle+phase,c=Math.cos(theta),s=Math.sin(theta);
  // Perspective projection of a circular floor track, calibrated to the brass rail.
  const depth=1/(1-.2*c);
  const x=1024-880*s*depth,y=840*depth;
  carrier.position.set(x-W/2,H/2-y,400+650*c);
  carrier.scale.setScalar(depth);
  // Shared self-turn for platform and person: +/-12 degrees at the sides,
  // zero at front/back. Using the common phase also freezes self-turn during dwell.
  const extraTurn=THREE.MathUtils.degToRad(12)*s;
  const yaw=-theta+extraTurn;
  rotors.forEach(rotor=>{rotor.rotation.y=yaw;});
 });
}
function animate(now){
 if(readyDiscs&&readyPeople&&transitionReleased&&Experience.active){
  if(lastTime!==null&&!document.hidden)motionTime+=(now-lastTime)/1000;
  const cycle=travelSeconds+dwellSeconds,index=Math.floor(motionTime/cycle),elapsed=motionTime%cycle;
  const moving=elapsed<travelSeconds;
  const phase=(index+mechanicalProgress(Math.min(elapsed/travelSeconds,1)))*stepAngle;
  updatePlatforms(phase);
  document.body.dataset.motion=moving?'rotating':'dwell';
  document.body.dataset.stop=String(index+(moving?0:1));
  const audioState=index+':'+moving;
  if(audioState!==lastAudioState||now-lastAudioReport>40){parent.postMessage({type:'turntable:motion',cycle:index,moving,speed:moving?driveSpeed(elapsed/travelSeconds):0,elapsed},location.origin);lastAudioState=audioState;lastAudioReport=now;}
  render();
 }
 lastTime=now;requestAnimationFrame(animate);
}
document.addEventListener('visibilitychange',()=>{lastTime=null;});
requestAnimationFrame(animate);
function render(){renderer.render(scene,camera)}
new ResizeObserver(()=>{renderer.setSize(stage.clientWidth,stage.clientHeight);render()}).observe(stage);
const loader=new GLTFLoader();
loader.load('assets/discs.glb',gltf=>{
 const meshes=[];gltf.scene.traverse(o=>{if(o.isMesh)meshes.push(o)});
 if(meshes.length!==8)throw Error('Expected exactly eight discs');
 meshes.forEach((original,i)=>{
  const p=placements[i],geo=original.geometry.clone();geo.computeBoundingBox();const center=geo.boundingBox.getCenter(new THREE.Vector3());geo.translate(-center.x,-center.y,-center.z);
  const mat=original.material.clone();mat.color.setRGB(.92,.88,.79);mat.metalness=.58;mat.roughness=.38;mat.envMapIntensity=1.5;mat.normalScale?.set(.25,.25);
  const mesh=new THREE.Mesh(geo,mat);mesh.rotation.x=.22;mesh.scale.y=.32;
  const group=new THREE.Group();group.add(mesh);group.updateMatrixWorld(true);
  const size=new THREE.Box3().setFromObject(group).getSize(new THREE.Vector3());group.scale.set(discDiameter/size.x,72/size.y,discDiameter/size.x);
  carriers[i].carrier.add(group);carriers[i].rotors.push(mesh);
  const shadow=new THREE.Mesh(new THREE.PlaneGeometry(discDiameter*1.18,65),new THREE.MeshBasicMaterial({map:shadowTexture,transparent:true,depthWrite:false,toneMapped:false}));shadow.position.set(0,-20,-45);carriers[i].carrier.add(shadow);
 });
 readyDiscs=true;updatePlatforms(0);document.body.dataset.discs='8';document.querySelector('#status').textContent='';render();
},undefined,e=>{console.error(e);document.querySelector('#status').textContent='圆盘载入失败，请刷新重试';});

// Front platform, clockwise around the floor: one supplied outfit per platform.
const outfits=[{file:5,disc:7},{file:4,disc:5},{file:3,disc:3},
 {file:2,disc:1},{file:1,disc:0},{file:6,disc:2},
 {file:9,disc:4},{file:8,disc:6}];
async function loadCharacters(){
 let loaded=0;
 for(const {file,disc} of outfits){
  const gltf=await loader.loadAsync(`assets/characters/outfit-${file}.glb`);
  const model=gltf.scene,p=placements[disc];
  model.name=`outfit-${file}`;model.userData.outfit=file;
  model.traverse(object=>{
   if(!object.isMesh)return;
   const materials=Array.isArray(object.material)?object.material:[object.material];
   materials.forEach(material=>{material.envMapIntensity=.65;});
  });
  model.updateMatrixWorld(true);
  const bounds=new THREE.Box3().setFromObject(model),size=bounds.getSize(new THREE.Vector3());
  const feet=new THREE.Box3(),point=new THREE.Vector3();
  model.traverse(object=>{
   if(!object.isMesh)return;
   const vertices=object.geometry.attributes.position;
   for(let i=0;i<vertices.count;i++){
    point.fromBufferAttribute(vertices,i).applyMatrix4(object.matrixWorld);
    if(point.y<=bounds.min.y+size.y*.055)feet.expandByPoint(point);
   }
  });
  const center=(feet.isEmpty()?bounds:feet).getCenter(new THREE.Vector3());
  const scale=discDiameter*1.7/size.y;
  model.scale.multiplyScalar(scale);
  model.position.set(-center.x*scale,5-bounds.min.y*scale,-center.z*scale);
  const rotor=new THREE.Group();rotor.add(model);carriers[disc].carrier.add(rotor);carriers[disc].rotors.push(rotor);
  const contact=new THREE.Mesh(new THREE.PlaneGeometry(discDiameter*.55,32),new THREE.MeshBasicMaterial({map:shadowTexture,transparent:true,depthWrite:false,toneMapped:false,opacity:.7}));
  contact.position.set(0,2,45);carriers[disc].carrier.add(contact);
  document.body.dataset.characters=String(++loaded);render();
 }
 readyPeople=true;updatePlatforms(0);lastTime=null;render();
}
let selected=false,press=null;
const selectionRay=new THREE.Raycaster();
renderer.domElement.addEventListener('pointerdown',event=>{press={x:event.clientX,y:event.clientY};});
renderer.domElement.addEventListener('pointerup',event=>{
 if(!press||Math.hypot(event.clientX-press.x,event.clientY-press.y)>7||!transitionReleased||!Experience.active||selected)return;
 press=null;const rect=renderer.domElement.getBoundingClientRect();
 selectionRay.setFromCamera(new THREE.Vector2((event.clientX-rect.left)/rect.width*2-1,1-(event.clientY-rect.top)/rect.height*2),camera);
 const hit=selectionRay.intersectObjects(carriers.map(item=>item.carrier),true).find(hit=>{
  let object=hit.object;while(object&&!object.userData.outfit)object=object.parent;return !!object;
 });
 if(!hit)return;let object=hit.object;while(!object.userData.outfit)object=object.parent;
 const record={outfit:object.userData.outfit,selectedAt:new Date().toISOString(),stop:document.body.dataset.stop};
 try{localStorage.setItem('wardrobe.selectedCharacter',JSON.stringify(record));}catch{return;}
 selected=true;document.body.dataset.selectedCharacter=String(record.outfit);
 parent.postMessage({type:'character:selected',selection:record},location.origin);
});
loadCharacters().catch(error=>{console.error(error);document.querySelector('#status').textContent='人物载入失败，请刷新重试';});
