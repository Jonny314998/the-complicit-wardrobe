import { createState } from "./state.js";
import { preparePOV, decodeImage } from "./resources.js";
import { idleTimer } from "./timers.js";
import { createViewButton } from "./button.js";
import { transition } from "./transition.js";
import { createHead } from "./head.js";
import { IDLE_RESET_MS, HIDE_CURSOR, timing } from "./config.js";
import { createSound } from "./audio.js";
import { createInsideReflection } from "./inside-reflection.js";
const scene = document.querySelector("#scene");
const outside = scene.querySelector(".outside"), inside = scene.querySelector(".inside");
const reduced = matchMedia("(prefers-reduced-motion: reduce)");
const ready = preparePOV(document.querySelector("#inside"));
const outsideReady = decodeImage(document.querySelector("#outside")).then(() => true).catch(() => false);
const head = createHead(document.querySelector("#head-stage"), reduced);
const insideReflection = createInsideReflection(inside, reduced);
const sound = createSound(scene);
window.ExperienceLifecycle?.onDispose(()=>{sound.dispose();head.dispose();insideReflection.dispose();});
sound.start();
Experience.onActive(value=>{if(value){if(new URLSearchParams(location.search).has('prewarm'))sound.fadeIn();else sound.unlock();}else sound.pause();});
Promise.all([outsideReady,ready()]).then(values=>{
 document.body.dataset.standbyImageReady=JSON.stringify(values);
 if(!values.every(Boolean)){parent.postMessage({type:'experience:error'},location.origin);return;}
 // The animated head warms independently; it cannot block a fresh visitor round.
 Experience.ready();
});
let waiting = false, disposed = false, active;
let leavingNext = false;
const state = createState(render);
const button = createViewButton(scene, activate);
const idle = idleTimer(IDLE_RESET_MS, () => { if (state.value === "insidePOV" && !leavingNext) activate(); });
const cursor = idleTimer(() => timing("--cursor-idle-ms"), () => {
  if (HIDE_CURSOR && !scene.matches(":focus-within")) scene.classList.add("cursor-hidden");
});
function render(value) {
  scene.dataset.state = value; button.update(value, waiting); idle.clear();
  head.update(value === "outsideIdle");
  insideReflection.update(value);
  if (value === "insidePOV") idle.reset();
  outside.setAttribute("aria-hidden", String(value === "insidePOV"));
  inside.setAttribute("aria-hidden", String(value !== "insidePOV"));
}
async function activate() {
  const from = state.value;
  if (waiting || disposed || leavingNext || !["outsideIdle","insidePOV"].includes(from)) return;
  void sound.unlock();
  sound.glassTap();
  waiting = true; button.update(from, true);
  if (from === "outsideIdle") {
    await head.center();
    insideReflection.sync(head.time());
  }
  const loaded = await Promise.all([outsideReady, ready()]);
  if (disposed) return;
  waiting = false;
  if (!loaded.every(Boolean)) { button.update(from); head.update(from === "outsideIdle"); return; }
  if (!state.advance(from)) return;
  sound.crossing(from === "outsideIdle");
  const busy = state.value;
  active = transition(from === "outsideIdle" ? outside : inside,
    from === "outsideIdle" ? inside : outside, scene.querySelector(".crossing"),
    from === "insidePOV", reduced.matches);
  await active.finished;
  if (disposed) return;
  state.advance(busy); active.cancel(); active = null;
}
function activity() {
  scene.classList.remove("cursor-hidden"); cursor.reset();
  if (state.value === "insidePOV" && !leavingNext) idle.reset();
}
function enterNext(event) {
  if (disposed || waiting || leavingNext) return;
  if (event.target.closest("button,a,[role='button']")) return;
  if (state.value === 'outsideIdle') {activate();return;}
  if (state.value !== 'insidePOV') return;
  leavingNext = true;
  idle.clear();
  Experience.navigate('explore');
}
window.addEventListener('message',event=>{
  if(event.source!==parent||event.origin!==location.origin||event.data?.type!=='experience:entry-pending')return;
  leavingNext=event.data.pending;
  if(leavingNext)idle.clear();else if(state.value==='insidePOV')idle.reset();
});
const events = ["pointermove","pointerdown","keydown","focusin"];
events.forEach(name => addEventListener(name, activity, {passive:true}));
scene.addEventListener("click", enterNext);
const motionChange = () => head.update(state.value === "outsideIdle");
reduced.addEventListener("change", motionChange);
function dispose() {
  disposed = true; idle.clear(); cursor.clear(); active?.cancel(); head.dispose(); insideReflection.dispose(); sound.dispose();
  events.forEach(name => removeEventListener(name, activity));
  scene.removeEventListener("click", enterNext);
  reduced.removeEventListener("change", motionChange);
}
addEventListener("pagehide", dispose, {once:true});
addEventListener("pageshow", event => { if (event.persisted) location.reload(); });
render(state.value);
