export const clamp=(x,min=0,max=1)=>Math.max(min,Math.min(max,Number.isFinite(x)?x:0));
// Measures the rendered local rope vertices, excluding mannequin/view rotation.
export function createRopeMotionProbe(pointCount,referenceWidth){
 const stride=Math.max(1,Math.floor(pointCount/180));
 let previous=null,lastAt=0,lastLength=0,baseLength=0;
 return {sample(positions,now){
  if(previous&&now-lastAt<35)return null;
  const dt=(now-lastAt)/1000;let length=0,motion=0,center=0,count=0;
  const current=[];
  for(let i=0;i<pointCount;i+=stride){
   const p=i*3;current.push(positions[p],positions[p+1],positions[p+2]);center+=positions[p];count++;
   if(i){const q=(i-stride)*3;length+=Math.hypot(positions[p]-positions[q],positions[p+1]-positions[q+1],positions[p+2]-positions[q+2]);}
  }
  if(previous&&dt>0&&dt<.3){for(let i=0;i<current.length;i+=3)motion+=(current[i]-previous[i])**2+(current[i+1]-previous[i+1])**2+(current[i+2]-previous[i+2])**2;}
  const valid=!!previous&&dt>0&&dt<.3;
  if(!baseLength)baseLength=Math.max(length,.0001);
  const speed=valid?clamp(Math.sqrt(motion/Math.max(1,count))/Math.max(referenceWidth,.001)/dt*2.8):0;
  const stretch=valid?clamp((length-lastLength)/baseLength/dt*2,-1,1):0;
  const tension=clamp((length/baseLength-1)*1.8);
  previous=current;lastAt=now;lastLength=length;
  return {speed,stretch,tension,pan:clamp(center/Math.max(count,1)/Math.max(referenceWidth,.001),-.65,.65)};
 }};
}
