import * as THREE from '../explore/vendor/three.module.js';
const templates=new WeakMap();
const contours=new WeakMap();
export async function prepareClothTemplates(outlines){for(const outline of Object.values(outlines)){await new Promise(resolve=>setTimeout(resolve,0));createClothGeometry(1,1,outline).dispose();}}
export function clothProfileAt(outline,row){
 const contour=contours.get(outline);if(!contour)return null;
 const v=THREE.MathUtils.clamp(row,0,1),bucket=contour[Math.min(outline.ny-1,Math.floor(v*outline.ny))];let left=Infinity,right=-Infinity;
 for(const [u0,v0,u1,v1] of bucket){if(v<Math.min(v0,v1)-1e-7||v>Math.max(v0,v1)+1e-7)continue;const u=Math.abs(v1-v0)<1e-8?(u0+u1)/2:u0+(u1-u0)*(v-v0)/(v1-v0);left=Math.min(left,u);right=Math.max(right,u);}
 return Number.isFinite(left)&&right-left>.00001?{left:left-.5,right:right-.5}:null;
}
// Clip the cloth mesh itself to the source alpha, so the reverse and cut edges
// share the exact same vertices rather than approximating a textured rectangle.
export function createClothGeometry(width,height,outline){
 if(!outline?.alphaGrid)return new THREE.PlaneGeometry(width,height,36,64);
 let template=templates.get(outline);
 if(!template){
  const {nx,ny}=outline,alpha=Uint8Array.from(atob(outline.alphaGrid),c=>c.charCodeAt(0)),vertices=[],uv=[],indices=[],lookup=new Map();
  const vertex=(x,y)=>[x/nx,y/ny,alpha[y*(nx+1)+x]];
  function index(p){const key=p[0].toFixed(7)+','+p[1].toFixed(7);if(lookup.has(key))return lookup.get(key);const id=vertices.length/3;lookup.set(key,id);vertices.push(p[0]-.5,.5-p[1],0);uv.push(p[0],1-p[1]);return id;}
  function triangle(input){
   const polygon=[];let previous=input.at(-1);
   for(const current of input){const a=previous[2]>=128,b=current[2]>=128;if(a!==b){const t=(128-previous[2])/(current[2]-previous[2]);polygon.push([previous[0]+t*(current[0]-previous[0]),previous[1]+t*(current[1]-previous[1]),128]);}if(b)polygon.push(current);previous=current;}
   const ids=polygon.map(index);for(let i=1;i+1<ids.length;i++)if(new Set([ids[0],ids[i],ids[i+1]]).size===3)indices.push(ids[0],ids[i],ids[i+1]);
  }
  for(let y=0;y<ny;y++)for(let x=0;x<nx;x++){const a=vertex(x,y),b=vertex(x,y+1),c=vertex(x+1,y+1),d=vertex(x+1,y);triangle([a,b,d]);triangle([b,c,d]);}
  const edges=new Map();for(let i=0;i<indices.length;i+=3)for(const [a,b] of [[indices[i],indices[i+1]],[indices[i+1],indices[i+2]],[indices[i+2],indices[i]]]){const key=Math.min(a,b)+','+Math.max(a,b),entry=edges.get(key);if(entry)entry.count++;else edges.set(key,{a,b,count:1});}
  template=new THREE.BufferGeometry();template.setAttribute('position',new THREE.Float32BufferAttribute(vertices,3));template.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));template.setIndex(indices);template.userData.boundaryEdges=[...edges.values()].filter(e=>e.count===1).map(({a,b})=>[a,b]);templates.set(outline,template);
  const contour=Array.from({length:ny},()=>[]);for(const [a,b] of template.userData.boundaryEdges){const u0=uv[a*2],v0=1-uv[a*2+1],u1=uv[b*2],v1=1-uv[b*2+1],first=Math.max(0,Math.floor(Math.min(v0,v1)*ny)-1),last=Math.min(ny-1,Math.floor(Math.max(v0,v1)*ny)+1);for(let y=first;y<=last;y++)contour[y].push([u0,v0,u1,v1]);}contours.set(outline,contour);
 }
 const geometry=template.clone();geometry.scale(width,height,1);return geometry;
}
