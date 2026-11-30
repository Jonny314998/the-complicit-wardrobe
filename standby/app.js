const atelier = document.querySelector("#atelier");
const canvas = document.querySelector("#threads");
const ctx = canvas.getContext("2d");
const cursor = document.querySelector("#cursor-orbit");
const begin = document.querySelector("#begin");
const threshold = document.querySelector("#threshold");
const thresholdBack = document.querySelector("#threshold-back");
const standbyStatus = document.querySelector("#standby-status");
const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");
const zones = {
  left: document.querySelector(".zone-left"), top: document.querySelector(".zone-top"),
  right: document.querySelector(".zone-right"), bottom: document.querySelector(".zone-bottom"),
};
const pointer = { x:innerWidth/2, y:innerHeight/2, tx:innerWidth/2, ty:innerHeight/2, active:false };
const weights = { left:0, top:0, right:0, bottom:0 };

function spring(element, options={}) {
  return { element,x:0,y:0,r:0,vx:0,vy:0,vr:0,tx:0,ty:0,tr:0,
    stiffness:options.stiffness||120,damping:options.damping||18 };
}
const mannequin = spring(document.querySelector("[data-mannequin]"),{stiffness:78,damping:16});
const veil = spring(document.querySelector("[data-veil]"),{stiffness:58,damping:13});
const drafts = [...document.querySelectorAll("[data-draft]")].map((el,i)=>spring(el,{stiffness:88-i*7,damping:17}));
const materials = [...document.querySelectorAll("[data-material]")].map((el,i)=>({...spring(el,{stiffness:76-i*3,damping:15}),weight:+el.dataset.weight}));
const patterns = [...document.querySelectorAll("[data-pattern]")].map((el,i)=>spring(el,{stiffness:135+i*8,damping:21}));
const tape = document.querySelector(".tape");
const softLine = document.querySelector(".needle-line");
const movers = [mannequin,veil,...drafts,...materials,...patterns];
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const smooth=t=>{t=clamp(t,0,1);return t*t*(3-2*t)};

function resize() {
  const dpr=Math.min(devicePixelRatio||1,2);
  canvas.width=innerWidth*dpr; canvas.height=innerHeight*dpr;
  canvas.style.width=`${innerWidth}px`; canvas.style.height=`${innerHeight}px`;
  ctx.setTransform(dpr,0,0,dpr,0,0);
}

function calculateWeights() {
  const nx=pointer.x/innerWidth, ny=pointer.y/innerHeight;
  weights.left=smooth((.22-nx)/.22); weights.right=smooth((nx-.82)/.18);
  weights.top=smooth((.19-ny)/.19); weights.bottom=smooth((ny-.78)/.22);
  const entries=Object.entries(weights).sort((a,b)=>b[1]-a[1]);
  atelier.dataset.active=entries[0][1]>.035?entries[0][0]:"center";
}

function setTargets() {
  calculateWeights();
  const w=innerWidth,h=innerHeight,px=pointer.x/w,py=pointer.y/h,active=atelier.dataset.active;
  for (const [name,el] of Object.entries(zones)) {
    const own=weights[name], other=active!=="center"&&active!==name;
    let zx=other?(name==="left"?-w*.025:name==="right"?w*.025:0):0;
    let zy=other?(name==="top"?-h*.025:name==="bottom"?h*.025:0):0;
    if(name==="left")zx+=own*w*.095; if(name==="right")zx-=own*w*.075;
    if(name==="top")zy+=own*h*.085; if(name==="bottom")zy-=own*h*.09;
    el.style.setProperty("--zone-x",`${zx}px`); el.style.setProperty("--zone-y",`${zy}px`);
    el.style.setProperty("--zone-brightness",other?.86:1+own*.15);
  }
  mannequin.tx=-weights.right*w*.065; mannequin.ty=weights.right*(py-.5)*h*.05; mannequin.tr=weights.right*(py-.5)*1.3;
  veil.tx=-weights.right*w*.09; veil.ty=weights.right*(py-.5)*h*.07; veil.tr=weights.right*(py-.5)*1.8;
  drafts.forEach((item,i)=>{
    const center=[.31,.22,.66,.44,.53][i]*h,proximity=1-clamp(Math.abs(pointer.y-center)/(h*.42),0,1),rank=[1,.72,.51,.31,.18][i];
    item.tx=weights.left*w*(.045+.07*proximity*rank);
    item.ty=weights.left*clamp((py-.5)*h*.14,-h*.08,h*.08)*(1-i*.09);
    item.tr=weights.left*(py-.5)*(i%2?1.5:-1.2);
  });
  materials.forEach((item,i)=>{
    const center=[.21,.36,.49,.65,.82][i],proximity=1-clamp(Math.abs(px-center)/.34,0,1);
    item.ty=weights.top*h*(.035+.075*proximity*item.weight);
    item.tx=weights.top*(px-center)*w*.032*item.weight; item.tr=weights.top*(px-center)*5.2*item.weight;
  });
  patterns.forEach((item,i)=>{
    const center=[.25,.48,.72][i],proximity=1-clamp(Math.abs(px-center)/.28,0,1);
    item.ty=-weights.bottom*(12+proximity*17); item.tx=weights.bottom*(px-center)*w*.035; item.tr=weights.bottom*(px-center)*2.2;
  });
  const softShift=weights.bottom*(px-.5)*w*.028;
  tape.style.setProperty("--x",`${softShift}px`); softLine.style.setProperty("--x",`${softShift*1.35}px`);
}

