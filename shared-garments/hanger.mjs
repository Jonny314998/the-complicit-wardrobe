import * as THREE from '../explore/vendor/three.module.js';
// Continuous joinery replaces the torn garment-contaminated scan geometry.
// The wood still samples the original hanger's unaltered texture atlas.
export function hangerShoulderHeight(x,width){const native=Math.min(.279,Math.abs(x)*.58/width),t=native<=.055?0:(-.2+Math.sqrt(.04+.096*(native-.055)))/.048;return native<=.055?-.107-.010*(native/.055)**2:-.117-.076*t-.017*t*t;}
export function createCleanHanger(source,{width=.58,supports=null,center=0}={}){
 const root=new THREE.Group();root.name='Continuous wooden hanger';root.userData.cleanHanger=true;
 let original;source?.traverse(o=>{if(o.isMesh&&!original)original=Array.isArray(o.material)?o.material[0]:o.material;});
 const wood=new THREE.MeshStandardMaterial({color:original?.map?'#ffffff':'#80502a',map:original?.map||null,roughness:.48,metalness:0});
 const shape=new THREE.Shape(),s=width/.58;
 shape.moveTo(-.29,-.252);shape.quadraticCurveTo(-.308,-.235,-.279,-.21);shape.quadraticCurveTo(-.155,-.155,-.055,-.117);shape.quadraticCurveTo(0,-.097,.055,-.117);shape.quadraticCurveTo(.155,-.155,.279,-.21);shape.quadraticCurveTo(.308,-.235,.29,-.252);shape.lineTo(-.29,-.252);
 const hole=new THREE.Path();hole.moveTo(-.225,-.225);hole.lineTo(.225,-.225);hole.quadraticCurveTo(.112,-.177,.043,-.15);hole.quadraticCurveTo(0,-.133,-.043,-.15);hole.quadraticCurveTo(-.112,-.177,-.225,-.225);shape.holes.push(hole);
 const geometry=new THREE.ExtrudeGeometry(shape,{depth:.026,bevelEnabled:true,bevelSegments:3,steps:1,bevelSize:.003,bevelThickness:.003,curveSegments:20});geometry.translate(0,0,-.013);geometry.scale(s,1,1);
 const uv=geometry.attributes.uv,pos=geometry.attributes.position;
 for(let i=0;i<uv.count;i++)uv.setXY(i,.1162109375+THREE.MathUtils.clamp(pos.getX(i)/width+.5,0,1)*.0390625,.50048828125+THREE.MathUtils.clamp((-pos.getY(i)-.1)/.16,0,1)*.01806640625);
 const offsets=supports?.map(p=>p.y-.003-hangerShoulderHeight(p.x,width))||[0,0],left=supports?.[0]?.x??-width*.36,right=supports?.[1]?.x??width*.36;
 const offsetAt=x=>THREE.MathUtils.lerp(offsets[0],offsets[1],THREE.MathUtils.clamp((x-left)/(right-left),0,1));
 for(let i=0;i<pos.count;i++)pos.setY(i,pos.getY(i)+offsetAt(pos.getX(i)));geometry.computeVertexNormals();
 const body=new THREE.Mesh(geometry,wood);body.name='Sealed wooden shoulder and lower rail';body.position.x=center;body.castShadow=true;body.receiveShadow=true;root.add(body);
 const points=[new THREE.Vector3(center,-.111+offsetAt(0),0),new THREE.Vector3(center*.4,-.083,0),new THREE.Vector3(-.017,-.065,0)];
 for(let i=0;i<=36;i++){const angle=THREE.MathUtils.degToRad(225-i*235/36);points.push(new THREE.Vector3(.026*Math.cos(angle),-.041+.026*Math.sin(angle),0));}
 const hook=new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points,false,'centripetal'),96,.0032,10,false),new THREE.MeshStandardMaterial({color:'#9c7946',metalness:.78,roughness:.28}));hook.name='Continuous brass hook';hook.castShadow=true;root.add(hook);
 root.userData.railCenter=[0,-.03,0];root.userData.woodTexture='Original hanger atlas, wood-only island';root.userData.shoulderSupports=supports;root.userData.shoulderOffsets=offsets;return root;
}
