import {fabricLabel} from './choice-labels.mjs';
import * as THREE from '../explore/vendor/three.module.js';
import {createGarment} from '../shared-garments/garment.mjs';
import {draftRecord} from './choice-context.mjs';
export function installWorkingPreview({kind,getLayers=()=>null}){
 const panel=document.createElement('aside');panel.className='working-preview';panel.setAttribute('aria-label','制作中样衣预览 / Working garment preview');
 const caption=document.createElement('p'),description=document.createElement('small'),canvas=document.createElement('canvas');panel.append(caption,canvas,description);document.body.append(panel);
 const style=document.createElement('style');style.textContent='.working-preview{position:fixed;right:22px;top:82px;width:clamp(140px,15vw,210px);z-index:9;pointer-events:none;border:1px solid #b69a6a3b;background:radial-gradient(ellipse,#55412b9e,#1c140c94);box-shadow:0 6px 24px #0002;color:#e4d3b5;padding:10px 8px 9px;backdrop-filter:blur(5px)}.working-preview p{font:12px Georgia,"Microsoft YaHei",serif;text-align:center;margin:0 0 5px;letter-spacing:.08em}.working-preview canvas{display:block;width:100%;height:225px}.working-preview small{display:block;text-align:center;font:11px/1.55 Georgia,"Microsoft YaHei",serif;white-space:pre-line}.working-preview[hidden]{display:none}@media(max-width:650px){.working-preview{top:70px;right:8px;width:125px;padding:7px}.working-preview canvas{height:155px}.working-preview small{font-size:10px}}';document.head.append(style);
 const renderer=new THREE.WebGLRenderer({canvas,alpha:true,antialias:true});window.ExperienceLifecycle?.ownRenderer(renderer);renderer.setPixelRatio(Math.min(devicePixelRatio,1.5));renderer.outputColorSpace=THREE.SRGBColorSpace;renderer.toneMapping=THREE.ACESFilmicToneMapping;
 const scene=new THREE.Scene();scene.add(new THREE.HemisphereLight('#fff4e4','#67503d',2.7));const light=new THREE.DirectionalLight('#ffefd3',3);light.position.set(-2,3,5);scene.add(light);
 const camera=new THREE.PerspectiveCamera(38,1,.01,20);camera.position.set(0,-.73,2.75);camera.lookAt(0,-.73,0);
 let context={},garment=null,ticket=0,timer=0,disposed=false,previousWidth=0,previousHeight=0;
 function label(){caption.textContent=Experience.t('制作中的同一件衣服','YOUR WORKING GARMENT');description.textContent=[context.colour?Experience.t('沿用已选颜色','Your chosen colour'):Experience.t('颜色尚未选择','Colour not chosen'),context.materials?fabricLabel(context.materials,Experience.language):Experience.t('材料尚未选择','Fabric not chosen')].join('\n')}
 async function build(){
  if(!Experience.active||disposed)return;const version=++ticket;
  try{const record=draftRecord(context,getLayers()),next=await createGarment(record);if(version!==ticket||disposed){next.dispose();return}if(garment){scene.remove(garment.group);garment.dispose()}garment=next;scene.add(next.group);label();document.body.dataset.workingPreview=JSON.stringify({kind,draft:true,colour:record.colour.hex,fabric:record.materials.fabricId||null,drape:record.materials.drape,layers:record.layering.layers,confirmed:context.present||[]});}
  catch(error){document.body.dataset.previewError=error.message;description.textContent=Experience.t('样衣预览暂未完成','Preview is still preparing')}
 }
 const schedule=()=>{clearTimeout(timer);timer=setTimeout(build,120)};
 const receive=event=>{context=event.detail;label();schedule()};addEventListener('atelier:context',receive);addEventListener('experience:language',label);
 if(kind==='layering')addEventListener('layering:action',schedule);
 const off=Experience.onActive(active=>{panel.hidden=!active;if(active)schedule()});
 function draw(now){if(disposed)return;requestAnimationFrame(draw);if(!Experience.active||Experience.visualsPaused||document.hidden||!garment)return;const rect=canvas.getBoundingClientRect(),width=Math.round(rect.width),height=Math.round(rect.height);if(width&&height&&(width!==previousWidth||height!==previousHeight)){renderer.setSize(width,height,false);camera.aspect=width/height;camera.updateProjectionMatrix();previousWidth=width;previousHeight=height;}
  const drape=context.materials?.drape??.54,amount=kind==='layering'&&document.body.dataset.spread?Number(document.body.dataset.spread):.4;
  garment.parts.forEach((part,i)=>{part.rotation.z=Math.sin(now*.0017+i*.75)*(.002+.018*drape*drape)*(.25+amount);part.position.y=part.userData.destination.y-Math.sin(now*.0017+i*.75)*.008*drape*amount;});
  garment.group.rotation.y=Math.sin(now*.00023)*.11;renderer.render(scene,camera);
 }requestAnimationFrame(draw);label();
 const dispose=()=>{if(disposed)return;disposed=true;ticket++;clearTimeout(timer);off();garment?.dispose();window.ExperienceLifecycle?.releaseRenderer(renderer);removeEventListener('atelier:context',receive);removeEventListener('layering:action',schedule);removeEventListener('experience:language',label)};
 addEventListener('pagehide',dispose,{once:true});window.ExperienceLifecycle?.onDispose(dispose);
 return{refresh:schedule};
}