function integrate(item,dt) {
  const ax=(item.tx-item.x)*item.stiffness-item.vx*item.damping;
  const ay=(item.ty-item.y)*item.stiffness-item.vy*item.damping;
  const ar=(item.tr-item.r)*item.stiffness-item.vr*item.damping;
  item.vx+=ax*dt; item.vy+=ay*dt; item.vr+=ar*dt;
  item.x+=item.vx*dt; item.y+=item.vy*dt; item.r+=item.vr*dt;
  item.element.style.setProperty("--x",`${item.x.toFixed(2)}px`);
  item.element.style.setProperty("--y",`${item.y.toFixed(2)}px`);
  item.element.style.setProperty("--r",`${item.r.toFixed(2)}deg`);
}

// These normalized coordinates sit on knots already photographed in hero-clean.png.
// The interface never redraws the red cords; it only reveals their physical anchor points.
const threadAnchors=[
  [.304,.287],[.365,.48],[.402,.384],[.508,.552],
  [.548,.359],[.61,.519],[.633,.359],[.735,.277],
  [.794,.55],[.823,.365],[.918,.382],[.921,.599]
];
function drawThreadAnchors(time) {
  ctx.clearRect(0,0,innerWidth,innerHeight);
  ctx.globalCompositeOperation="screen";

  // Mirror CSS background-size: cover, the overscan inset and the subtle camera parallax.
  const sourceWidth=1672,sourceHeight=939,overscan=1.05,cameraScale=1.045;
  const boxWidth=innerWidth*overscan,boxHeight=innerHeight*overscan;
  const coverScale=Math.max(boxWidth/sourceWidth,boxHeight/sourceHeight);
  const renderedWidth=sourceWidth*coverScale,renderedHeight=sourceHeight*coverScale;
  const imageLeft=(innerWidth-renderedWidth)/2,imageTop=(innerHeight-renderedHeight)/2;
  const cameraX=((pointer.x/innerWidth)-.5)*-9,cameraY=((pointer.y/innerHeight)-.5)*-6;

  threadAnchors.forEach(([ax,ay],i)=>{
    const rawX=imageLeft+ax*renderedWidth,rawY=imageTop+ay*renderedHeight;
    const x=(rawX-innerWidth/2)*cameraScale+innerWidth/2+cameraX;
    const y=(rawY-innerHeight/2)*cameraScale+innerHeight/2+cameraY;
    const distance=Math.hypot(pointer.x-x,pointer.y-y);
    const proximity=pointer.active?1-smooth(distance/175):0;
    const pulse=(Math.sin(time*.0022+i*1.7)+1)*.5;
    const alpha=.06+proximity*(.42+pulse*.18);
    const radius=1.05+proximity*(1.1+pulse*.55);

    ctx.shadowColor=`rgba(224,48,31,${alpha})`;
    ctx.shadowBlur=proximity*(8+pulse*6);
    ctx.fillStyle=`rgba(226,48,31,${alpha})`;
    ctx.beginPath();ctx.arc(x,y,radius,0,Math.PI*2);ctx.fill();

    if(proximity>.12){
      ctx.shadowBlur=0;
      ctx.lineWidth=.65;
      ctx.strokeStyle=`rgba(235,169,135,${proximity*.28})`;
      ctx.beginPath();ctx.arc(x,y,4+proximity*(2+pulse),0,Math.PI*2);ctx.stroke();
    }
  });
  ctx.shadowBlur=0;
  ctx.globalCompositeOperation="source-over";
}

let last=performance.now();
function frame(now) {
  const dt=Math.min((now-last)/1000,.033);last=now;
  pointer.x+=(pointer.tx-pointer.x)*Math.min(1,dt*13); pointer.y+=(pointer.ty-pointer.y)*Math.min(1,dt*13);
  atelier.style.setProperty("--pointer-x",((pointer.x/innerWidth)-.5).toFixed(4));
  atelier.style.setProperty("--pointer-y",((pointer.y/innerHeight)-.5).toFixed(4));
  setTargets(); if(!reducedMotion.matches)movers.forEach(item=>integrate(item,dt)); drawThreadAnchors(now);
  cursor.style.transform=`translate3d(${pointer.tx-cursor.offsetWidth/2}px,${pointer.ty-cursor.offsetHeight/2}px,0)`;
  requestAnimationFrame(frame);
}

addEventListener("pointermove",event=>{pointer.tx=clamp(event.clientX,0,innerWidth);pointer.ty=clamp(event.clientY,0,innerHeight);pointer.active=true},{passive:true});
document.documentElement.addEventListener("pointerleave",()=>{pointer.tx=innerWidth/2;pointer.ty=innerHeight/2;pointer.active=false});
addEventListener("resize",resize);
begin.addEventListener("click",()=>{
  if (atelier.classList.contains("is-entering")) return;
  atelier.classList.add("is-awake");
  standbyStatus.textContent="The wardrobe is listening. / 衣橱正在倾听。";
  setTimeout(()=>{
    atelier.classList.add("is-entering");
    threshold.setAttribute("aria-hidden","false");
    threshold.focus({preventScroll:true});
    standbyStatus.textContent="";
  },420);
  setTimeout(()=>atelier.classList.remove("is-awake"),1100);
});
function returnToStandby(){
  atelier.classList.remove("is-entering");
  threshold.setAttribute("aria-hidden","true");
  begin.focus({preventScroll:true});
}
thresholdBack.addEventListener("click",returnToStandby);
addEventListener("keydown",event=>{if(event.key==="Escape"&&atelier.classList.contains("is-entering"))returnToStandby()});
resize(); requestAnimationFrame(frame);
