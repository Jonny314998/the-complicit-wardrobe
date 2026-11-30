const clamp=(x,a=0,b=1)=>Math.max(a,Math.min(b,x));
const smooth=(x,a,b)=>{const t=clamp((x-a)/(b-a));return t*t*(3-2*t);};
export function profileAt(info,t){const value=clamp(t)*100,index=Math.floor(value),f=value-index,a=info.profile[index],b=info.profile[Math.min(100,index+1)];return{left:a.left+(b.left-a.left)*f,right:a.right+(b.right-a.right)*f};}
export function createTailoringPlan(record,images){
 const height=1.4,width=height*images[record.base.asset].aspect,top=-.205,waistT=record.base.family==='X'?.41:.43;
 const fabric=record.materials||{},thickness=fabric.thickness||.004,drape=fabric.drape??.6;
 function centerOffset(t){return (record.silhouette.asymmetry||0)*.055*Math.sin(Math.PI*clamp(t));}
 function widthFactor(t){const shoulder=smooth(1-t,.72,.96),waist=Math.exp(-(((t-.46)/.16)**2)),hem=1-smooth(1-t,.05,.42);return 1+.32*(record.silhouette.shoulder-.5)*shoulder+.4*(record.silhouette.waist-.5)*waist+.4*(record.silhouette.hem-.5)*hem;}
 function spanAt(t){const p=profileAt(images[record.base.asset],t),factor=width*widthFactor(t),offset=centerOffset(t);return{left:p.left*factor+offset,right:p.right*factor+offset};}
 const shoulder=spanAt(.045),waist=spanAt(waistT),waistY=top-height*waistT;
 const selected=[...new Set(record.layering.pieces)].filter(id=>[1,2,3,4,5].includes(id));
 const requested=(record.layering.order||[]).map(x=>Number(String(x).replace('piece-',''))).filter(id=>selected.includes(id));
 const ordered=[...new Set([...requested,...selected])];
 const plans=ordered.map((id,index)=>{
  let w,h,x=0,upperY,anchor,fitTop=1;
  if(id===1){w=width*1.02;h=w/images['piece-1'].aspect*.82;const source=profileAt(images['piece-1'],.04);fitTop=(waist.right-waist.left)*1.016/(w*(source.right-source.left));x=(waist.left+waist.right)/2;upperY=waistY+.04*h;anchor='waist';}
  if(id===5){w=(shoulder.right-shoulder.left)*1.12;h=w/images['piece-5'].aspect;const source=profileAt(images['piece-5'],.04);x=shoulder.left-source.left*w;upperY=top-height*.045+.04*h;anchor='left-shoulder';}
  if(id===4){w=(shoulder.right-shoulder.left)*.72;h=w/images['piece-4'].aspect;upperY=top-height*Math.max(.025,Math.min(.08,images[record.base.asset].necklineT??.04))+.012;anchor='neckline';}
  if(id===3){w=(shoulder.right-shoulder.left)*1.20;h=w/images['piece-3'].aspect*(.92+.16*drape);upperY=top+.005;anchor='shoulders';}
  if(id===2){w=width*.97;h=height*(.985-waistT);upperY=waistY+.008;anchor='waist';}
  return{id,rank:index,role:{1:'waist-wrap',2:'waist-supported-skirt-panels',3:'shoulder-cover',4:'collar',5:'shoulder-drape'}[id],width:w,height:h,x,top:upperY,y:upperY-h/2,depth:.006+index*(.008+thickness),gap:.005+thickness*.55,anchor,fitTop,drape,tuckBelow:id===5&&ordered.indexOf(1)>index?waistY-.008:null,clipToBody:id===5};
 });
 const bodyCache=new Map(),sectionCache=new Map();
 function bodySection(y){const key=Math.round(y*1e7);if(bodyCache.has(key))return bodyCache.get(key);const t=clamp((top-y)/height),span=spanAt(t),section={center:(span.left+span.right)/2,half:Math.max(.02,(span.right-span.left)/2),depth:.105*(.90+.10*Math.sin(Math.PI*t))};bodyCache.set(key,section);return section;}
 function bodyDepth(x,y){const s=bodySection(y),r=(x-s.center)/s.half;return s.depth*Math.sqrt(Math.max(0,1-r*r));}
 function expand(section,plan,row){
  const flare=plan.id===1?smooth(row,.12,.86):0,source=profileAt(images['piece-'+plan.id],row),nativeHalf=(source.right-source.left)*plan.width/2;
  const coverWidth=plan.id===3?Math.max(0,nativeHalf-section.half):0;
  return{center:section.center,half:section.half+plan.gap*.55+.018*flare+coverWidth,depth:section.depth+plan.gap+(.035+.018*(1-drape))*flare};
 }
 function sectionForPlan(plan,row){
  let cache=sectionCache.get(plan);if(!cache)sectionCache.set(plan,cache=new Map());const key=Math.round(row*1e7);if(cache.has(key))return cache.get(key);
  const y=plan.top-row*plan.height;let section=bodySection(y);
  for(const inner of plans){if(inner===plan)break;const r=(inner.top-y)/inner.height;if(r<-.04||r>1.04)continue;const candidate=expand(section,inner,clamp(r)),weight=smooth(r,-.04,0)*smooth(1-r,-.04,0);section={center:section.center,half:section.half+(candidate.half-section.half)*weight,depth:section.depth+(candidate.depth-section.depth)*weight};}
  const result={y,...expand(section,plan,row)};cache.set(key,result);return result;
 }
 return{height,width,top,waistY,waistT,plans,widthFactor,centerOffset,spanAt,bodyDepth,bodySection,sectionForPlan};
}
