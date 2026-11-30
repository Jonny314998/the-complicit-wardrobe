import * as THREE from '../explore/vendor/three.module.js';
import {fabricProfile} from './fabric-profiles.mjs';
const books=new Map(),stats=new Map();let reflection;
export function prepareFabricBooks(){return Promise.all([1,2,3].map(page=>prepareFabric({kind:'selected-fabric',book:'/the-complicit-wardrobe/studio/modules/materials/assets/fabric-book-'+page+'.png'})))}
export async function prepareFabric(profile){
 if(profile?.kind!=='selected-fabric')return null;
 if(!books.has(profile.book))books.set(profile.book,new THREE.TextureLoader().loadAsync(profile.book).then(texture=>{texture.colorSpace=THREE.SRGBColorSpace;texture.anisotropy=8;return texture}));
 const texture=await books.get(profile.book);
 if(profile.fabricId&&!stats.has(profile.fabricId)){
  const c=document.createElement('canvas');c.width=c.height=64;const ctx=c.getContext('2d',{willReadFrequently:true}),image=texture.image,[x,y,w,h]=profile.swatchUV;
  ctx.drawImage(image,x*image.width,(1-y-h)*image.height,w*image.width,h*image.height,0,0,64,64);const data=ctx.getImageData(0,0,64,64).data;let mean=0;
  for(let i=0;i<data.length;i+=4)mean+=.2126*Math.pow(data[i]/255,2.2)+.7152*Math.pow(data[i+1]/255,2.2)+.0722*Math.pow(data[i+2]/255,2.2);
  stats.set(profile.fabricId,Math.max(.012,mean/4096));
 }return texture;
}
function reflectionField(){
 if(reflection)return reflection;const c=document.createElement('canvas');c.width=512;c.height=256;const ctx=c.getContext('2d');ctx.fillStyle='#33302b';ctx.fillRect(0,0,512,256);
 for(const [x,y,w,h,col]of [[32,55,58,120,'#e8e2d5'],[272,65,110,90,'#fff1d5'],[170,18,180,20,'#b5b3a8']]){const g=ctx.createRadialGradient(x+w/2,y+h/2,2,x+w/2,y+h/2,Math.max(w,h));g.addColorStop(0,col);g.addColorStop(.4,col+'aa');g.addColorStop(1,'#33302b00');ctx.fillStyle=g;ctx.fillRect(x-w,y-h,w*3,h*3)}
 reflection=new THREE.CanvasTexture(c);reflection.mapping=THREE.EquirectangularReflectionMapping;reflection.colorSpace=THREE.SRGBColorSpace;return reflection;
}
export function applyFabric(material,input,texture){
 if(!texture)return;const p={...input,...fabricProfile(input.fabricId)},id=Number(p.fabricId.slice(-2));
 Object.assign(material,{roughness:p.roughness,metalness:p.metalness,clearcoat:p.clearcoat,clearcoatRoughness:.24,sheen:p.sheen,sheenRoughness:p.type==='suede'||p.type==='wool'?.95:.72,anisotropy:p.anisotropy,anisotropyRotation:Math.PI/2,opacity:p.opacity,transparent:p.opacity<1,depthWrite:p.opacity>=1,envMap:reflectionField(),envMapIntensity:p.metalness>.1?.8:.48});material.sheenColor=new THREE.Color('#f1eee7');
 material.userData.fabric={...p,source:p.book,swatchUV:[...p.swatchUV],version:2};
 const compile=material.onBeforeCompile.bind(material),originalKey=material.customProgramCacheKey();
 material.onBeforeCompile=shader=>{
  compile(shader);shader.uniforms.wardrobeFabric={value:texture};shader.uniforms.wardrobeFabricRect={value:new THREE.Vector4(...p.swatchUV)};shader.uniforms.wardrobeMean={value:stats.get(p.fabricId)||.18};
  shader.vertexShader='attribute vec2 fabricUV;varying vec2 vWardrobeUV;\n'+shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nvWardrobeUV=fabricUV;');
  shader.fragmentShader='uniform sampler2D wardrobeFabric;uniform vec4 wardrobeFabricRect;uniform float wardrobeMean;varying vec2 vWardrobeUV;\n'+shader.fragmentShader;
  const patternScale=p.repeat,kind=id;
  shader.fragmentShader=shader.fragmentShader.replace('#include <color_fragment>',`
   vec2 wfTile=vWardrobeUV*vec2(${patternScale[0].toFixed(3)},${patternScale[1].toFixed(3)});
   // Mirrored wrapping avoids a sharp repeated border in the photographed swatch.
   vec2 wfWrapped=1.-abs(mod(wfTile,2.)-1.);
   vec2 wfUV=wardrobeFabricRect.xy+wfWrapped*wardrobeFabricRect.zw;
   float wfLuma=dot(texture2D(wardrobeFabric,wfUV).rgb,vec3(.2126,.7152,.0722));
   float wfRatio=clamp(wfLuma/wardrobeMean,.10,2.5);
   float wfPattern=mix(1.,clamp(sqrt(wfRatio),.18,1.45),${Math.min(1,p.patternContrast).toFixed(3)});
   vec2 wfQ=vWardrobeUV*${p.fiberScale.toFixed(2)};
   float wfAttenuation=1.-smoothstep(.25,1.2,max(fwidth(wfQ.x),fwidth(wfQ.y)));
   float wfWeave=sin(wfQ.x*6.28318)*sin(wfQ.y*6.28318)*wfAttenuation;
   float wfRibs=sin(wfQ.x*3.14159+sin(wfQ.y*6.28318)*.6)*wfAttenuation;
   float wfTwill=sin((wfQ.x+wfQ.y)*4.44288)*wfAttenuation;
   float wfHeight=wfWeave*.10;
   ${[2,11].includes(kind)?'wfHeight=wfRibs*.5+wfWeave*.12;':''}
   ${[5,7,13].includes(kind)?'wfHeight=wfTwill*.28+wfWeave*.08;':''}
   ${[3,4,10,15].includes(kind)?'wfHeight=sin(wfQ.x*2.+sin(wfQ.y*3.7))*wfAttenuation*.18+wfWeave*.1;':''}
   wfHeight+=${kind===15?'(1.-wfRatio)':'(wfRatio-1.)'}*${p.relief.toFixed(3)};
   float wfFold=clamp(dot(diffuseColor.rgb/max(diffuse,vec3(.0001)),vec3(.2126,.7152,.0722)),.48,1.15);
   diffuseColor.rgb=diffuse*wfFold*wfPattern*(1.+wfHeight*.09);
   ${p.openness>0?`vec2 wfGrid=vWardrobeUV*vec2(110.,140.);float wfAA=clamp(max(fwidth(wfGrid.x),fwidth(wfGrid.y)),.02,.8);float wfLine=1.-smoothstep(max(.02,.13-wfAA*.25),.20+wfAA*.25,min(abs(sin(wfGrid.x*3.14159)),abs(sin(wfGrid.y*3.14159))));wfLine=mix(wfLine,.48,smoothstep(.50,.95,wfAA));float wfEmbroidery=smoothstep(1.05,1.42,wfRatio);float wfCoverage=max(wfLine,wfEmbroidery);${kind===14?'wfCoverage=max(wfCoverage,.83);':''}diffuseColor.a*=mix(.38,1.,max(wfEmbroidery,wfLine*.28));`:''}
   #include <color_fragment>`);
  shader.fragmentShader=shader.fragmentShader.replace('#include <roughnessmap_fragment>',`#include <roughnessmap_fragment>
   roughnessFactor=clamp(roughnessFactor+wfHeight*${p.type==='satin'?'.025':'.16'},.12,.995);`);
  shader.fragmentShader=shader.fragmentShader.replace('#include <normal_fragment_maps>',`#include <normal_fragment_maps>
   vec3 wfS1=dFdx(vViewPosition),wfS2=dFdy(vViewPosition);vec3 wfR1=cross(wfS2,normal),wfR2=cross(normal,wfS1);float wfDet=dot(wfS1,wfR1);
   vec3 wfGradient=sign(wfDet)*(dFdx(wfHeight)*wfR1+dFdy(wfHeight)*wfR2);
   normal=normalize(abs(wfDet)*normal-${p.microDepth.toFixed(7)}*wfGradient);`);
  shader.fragmentShader=shader.fragmentShader.replace('vec3 outgoingLight = totalDiffuse + totalSpecular + totalEmissiveRadiance;',`vec3 outgoingLight = totalDiffuse + totalSpecular + totalEmissiveRadiance;
   float wfIllumination=dot(totalDiffuse,vec3(.2126,.7152,.0722))/max(.0001,dot(diffuseColor.rgb,vec3(.2126,.7152,.0722)));
   outgoingLight=mix(outgoingLight,diffuseColor.rgb*wfIllumination+totalSpecular+totalEmissiveRadiance,.45);`);
 };
 material.customProgramCacheKey=()=>originalKey+'-fabric-v2-'+p.fabricId;material.needsUpdate=true;
}
