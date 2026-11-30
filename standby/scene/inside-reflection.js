export function createInsideReflection(container, reduced) {
  const layer = document.createElement("div");
  layer.className = "inside-mannequin-reflection";
  layer.setAttribute("aria-hidden", "true");

  const head = document.createElement("video");
  head.className = "inside-reflection-head";
  head.muted = true;
  head.loop = true;
  head.playsInline = true;
  head.preload = "auto";
  head.src = "./assets/animation/standby-head-gloss-soft-32.webm";

  layer.append(head);
  container.append(layer);

  let active = false;
  let ready = false;
  let disposed = false;
  let syncTime = 0;

  const markReady = () => {
    ready = true;
    if (active && Experience.active && !reduced.matches && !document.hidden) head.play().catch(() => {});
  };
  head.addEventListener("loadeddata", markReady, { once: true });
  if (head.readyState >= HTMLMediaElement.HAVE_CURRENT_DATA) markReady();

  function update(state) {
    active = state === "enteringPOV" || state === "insidePOV" || state === "returningOutside";
    layer.classList.toggle("active", active);
    if (!ready || disposed || reduced.matches || document.hidden || !Experience.active || !active) {
      head.pause();
      return;
    }
    if (Math.abs(head.currentTime - syncTime) > 0.12) head.currentTime = syncTime;
    head.playbackRate = 1;
    head.play().catch(() => {});
    syncTime = head.currentTime;
  }

  const visibility = () => update(active ? "insidePOV" : "outsideIdle");
  document.addEventListener("visibilitychange", visibility);
  const stopActive=Experience.onActive(()=>update(active ? "insidePOV" : "outsideIdle"));

  return {
    sync(time) {
      syncTime = Number.isFinite(time) ? time : 0;
      if (ready) head.currentTime = syncTime;
    },
    update,
    dispose() {
      disposed = true;
      stopActive();
      head.pause();
      head.removeAttribute("src");
      head.load();
      document.removeEventListener("visibilitychange", visibility);
      layer.remove();
    },
  };
}
