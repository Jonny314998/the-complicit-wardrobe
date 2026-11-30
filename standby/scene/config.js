export const LABELS = {
  outsideIdle: "进入目光 / Enter the Gaze",
  insidePOV: "返回窗外 / Return Outside",
};
// null keeps missing optional media completely silent (no failing HTTP requests).
export const HEAD = { type: "video", src: null, frames: [], fps: 24,
  rect: { x: 41.5, y: 12, width: 22, height: 61 }, streetTime: 5 };
export const HIDE_CURSOR = false;
export function timing(name) {
  return parseFloat(getComputedStyle(document.documentElement).getPropertyValue(name));
}
export const IDLE_RESET_MS = () => timing("--idle-reset-ms");
