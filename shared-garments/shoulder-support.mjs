import * as THREE from '../explore/vendor/three.module.js';
// Intersect the actual alpha-cut front with a vertical line through each
// shoulder. The top intersection is its load-bearing seam, including asymmetry.
export function shoulderSupports(base,clothRoot,tailoring){
 const span=tailoring.spanAt(.065),scale=clothRoot.scale.x,center=(span.left+span.right)*scale/2,width=THREE.MathUtils.clamp((span.right-span.left)*scale*.98,.38,.92),p=base.geometry.attributes.position,indices=base.geometry.index.array;
 const supports=[-1,1].map(side=>{const x=center+side*width*.36,localX=x/scale;let y=-Infinity;
  for(let i=0;i<indices.length;i+=3)for(let e=0;e<3;e++){const a=indices[i+e],b=indices[i+(e+1)%3],ax=p.getX(a),bx=p.getX(b);if(localX<Math.min(ax,bx)||localX>Math.max(ax,bx)||Math.abs(bx-ax)<1e-9)continue;const t=(localX-ax)/(bx-ax),candidate=THREE.MathUtils.lerp(p.getY(a),p.getY(b),t)+base.position.y;if(candidate>=tailoring.top-tailoring.height*.18)y=Math.max(y,candidate);}
  if(!Number.isFinite(y))y=tailoring.top-tailoring.height*.045;return{x:x-center,y:y*scale+clothRoot.position.y};
 });return{width,center,supports};
}
