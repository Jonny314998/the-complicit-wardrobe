import { registerHover } from './hover-input.js';
let removeHover;
import { prepareSequence } from './smooth-sequence.js';
import { FACING } from './scarf-look-config.js';
const stage = document.querySelector('#stage');
const original = document.querySelector('#character-scarf');
const canvas = document.createElement('canvas');
canvas.id = 'facing-scarf'; canvas.width = FACING.width; canvas.height = FACING.height;
canvas.tabIndex = 0; canvas.setAttribute('role', 'button');
canvas.setAttribute('aria-label', '让围巾人偶转头正视屏幕；移开恢复，回车切换');
const context = canvas.getContext('2d');
const mask = document.createElement('canvas'); mask.width = 512; mask.height = 288;
const maskContext = mask.getContext('2d', { willReadFrequently: true });
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
let images = [], pixels, sequence, disposed = false, ready = false;
let target = 0, progress = 0, from = 0, started = 0, raf = 0, last = -1;
function draw() { sequence?.draw(progress); }
function tick(now) {
  const t = Math.min(1, (now - started) / (FACING.duration * Math.max(.15, Math.abs(target - from))));
  progress = from + (target - from) * t; draw();
  raf = t < 1 ? requestAnimationFrame(tick) : 0;
}
function face(value) {
  if (!ready || disposed || target === value) return;
  parent.postMessage({type:'character-interaction',id:canvas.id,active:value===1},location.origin);
  target = value; cancelAnimationFrame(raf); raf = 0;
  if (reduced.matches) { progress = target; draw(); return; }
  from = progress; started = performance.now(); raf = requestAnimationFrame(tick);
}
function hit(event) {
  const rect = stage.getBoundingClientRect();
  const x = Math.floor((event.clientX - rect.left) / rect.width * mask.width);
  const y = Math.floor((event.clientY - rect.top) / rect.height * mask.height);
  return x >= 0 && y >= 0 && x < mask.width && y < mask.height && pixels[(y * mask.width + x) * 4 + 3] > 30;
}
function move(event) { if (ready && event.pointerType !== 'touch') face(hit(event) ? 1 : 0); }
function leave() { face(0); }
function touch(event) { if (ready && event.pointerType === 'touch') face(hit(event) ? 1 - target : 0); }
function key(event) { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); face(1 - target); } }
function motionChange() { if (reduced.matches && ready) { cancelAnimationFrame(raf); raf=0; progress=target; draw(); } }
try {
  images = await Promise.all(Array.from({ length: FACING.frames }, async (_, i) => {
    const image = new Image(); image.src = FACING.source(i); await image.decode(); return image;
  }));
  if (!disposed) {
    await original.decode(); maskContext.drawImage(original, 0, 0, 512, 288);
    for (const image of images) maskContext.drawImage(image, 0, 0, 512, 288);
    pixels = maskContext.getImageData(0, 0, 512, 288).data;
    sequence = await prepareSequence(canvas, images, FACING.width, FACING.height);
    images = [];
    if (disposed) { sequence.dispose(); throw new Error('Page closed'); }
    stage.insertBefore(canvas, document.querySelector('#furniture')); ready = true; draw(); original.style.visibility = 'hidden';
    removeHover = registerHover(move, leave, touch);
    
    canvas.addEventListener('keydown', key); canvas.addEventListener('blur', leave);
    reduced.addEventListener('change', motionChange);
  }
} catch (error) { console.warn('正视试验资源未加载，保留静态人偶', error); }
window.addEventListener('pagehide', (event) => {
  if (event.persisted) return;
  removeHover?.();
  disposed = true; cancelAnimationFrame(raf); sequence?.dispose();
  document.removeEventListener('pointermove', move); document.removeEventListener('pointerdown', touch);
  document.documentElement.removeEventListener('pointerleave', leave);
  reduced.removeEventListener('change', motionChange); images = []; pixels = null;
});




