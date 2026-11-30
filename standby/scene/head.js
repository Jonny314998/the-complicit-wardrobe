import { HEAD_CENTER_RATE, returnSegment } from './head-motion.js';

export function createHead(stage, reduced) {
  const base = document.querySelector('#outside');
  const sheet = document.createElement('link'); sheet.rel = 'stylesheet'; sheet.href = './scene/head-ivory.css'; document.head.append(sheet);
  const plate = new Image(); plate.alt = ''; plate.src = './assets/standby-head-cleanplate.png'; plate.className = 'head-cleanplate';
  const video = document.createElement('video');
  video.className = 'head-render'; video.muted = true; video.loop = true; video.playsInline = true; video.preload = 'auto';
  video.src = './assets/animation/standby-head-gloss-soft-32.webm';
  stage.replaceChildren(plate,video); stage.hidden = true;
  let idle = false, ready = false, disposed = false, timer, generation = 0, settle;
  function cancel() { generation++; clearTimeout(timer); settle?.(); settle = null; }
  function place() {
    const scale = Math.max(base.clientWidth / 2048, base.clientHeight / 1152);
    stage.style.width = `${2048 * scale}px`; stage.style.height = `${1152 * scale}px`;
  }
  const observer = new ResizeObserver(place); observer.observe(base); place();
  function play() { const token=generation;video.play().catch(() => { if(token===generation)stage.hidden = true; }); }
  function sync(delay = 0) {
    cancel(); video.pause(); video.playbackRate = 1;
    if (!ready || disposed || reduced.matches) { stage.hidden = true; return; }
    stage.hidden = false;
    if (idle && !document.hidden && Experience.active) {
      video.currentTime = 0;
      timer = setTimeout(play,delay);
    }
  }
  Promise.all([plate.decode(),new Promise((resolve,reject) => {
    video.addEventListener('loadeddata',resolve,{once:true});
    video.addEventListener('error',reject,{once:true});
  })]).then(() => { if (!disposed) { ready = true; sync(); } }).catch(() => { stage.hidden = true; });
  const visibility = () => { if (document.hidden) {cancel();video.pause();} else sync(1500); };
  document.addEventListener('visibilitychange',visibility);
  // A prewarmed iframe is already loaded and does not receive a new render or
  // visibility event when the host activates it for the next visitor.
  const stopActive=Experience.onActive(()=>sync());
  return {
    time() { return video.currentTime || 0; },
    update(value) { const returning = value && !idle; idle = value; sync(returning ? 2000 : 0); },
    async center() {
      idle = false; cancel(); video.pause();
      if (!ready || reduced.matches || disposed || document.hidden) return;
      const segment = returnSegment(video.currentTime);
      if (!segment) return;
      const {from, end} = segment;
      const token = generation;
      video.currentTime = from; video.playbackRate = HEAD_CENTER_RATE;
      await new Promise(resolve => {
        settle = resolve;
        video.play().catch(resolve);
        timer = setTimeout(resolve,Math.max(0,(end-from)/HEAD_CENTER_RATE*1000));
      });
      if (disposed || token !== generation) return;
      video.pause(); video.currentTime = end; video.playbackRate = 1; settle = null; clearTimeout(timer);
    },
    dispose() { disposed = true; stopActive(); cancel(); video.pause(); video.removeAttribute('src'); video.load(); observer.disconnect(); document.removeEventListener('visibilitychange',visibility); stage.replaceChildren(); sheet.remove(); }
  };
}
