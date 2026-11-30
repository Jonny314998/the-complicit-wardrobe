const next = { outsideIdle: "enteringPOV", enteringPOV: "insidePOV",
  insidePOV: "returningOutside", returningOutside: "outsideIdle" };
export function createState(onChange) {
  let state = "outsideIdle";
  return { get value() { return state; }, advance(expected) {
    if (state !== expected) return false;
    state = next[state]; onChange(state); return true;
  }};
}
