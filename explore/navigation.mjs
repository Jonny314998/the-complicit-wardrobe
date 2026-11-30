// Plan a walking route around furniture; all coordinates are in room metres.
export function findPath(start, destination, blocked, bounds, spacing=.08) {
 const {minX,maxX,minZ,maxZ}=bounds;
 const cols=Math.round((maxX-minX)/spacing)+1,rows=Math.round((maxZ-minZ)/spacing)+1;
 const dx=(maxX-minX)/(cols-1),dz=(maxZ-minZ)/(rows-1),count=cols*rows;
 const point=id=>({x:minX+(id%cols)*dx,z:minZ+Math.floor(id/cols)*dz});
 const free=new Uint8Array(count);
 for(let i=0;i<count;i++){const p=point(i);free[i]=!blocked(p.x,p.z);}
 const clear=(a,b)=>{
  const steps=Math.max(1,Math.ceil(Math.hypot(b.x-a.x,b.z-a.z)/.02));
  for(let i=0;i<=steps;i++){const t=i/steps;if(blocked(a.x+(b.x-a.x)*t,a.z+(b.z-a.z)*t))return false;}
  return true;
 };
 const nearest=(p,visible)=>{
  let best=-1,distance=Infinity;
  for(let i=0;i<count;i++)if(free[i]){const q=point(i),d=(q.x-p.x)**2+(q.z-p.z)**2;if(d<distance&&(!visible||clear(p,q))){best=i;distance=d;}}
  return best;
 };
 let goal={x:Math.max(minX,Math.min(maxX,destination.x)),z:Math.max(minZ,Math.min(maxZ,destination.z))};
 if(blocked(goal.x,goal.z)){const id=nearest(goal,false);if(id<0)return [];goal=point(id);}
 if(clear(start,goal))return [goal];
 const first=nearest(start,true),last=nearest(goal,true);if(first<0||last<0)return [];
 const cost=new Float64Array(count).fill(Infinity),parent=new Int32Array(count).fill(-1),closed=new Uint8Array(count),heap=[];
 const heuristic=id=>{const q=point(id);return Math.hypot(q.x-goal.x,q.z-goal.z);};
 function push(id,score){let i=heap.length;heap.push([id,score]);while(i){const p=(i-1)>>1;if(heap[p][1]<=score)break;heap[i]=heap[p];i=p;}heap[i]=[id,score];}
 function pop(){const top=heap[0],tail=heap.pop();if(heap.length){let i=0;while(i*2+1<heap.length){let c=i*2+1;if(c+1<heap.length&&heap[c+1][1]<heap[c][1])c++;if(heap[c][1]>=tail[1])break;heap[i]=heap[c];i=c;}heap[i]=tail;}return top[0];}
 cost[first]=0;push(first,heuristic(first));
 while(heap.length){const current=pop();if(closed[current])continue;if(current===last)break;closed[current]=1;
  const x=current%cols,z=Math.floor(current/cols);
  for(let oz=-1;oz<=1;oz++)for(let ox=-1;ox<=1;ox++){
   if((!ox&&!oz)||x+ox<0||x+ox>=cols||z+oz<0||z+oz>=rows)continue;
   const id=current+oz*cols+ox;if(!free[id]||closed[id])continue;
   if(ox&&oz&&(!free[current+ox]||!free[current+oz*cols]))continue;
   const nextCost=cost[current]+Math.hypot(ox*dx,oz*dz);
   if(nextCost<cost[id]){cost[id]=nextCost;parent[id]=current;push(id,nextCost+heuristic(id));}
  }
 }
 if(!Number.isFinite(cost[last]))return [];
 const raw=[goal];for(let id=last;id!==-1;id=parent[id])raw.unshift(point(id));raw.unshift(start);
 const route=[];let anchor=0;
 while(anchor<raw.length-1){let next=raw.length-1;while(next>anchor+1&&!clear(raw[anchor],raw[next]))next--;route.push(raw[next]);anchor=next;}
 return route.filter((p,i)=>i||Math.hypot(p.x-start.x,p.z-start.z)>.01);
}
