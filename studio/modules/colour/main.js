import * as THREE from 'three';
const stage=document.querySelector('#stage'),renderer=new THREE.WebGLRenderer({alpha:true,antialias:true});window.ExperienceLifecycle?.ownRenderer(renderer);renderer.setSize(1672,941);renderer.setPixelRatio(Math.min(devicePixelRatio,1.25));renderer.outputColorSpace=THREE.SRGBColorSpace;stage.insertBefore(renderer.domElement,document.querySelector('#leftHand'));
const scene=new THREE.Scene(),scale=1360,cx=0,cy=0,W=1672,H=941,px=837,py=432;
const camera=new THREE.OrthographicCamera(-px/scale,(W-px)/scale,py/scale,-(H-py)/scale,.01,10);camera.position.z=2;
const rings=['outer','middle','inner'].map(name=>{const g=new THREE.Group();g.name=name;scene.add(g);return g;});const moon=new THREE.Group();scene.add(moon);let ready=false,active=null,lastAngle=0,dragging=false,handX=0,last=performance.now();const ray=new THREE.Raycaster(),texturePixels=new Map();
// Separate, concentric render surfaces match the supplied photograph. No warped
// backdrop, overlapping imported rims, or rotating pointer geometry is used.
const referenceTexture=new THREE.TextureLoader().load('assets/reference.png',()=>{ready=true;document.body.dataset.ready='true';document.body.dataset.moonPlaying='true';commit();renderer.render(scene,camera);Experience.ready();},undefined,()=>parent.postMessage({type:'experience:error',reason:'colour'},location.origin));referenceTexture.colorSpace=THREE.SRGBColorSpace;
function surface(inner,outer,group,repairPointer=false){const geo=inner?new THREE.RingGeometry(inner/scale,outer/scale,384,4):new THREE.CircleGeometry(outer/scale,384);const pos=geo.attributes.position,uv=geo.attributes.uv;for(let k=0;k<pos.count;k++){let x=pos.getX(k)*scale,y=pos.getY(k)*scale;const r=Math.hypot(x,y);if(inner&&r>0){const safe=inner+4+(r-inner)/(outer-inner)*(outer-inner-8);x*=safe/r;y*=safe/r;}uv.setXY(k,(px+x)/W,1-(py-y)/H);}
let mat=new THREE.MeshBasicMaterial({map:referenceTexture,toneMapped:false,side:THREE.DoubleSide});if(repairPointer){mat=new THREE.ShaderMaterial({uniforms:{photo:{value:referenceTexture}},vertexShader:'varying vec2 texUV;void main(){texUV=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',fragmentShader:`uniform sampler2D photo;varying vec2 texUV;void main(){vec2 p=vec2(texUV.x*1672.,(1.-texUV.y)*941.);vec4 col=texture2D(photo,texUV);vec2 d=p-vec2(837.,432.);float radius=length(d);float theta=atan(d.x,-d.y);
// Reconstruct the narrow pointer-covered enamel wedge in polar coordinates.
// Adjacent photographic samples preserve crackle instead of stretching columns.
if(abs(theta)<.13&&p.y<222.){
 float a=theta-.18,b=theta+.18;
 vec2 pa=vec2(837.,432.)+radius*vec2(sin(a),-cos(a));
 vec2 pb=vec2(837.,432.)+radius*vec2(sin(b),-cos(b));
 vec4 ca=texture2D(photo,vec2(pa.x/1672.,1.-pa.y/941.));
 vec4 cb=texture2D(photo,vec2(pb.x/1672.,1.-pb.y/941.));
 vec4 repairedColor=mix(ca,cb,smoothstep(-.13,.13,theta));
 float weight=1.-smoothstep(.075,.13,abs(theta));
 col=mix(col,repairedColor,weight);
}gl_FragColor=col;
#include <colorspace_fragment>
}`,side:THREE.DoubleSide,toneMapped:false});mat.map=referenceTexture;}group.add(new THREE.Mesh(geo,mat));}
surface(207,260,rings[0],true);surface(153,202,rings[1]);surface(100,148,rings[2]);surface(0,94,moon);
// A stationary, truly concentric bezel covers the irregular photographed join.
// It shares the rotating enamel's exact centre; neither pointer nor rings move.
const bezelGeometry=new THREE.RingGeometry(258/scale,267/scale,768,8);
const bezelMaterial=new THREE.ShaderMaterial({transparent:true,depthWrite:false,uniforms:{dark:{value:new THREE.Color('#362215')},bronze:{value:new THREE.Color('#825126')},gold:{value:new THREE.Color('#c59957')}},vertexShader:'varying vec2 rimXY;void main(){rimXY=position.xy*1360.;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',fragmentShader:`varying vec2 rimXY;uniform vec3 dark;uniform vec3 bronze;uniform vec3 gold;
void main(){float r=length(rimXY);float a=atan(rimXY.y,rimXY.x);float t=(r-258.)/9.;
float light=.73+.22*sin(a)+.08*cos(a);
float innerLip=exp(-pow((r-259.35)/.5,2.));
float outerLip=exp(-pow((r-264.6)/.48,2.));
float ridge=exp(-pow((r-261.5)/1.8,2.));
float beads=pow(.5+.5*cos(a*510.),6.)*exp(-pow((r-262.25)/.7,2.));
float wear=.025*sin(a*173.+r*5.)+.018*sin(a*317.-r*7.);
vec3 c=mix(dark,bronze,(.22+.5*ridge)*light);
c=mix(c,gold,(innerLip*.72+outerLip*.45+beads*.28)*light);c*=1.+wear;
float alpha=smoothstep(258.,258.35,r)*(1.-smoothstep(266.1,267.,r));
gl_FragColor=vec4(c,alpha);
#include <colorspace_fragment>
}`,side:THREE.DoubleSide,toneMapped:false});const bezel=new THREE.Mesh(bezelGeometry,bezelMaterial);bezel.position.z=.003;bezel.renderOrder=2;scene.add(bezel);
function point(e){const r=stage.getBoundingClientRect();return{x:(e.clientX-r.left)/r.width*W,y:(e.clientY-r.top)/r.height*H};}
function ringAt(p){const r=Math.hypot(p.x-px,p.y-py);return r>=100&&r<148?2:r>=153&&r<202?1:r>=207&&r<260?0:-1;}
function angle(p){return Math.atan2(py-p.y,p.x-px);}
function pixels(texture){if(texturePixels.has(texture))return texturePixels.get(texture);const image=texture.image,c=document.createElement('canvas');c.width=image.width;c.height=image.height;const ctx=c.getContext('2d',{willReadFrequently:true});ctx.drawImage(image,0,0);const v={data:ctx.getImageData(0,0,c.width,c.height).data,w:c.width,h:c.height};texturePixels.set(texture,v);return v;}
function selectedColor(i){scene.updateMatrixWorld(true);const radii=[240,179,128];ray.set(new THREE.Vector3(cx,cy+radii[i]/scale,1),new THREE.Vector3(0,0,-1));const hits=ray.intersectObject(rings[i],true);for(const h of hits){const tex=h.object.material.map;if(!tex||!h.uv)continue;const uv=h.uv.clone();tex.transformUv(uv);const p=pixels(tex),x=Math.max(0,Math.min(p.w-1,Math.floor(uv.x*p.w))),y=Math.max(0,Math.min(p.h-1,Math.floor(uv.y*p.h))),offset=(y*p.w+x)*4;let rgb=Array.from(p.data.slice(offset,offset+3));if(i===0){const r=Math.hypot(x-837,y-432),a=Math.atan2(x-837,432-y);if(Math.abs(a)<.13&&y<222){const smooth=(lo,hi,v)=>{const t=Math.max(0,Math.min(1,(v-lo)/(hi-lo)));return t*t*(3-2*t);};const sample=t=>{const sx=Math.round(837+r*Math.sin(t)),sy=Math.round(432-r*Math.cos(t));return Array.from(p.data.slice((sy*p.w+sx)*4,(sy*p.w+sx)*4+3));};const left=sample(a-.18),right=sample(a+.18),t=smooth(-.13,.13,a),w=1-smooth(.075,.13,Math.abs(a));rgb=rgb.map((v,c)=>Math.round(v*(1-w)+(left[c]*(1-t)+right[c]*t)*w));}}return '#'+rgb.map(v=>v.toString(16).padStart(2,'0')).join('');}return null;}
function commit(){const result={outer:selectedColor(0),middle:selectedColor(1),inner:selectedColor(2),angles:rings.map(g=>((THREE.MathUtils.radToDeg(g.rotation.z)%360)+360)%360)};document.body.dataset.colorSelection=JSON.stringify(result);try{localStorage.setItem('moon-wheel-final-selection',JSON.stringify(result));}catch{}window.dispatchEvent(new CustomEvent('colorwheel:change',{detail:result}));}
function stop(e){if(active===null)return;active=null;dragging=false;stage.style.cursor='grab';document.body.dataset.activeRing='';commit();if(e&&stage.hasPointerCapture(e.pointerId))stage.releasePointerCapture(e.pointerId);}
stage.addEventListener('pointerdown',e=>{if(!ready||active!==null)return;const p=point(e),index=ringAt(p);if(index<0)return;e.preventDefault();active=index;lastAngle=angle(p);dragging=false;stage.setPointerCapture(e.pointerId);stage.style.cursor='grabbing';document.body.dataset.activeRing=rings[index].name;});
stage.addEventListener('pointermove',e=>{const p=point(e);if(active===null){stage.style.cursor=ringAt(p)<0?'default':'grab';return;}const a=angle(p);let d=Math.atan2(Math.sin(a-lastAngle),Math.cos(a-lastAngle));if(Math.abs(d)>.003){dragging=true;rings[active].rotation.z+=d;lastAngle=a;}});
stage.addEventListener('pointerup',stop);stage.addEventListener('pointercancel',stop);stage.addEventListener('lostpointercapture',()=>stop());window.addEventListener('blur',()=>stop());document.addEventListener('visibilitychange',()=>{if(document.hidden)stop();});
function tick(now){requestAnimationFrame(tick);const dt=Math.min((now-last)/1000,.05);last=now;if(document.hidden||!Experience.active||Experience.visualsPaused)return;if(ready){moon.rotation.z-=dt*Math.PI/3;if(active!==null&&!dragging)rings[active].rotation.z-=dt*Math.PI/5;handX=THREE.MathUtils.damp(handX,active===null?0:20,active===null?14:18,dt);if(handX<.005)handX=0;document.querySelector('#rightHand').style.transform=`perspective(900px) translateZ(${handX}px)`;document.body.dataset.handX=handX.toFixed(2);document.body.dataset.maxHandX=Math.max(Number(document.body.dataset.maxHandX||0),handX).toFixed(2);document.body.dataset.moonAngle=moon.rotation.z.toFixed(3);document.body.dataset.ringAngles=JSON.stringify(rings.map(g=>g.rotation.z));}renderer.render(scene,camera);}requestAnimationFrame(tick);
function fit(){const s=Math.max(innerWidth/W,innerHeight/H);stage.style.transform=`translate(${(innerWidth-W*s)/2}px,${(innerHeight-H*s)/2}px) scale(${s})`;}fit();addEventListener('resize',fit);












addEventListener('atelier:context',event=>{const selection=event.detail.selections?.colour;if(!Array.isArray(selection?.angles)||selection.angles.length!==3)return;selection.angles.forEach((angle,i)=>{if(Number.isFinite(angle))rings[i].rotation.z=THREE.MathUtils.degToRad(angle)});if(ready)commit();document.body.dataset.restoredChoice='colour'});
