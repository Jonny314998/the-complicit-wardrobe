import { FACING } from './facing-config.js';
const stage = document.querySelector('#stage');
const original = document.querySelector('#character');
const canvas = document.createElement('canvas');
canvas.id = 'facing'; canvas.width = FACING.width; canvas.height = FACING.height;
canvas.tabIndex = 0; canvas.setAttribute('role', 'button');
canvas.setAttribute('aria-label', '让人偶以腰腹为轴微向画面左前方转动；移开恢复，回车切换');
const context = canvas.getContext('2d');
const mask = document.createElement('canvas'); mask.width = 512; mask.height = 288;
const maskContext = mask.getContext('2d', { willReadFrequently: true });
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
let images = [], returns = [], pixels, disposed = false, ready = false;
let target = 0, progress = 0, settled = 0, direction = 1, started = 0, raf = 0, last = '';
function draw() {
  const index = Math.round(progress * (FACING.frames - 1));
  const stamp = `${direction}:${index}`;
  if (stamp === last) return;
  context.clearRect(0, 0, canvas.width, canvas.height);
  context.drawImage((direction ? images : returns)[index], 0, 0); last = stamp;
  canvas.dataset.frame = String(index);
  canvas.dataset.direction = direction ? 'enter' : 'return';
}
function tick(now) {
  progress = Math.min(1, (now - started) / FACING.duration); draw();
  if (progress < 1) raf = requestAnimationFrame(tick);
  else { raf = 0; settled = direction; begin(); }
}
function begin() {
  if (raf || settled === target) return;
  direction = target; progress = 0; started = performance.now();
  raf = requestAnimationFrame(tick);
}
function face(value) {
  if (!ready || disposed || target === value) return;
  target = value;
  if (reduced.matches) { cancelAnimationFrame(raf); raf=0; settled=target; direction=1; progress=target; draw(); return; }
  // Finish the current short gesture before honoring a reversed hover, avoiding a head snap.
  begin();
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
function motionChange() { if (reduced.matches && ready) { cancelAnimationFrame(raf); raf=0; settled=target; direction=1; progress=target; draw(); } }
try {
  images = await Promise.all(Array.from({ length: FACING.frames }, async (_, i) => {
    const image = new Image(); image.src = FACING.source(i); await image.decode(); return image;
  }));
  returns = await Promise.all(Array.from({ length: FACING.frames }, async (_, i) => {
    const image = new Image(); image.src = FACING.returnSource(i); await image.decode(); return image;
  }));
  if (!disposed) {
    await original.decode(); maskContext.drawImage(original, 0, 0, 512, 288);
    for (const image of images) maskContext.drawImage(image, 0, 0, 512, 288);
    pixels = maskContext.getImageData(0, 0, 512, 288).data;
    stage.append(canvas); ready = true; draw(); original.style.visibility = 'hidden';
    document.addEventListener('pointermove', move); document.addEventListener('pointerdown', touch);
    document.documentElement.addEventListener('pointerleave', leave);
    canvas.addEventListener('keydown', key); canvas.addEventListener('blur', leave);
    reduced.addEventListener('change', motionChange);
  }
} catch (error) { console.warn('正视试验资源未加载，保留静态人偶', error); }
window.addEventListener('pagehide', () => {
  disposed = true; cancelAnimationFrame(raf);
  document.removeEventListener('pointermove', move); document.removeEventListener('pointerdown', touch);
  document.documentElement.removeEventListener('pointerleave', leave);
  reduced.removeEventListener('change', motionChange); images = []; returns = []; pixels = null;
}, { once: true });

