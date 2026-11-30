const atelier = document.querySelector("#atelier");
const cursor = document.querySelector("#cursor-orbit");
const begin = document.querySelector("#begin");
const threshold = document.querySelector("#threshold");
const thresholdBack = document.querySelector("#threshold-back");
const standbyStatus = document.querySelector("#standby-status");
const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");
const pointer = { x: innerWidth / 2, y: innerHeight / 2, tx: innerWidth / 2, ty: innerHeight / 2 };

function frame() {
  pointer.x += (pointer.tx - pointer.x) * 0.08;
  pointer.y += (pointer.ty - pointer.y) * 0.08;
  if (!reducedMotion.matches) {
    atelier.style.setProperty("--pointer-x", ((pointer.x / innerWidth) - 0.5).toFixed(4));
    atelier.style.setProperty("--pointer-y", ((pointer.y / innerHeight) - 0.5).toFixed(4));
  }
  cursor.style.transform = `translate3d(${pointer.tx - 17}px, ${pointer.ty - 17}px, 0)`;
  requestAnimationFrame(frame);
}

addEventListener("pointermove", event => {
  pointer.tx = Math.max(0, Math.min(innerWidth, event.clientX));
  pointer.ty = Math.max(0, Math.min(innerHeight, event.clientY));
}, { passive: true });
document.documentElement.addEventListener("pointerleave", () => {
  pointer.tx = innerWidth / 2;
  pointer.ty = innerHeight / 2;
});

let entryTimer;
begin.addEventListener("click", () => {
  if (atelier.classList.contains("is-entering") || entryTimer) return;
  atelier.classList.add("is-awake");
  standbyStatus.textContent = "The wardrobe is listening. / 衣橱正在倾听。";
  entryTimer = setTimeout(() => {
    entryTimer = undefined;
    atelier.classList.add("is-entering");
    atelier.classList.remove("is-awake");
    threshold.setAttribute("aria-hidden", "false");
    threshold.focus({ preventScroll: true });
    standbyStatus.textContent = "";
  }, reducedMotion.matches ? 0 : 420);
});

function returnToStandby() {
  clearTimeout(entryTimer);
  entryTimer = undefined;
  atelier.classList.remove("is-entering", "is-awake");
  threshold.setAttribute("aria-hidden", "true");
  standbyStatus.textContent = "";
  begin.focus({ preventScroll: true });
}
thresholdBack.addEventListener("click", returnToStandby);
addEventListener("keydown", event => {
  if (event.key === "Escape" && atelier.classList.contains("is-entering")) returnToStandby();
});
requestAnimationFrame(frame);
