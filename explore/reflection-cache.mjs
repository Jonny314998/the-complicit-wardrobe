import * as THREE from 'three';
// This is the original static tabletop capture, stored losslessly as half-float
// pixels. The rear mirror remains live and view-dependent.
export function prepareTabletopReflection(){
 return Promise.all([fetch(new URL('./assets/tabletop-reflection.json',import.meta.url)).then(r=>{if(!r.ok)throw Error('Reflection metadata');return r.json();}),fetch(new URL('./assets/tabletop-reflection.bin',import.meta.url)).then(r=>{if(!r.ok)throw Error('Reflection pixels');return r.arrayBuffer();})]).then(([meta,buffer])=>{
  if(meta.modelSha256!=='cee57be800fa07a5e5b7f1bc8387127affc4b654a4853528775326413822d77b'||buffer.byteLength!==meta.width*meta.height*8)throw Error('Reflection cache mismatch');
  const texture=new THREE.DataTexture(new Uint16Array(buffer),meta.width,meta.height,THREE.RGBAFormat,THREE.HalfFloatType);
  texture.mapping=THREE.CubeUVReflectionMapping;texture.minFilter=THREE.LinearFilter;texture.magFilter=THREE.LinearFilter;texture.generateMipmaps=false;texture.needsUpdate=true;
  window.ExperienceLifecycle?.onDispose(()=>texture.dispose());return texture;
 }).catch(()=>null);
}
