// Compute exactly the same deformation as the approved SVG, once, off the drawing thread.
export function compileGeometry(paths,artBox,anchor){
 const [,top,width,height]=artBox;let nearest=Infinity,anchorCurve=0,anchorPoint=0,pointsTotal=0;
 const curves=paths.map((points,index)=>{
  const xs=points.map(p=>p[0]),ys=points.map(p=>p[1]),lengths=[0];for(let i=1;i<points.length;i++)lengths.push(lengths.at(-1)+Math.hypot(points[i][0]-points[i-1][0],points[i][1]-points[i-1][1]));
  const length=lengths.at(-1),spanY=Math.max(...ys)-Math.min(...ys),spanX=Math.max(...xs)-Math.min(...xs),midY=(Math.max(...ys)+Math.min(...ys))/2;
  const group=length<20?(midY<top+height*.53?4:3):(spanY>height*.22&&spanX>width*.045&&length>Math.hypot(spanX,spanY)*1.12)?2:midY<top+height*.53?0:1;
  const smooth=points.map((point,i)=>{if(i===0||i===points.length-1)return point;const neighbours=points.slice(Math.max(0,i-3),Math.min(points.length,i+4));return[neighbours.reduce((s,p)=>s+p[0],0)/neighbours.length,neighbours.reduce((s,p)=>s+p[1],0)/neighbours.length]});
  const phase=index*2.399963,amplitude=Math.min(group>=3?6:group===2?24:group===0?58:45,Math.max(4,length*.48)),moveX=Math.cos(phase*1.17)*15,moveY=Math.sin(phase*.91)*18;
  const coefficients=points.map(([x,y],i)=>{
   const before=smooth[Math.max(0,i-4)],after=smooth[Math.min(points.length-1,i+4)],dx=after[0]-before[0],dy=after[1]-before[1],norm=Math.max(.001,Math.hypot(dx,dy)),u=lengths[i]/Math.max(.001,length),offset=amplitude*Math.sin(Math.PI*u)*Math.sin(phase+u*3.5);
   const nx=-dy/norm*offset,ny=dx/norm*offset,ax=smooth[i][0]+moveX+.96*nx,ay=smooth[i][1]+moveY+.96*ny;
   return[ax,x-ax,.04*nx,ay,y-ay,.04*ny];
  });
  const data=new Float64Array((1+Math.max(0,points.length-1)*3)*6);data.set(coefficients[0]);let cursor=6;
  for(let i=0;i<points.length-1;i++){
   const a=coefficients[Math.max(0,i-1)],b=coefficients[i],c=coefficients[i+1],d=coefficients[Math.min(points.length-1,i+2)];
   for(let k=0;k<6;k++)data[cursor+k]=b[k]+(c[k]-a[k])/6;cursor+=6;
   for(let k=0;k<6;k++)data[cursor+k]=c[k]-(d[k]-b[k])/6;cursor+=6;data.set(c,cursor);cursor+=6;
  }
  for(const endpoint of [0,points.length-1]){const point=points[endpoint],distance=Math.hypot(point[0]-anchor[0],point[1]-anchor[1]);if(distance<nearest){nearest=distance;anchorCurve=index;anchorPoint=endpoint===0?0:data.length-6;}}
  pointsTotal+=points.length;return{group,phase,data};
 });
 return{curves,anchorCurve,anchorPoint,pointsTotal};
}
export function evaluatePoint(data,offset,p,sine){return[data[offset]+data[offset+1]*p+data[offset+2]*sine,data[offset+3]+data[offset+4]*p+data[offset+5]*sine];}
