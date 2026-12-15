import {createPresentationClock} from './presentation-clock.mjs';
const presentationClock=createPresentationClock();
import {decodeSequenceFrame,drawSequenceFrame} from './sequence-loader.mjs';
import { updateSwingShadow } from './contact-shadow-pass.js';
import { registerHover } from './hover-input.js';
let removeHover;
import { prepareSequence } from './smooth-sequence.js';
import { FACING } from './stone-look-config.js';
const stage = document.querySelector('#stage');
const original = document.querySelector('#character-stone');
const assembly = document.querySelector('#swing-assembly');
const PIVOT = { x: 591.5, y: 340 };
const cords=document.createElementNS('http://www.w3.org/2000/svg','svg');
cords.setAttribute('viewBox','0 0 2048 1152');cords.id='swing-cords';
cords.style.cssText='position:absolute;inset:0;width:100%;height:100%;pointer-events:none';
assembly.before(cords);
const ropeGeometry=[[[550,340],[544.019,400],[518,661]],[[633,340],[642.463,400],[680,638]]];
const ropePaths=ropeGeometry.map(()=>{
 const path=document.createElementNS(cords.namespaceURI,'path');
 path.setAttribute('fill','none');path.setAttribute('stroke','#927047');path.setAttribute('stroke-width','1.7');path.setAttribute('stroke-linecap','round');cords.append(path);return path;
});
function rotatePoint([x,y],r){const dx=x-PIVOT.x,dy=y-PIVOT.y;return [PIVOT.x+dx*Math.cos(r)-dy*Math.sin(r),PIVOT.y+dx*Math.sin(r)+dy*Math.cos(r)];}
function ropes(r){ropeGeometry.forEach(([top,shoulder,bottom],i)=>{
 const b=rotatePoint(shoulder,r),c=rotatePoint(bottom,r);
 ropePaths[i].setAttribute('d',`M${top} Q${top[0]},${top[1]+25} ${b} L${c}`);
});}
ropes(0);
let amplitude = 0, phase = 0, angle = 0, swingRaf = 0, previousTime = 0;
function swingTick(now) {
  const dt = Math.min(.05, previousTime ? (now - previousTime) / 1000 : 0);
  previousTime = now;
  amplitude += ((target && !reduced.matches ? 1 : 0) - amplitude) * (1 - Math.exp(-dt / (target ? .7 : .5)));
  phase += dt * Math.PI * 2 / 4.6;
  angle = amplitude * 10 * Math.sin(phase);
  // Rigid screen-space motion: never shear, scale, or perspective-warp the character.
  const roll=-angle*.6;
  assembly.style.transform = `rotate(${roll}deg)`;
  ropes(roll*Math.PI/180);
  updateSwingShadow(roll);
  assembly.dataset.angle = angle.toFixed(3);
  assembly.dataset.active = String(target);
  if ((target && !reduced.matches) || amplitude > .001) swingRaf = requestAnimationFrame(swingTick);
  else { amplitude=0;angle=0;phase=0;previousTime=0;swingRaf=0;assembly.style.transform='none';assembly.dataset.angle='0';ropes(0);updateSwingShadow(0); }
}
const canvas = document.createElement('canvas');
canvas.id = 'facing-stone'; canvas.width = FACING.width; canvas.height = FACING.height;
canvas.tabIndex = 0; canvas.setAttribute('role', 'button');
canvas.setAttribute('aria-label', '让石头服装人偶上半身转动并正视屏幕；移开恢复，回车切换');
const context = canvas.getContext('2d');
const mask = document.createElement('canvas'); mask.width = 512; mask.height = 288;
const maskContext = mask.getContext('2d', { willReadFrequently: true });
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
let images = [], pixels, sequence, disposed = false, ready = false;
let target = 0, progress = 0, from = 0, started = 0, raf = 0, last = -1;
function draw() { sequence?.draw(progress); }
function tick(now) {
  const t = presentationClock.advance(now,started,from,target,FACING.duration);
  progress = from + (target - from) * t; draw();
  canvas.dataset.motionPlaying=String(t<1);
  raf = t < 1 ? requestAnimationFrame(tick) : 0;
}
function face(value) {
  if (!ready || disposed || target === value) return;
  parent.postMessage({type:'character-interaction',id:canvas.id,active:value===1},location.origin);
  target = value; cancelAnimationFrame(raf); raf = 0;
  if (!swingRaf) { previousTime=0;swingRaf=requestAnimationFrame(swingTick); }
  if (reduced.matches) { progress = target; draw();canvas.dataset.motionPlaying='false'; return; }
  from = progress; started = performance.now();canvas.dataset.motionPlaying='true'; raf = requestAnimationFrame(tick);
}
function hit(event) {
  const rect = stage.getBoundingClientRect();
  const sx = (event.clientX-rect.left)/rect.width*2048-PIVOT.x;
  const sy = (event.clientY-rect.top)/rect.height*1152-PIVOT.y;
  function at(degrees) {
    const a=-degrees*.6*Math.PI/180, sn=Math.sin(a), cs=Math.cos(a);
    const ox=sx*cs+sy*sn, oy=-sx*sn+sy*cs;
    const x=Math.floor((ox+PIVOT.x)/4), y=Math.floor((oy+PIVOT.y)/4);
    return x>=0&&y>=0&&x<512&&y<288&&pixels[(y*512+x)*4+3]>30;
  }
  if (at(angle)) return true;
  // Once entered, hold across the swept silhouette so movement cannot evict a stationary pointer.
  if (target) for (let a=-10;a<=10;a+=2) if(at(a)) return true;
  return false;
}
function move(event) { if (ready && event.pointerType !== 'touch') face(hit(event) ? 1 : 0); }
function leave() { face(0); }
function touch(event) { if (ready && event.pointerType === 'touch') face(hit(event) ? 1 - target : 0); }
function key(event) { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); face(1 - target); } }
function motionChange() { if (reduced.matches && ready) { cancelAnimationFrame(raf); raf=0; progress=target; draw();canvas.dataset.motionPlaying='false'; } }
try {
  images = await Promise.all(Array.from({ length: FACING.frames }, async (_, i) => {
    return decodeSequenceFrame(FACING.source(i));
  }));
  if (!disposed) {
    await original.decode(); maskContext.drawImage(original, 0, 0, 512, 288);
    for (const image of images) drawSequenceFrame(maskContext,image,512,288);
    pixels = maskContext.getImageData(0, 0, 512, 288).data;
    sequence = await prepareSequence(canvas, images, FACING.width, FACING.height);
    images = [];
    if (disposed) { sequence.dispose(); throw new Error('Page closed'); }
    assembly.append(canvas); ready = true; draw(); original.style.visibility = 'hidden';
    removeHover = registerHover(move, leave, touch);
    
    canvas.addEventListener('keydown', key); canvas.addEventListener('blur', leave);
    reduced.addEventListener('change', motionChange);
  }
} catch (error) { console.warn('正视试验资源未加载，保留静态人偶', error); }
window.addEventListener('pagehide', (event) => {
  if (event.persisted) return;
  removeHover?.();
  disposed = true; cancelAnimationFrame(raf); sequence?.dispose();
  cancelAnimationFrame(swingRaf);
  document.removeEventListener('pointermove', move); document.removeEventListener('pointerdown', touch);
  document.documentElement.removeEventListener('pointerleave', leave);
  reduced.removeEventListener('change', motionChange); images = []; pixels = null;
});






