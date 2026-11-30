// Scene-space contact and projected shadows. Does not transform any character or furniture.
const W=2048,H=1152,stage=document.querySelector('#stage');
const canvas=document.createElement('canvas');canvas.id='ground-shadow-pass';canvas.setAttribute('aria-hidden','true');canvas.width=W;canvas.height=H;
canvas.style.cssText='position:absolute;inset:0;width:100%;height:100%;pointer-events:none';
// Behind every existing character and furniture layer; keep their ordering untouched.
document.querySelector('#plate').after(canvas);
const ctx=canvas.getContext('2d');let queued=0,roll=0;
const poses=new Map();
const settings={
 'facing-outfit':{x:946,foot:1066,ground:1064,alpha:.28,minY:1002},
 'facing-heibai':{x:300,foot:1073,ground:1070,alpha:.085,minY:1008},
 'facing-blue':{x:1655,foot:968,ground:965,alpha:.075,minY:917},
 'facing-center-red':{x:1068,foot:778,ground:778,alpha:.10,minY:751},
 'facing-scarf':{x:1325,foot:909,ground:908,alpha:.30,minY:868},
 'facing-far-right':{x:1900,foot:872,ground:871,alpha:.085,minY:849},
 'facing-stone':{x:606,foot:804,ground:966,alpha:.30,minY:904}
};
function ellipse(x,y,rx,ry,opacity){
 ctx.save();ctx.translate(x,y);ctx.scale(rx,ry);const g=ctx.createRadialGradient(0,0,0,0,0,1);g.addColorStop(0,`rgba(25,19,15,${opacity})`);g.addColorStop(.38,`rgba(25,19,15,${opacity*.58})`);g.addColorStop(1,'rgba(25,19,15,0)');ctx.fillStyle=g;ctx.fillRect(-1,-1,2,2);ctx.restore();
}
function draw(){
 queued=0;ctx.clearRect(0,0,W,H);
 // Broad furniture occlusion plus small soft contact cores; source plate lighting remains visible.
 for(const e of [[860,1030,61,12,.10],[1171,1008,51,11,.10],[681,929,86,13,.08],[186,1027,19,5,.09],[258,1061,21,5,.09],[423,1023,18,5,.09],[385,983,16,4,.08],
 [243,1065,23,5,.08],[425,1071,24,5,.08],[1631,966,23,5,.13],[1670,966,22,5,.13],[1580,956,12,4,.10],[1703,951,12,4,.10],[1050,778,18,4,.12],[1092,778,18,4,.12],[1880,871,20,4,.08],[1918,870,18,4,.08]])ellipse(...e);
 for(const [id,p] of poses){
  const s=settings[id];if(!s)continue;
  const moving=id==='facing-stone',r=moving?roll:0;
  if(p.contacts)for(const q of p.contacts){ellipse(q.x,q.y+1,q.rx*1.7,8,.18);ellipse(q.x,q.y,q.rx,4,.34);}
  ctx.save();ctx.beginPath();ctx.rect(0,s.minY,W,s.ground+16-s.minY);ctx.clip();
  ctx.globalAlpha=s.alpha*(moving?1-Math.abs(r)*.018:1);ctx.filter=`blur(${moving?8+Math.abs(r)*.4:5}px)`;
  // Preserve pose-specific silhouette, flattened onto the receiving floor away from the lamp.
  const shear=s.x>720?-.10:.07;
  const flatten=Math.min(.12,Math.max(.035,(s.ground-s.minY-8)/p.h));
  ctx.transform(.64,0,shear,flatten,s.x*.36-shear*s.foot+(moving?-48:0),s.ground-flatten*s.foot+(moving?Math.abs(r)*.5:0));
  if(moving){ctx.translate(591.5,340);ctx.rotate(r*Math.PI/180);ctx.translate(-591.5,-340);}
  ctx.drawImage(p.image,p.x,p.y,p.w,p.h);ctx.restore();
 }
 canvas.dataset.contacts=JSON.stringify([...poses].filter(([id,p])=>p.contacts).map(([id,p])=>({id,contacts:p.contacts})));
 canvas.dataset.swingRoll=roll.toFixed(3);canvas.dataset.activeShadows=String(poses.size);
}
function schedule(){if(!queued)queued=requestAnimationFrame(draw);}
export function updateProjectedShadow(source,x,y,w,h){
 if(!settings[source.id])return;
 let p=poses.get(source.id);if(!p){const image=document.createElement('canvas');p={image,x,y,w,h};poses.set(source.id,p);}
 p.x=x;p.y=y;p.w=w;p.h=h;
 // Half-size mask keeps moving shadows soft and inexpensive.
 const sw=Math.ceil(w/2),sh=Math.ceil(h/2);if(p.image.width!==sw||p.image.height!==sh){p.image.width=sw;p.image.height=sh;}
 const c=p.image.getContext('2d');c.clearRect(0,0,sw,sh);c.globalCompositeOperation='source-over';c.drawImage(source,0,0,sw,sh);
 if(source.id==='facing-outfit'||source.id==='facing-scarf'){
  const mask=c.getImageData(0,0,sw,sh).data, split=(settings[source.id].x-x)/w*sw;
  p.contacts=[];
  for(const right of [false,true]){
   let bottom=-1,left=sw,end=0;
   for(let py=sh-1;py>=0&&bottom<0;py--)for(let px=0;px<sw;px++)if((px>=split)===right&&mask[(py*sw+px)*4+3]>160){bottom=py;break;}
   if(bottom<0)continue;
   for(let py=Math.max(0,bottom-2);py<=bottom;py++)for(let px=0;px<sw;px++)if((px>=split)===right&&mask[(py*sw+px)*4+3]>160){left=Math.min(left,px);end=Math.max(end,px);}
   p.contacts.push({x:x+(left+end)/2*w/sw,y:y+(bottom+1)*h/sh,rx:Math.max(14,Math.min(34,(end-left+1)*w/sw*.55))});
  }
 }
 c.globalCompositeOperation='source-in';c.fillStyle='#211b16';c.fillRect(0,0,sw,sh);c.globalCompositeOperation='source-over';schedule();
}
export function updateSwingShadow(degrees){roll=degrees;schedule();}
// Contact on existing seats/shelf, under the bodies; no extra objects or altered furniture.
const ns='http://www.w3.org/2000/svg';
function seatShadow(parent,before,ellipses,id){const s=document.createElementNS(ns,'svg');s.id=id;s.setAttribute('aria-hidden','true');s.setAttribute('viewBox','0 0 2048 1152');s.style.cssText='position:absolute;inset:0;width:100%;height:100%;pointer-events:none';s.innerHTML=`<defs><radialGradient id="${id}-soft"><stop stop-color="#20160f" stop-opacity=".18"/><stop offset="1" stop-color="#20160f" stop-opacity="0"/></radialGradient></defs>`+ellipses.map(e=>`<ellipse cx="${e[0]}" cy="${e[1]}" rx="${e[2]}" ry="${e[3]}" fill="url(#${id}-soft)"/>`).join('');parent.insertBefore(s,before);}
seatShadow(stage,document.querySelector('#chair'),[[938,840,58,7],[300,853,55,6],[1511,651,22,4],[1584,651,19,4]],'seat-contact-pass');
seatShadow(document.querySelector('#swing-assembly'),document.querySelector('#character-stone'),[[617,654,48,6]],'swing-seat-contact');
schedule();
window.addEventListener('pagehide',e=>{if(!e.persisted){cancelAnimationFrame(queued);poses.clear();}});

