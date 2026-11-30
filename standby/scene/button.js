import { LABELS } from "./config.js";
export function createViewButton(parent, activate) {
  const button = document.createElement("button");
  button.type = "button"; button.className = "view-button";
  button.innerHTML = '<span class="metal" aria-hidden="true"><svg viewBox="0 0 40 24"><path d="M3 12 Q20 -2 37 12 Q20 26 3 12Z"/><path d="M20 7v10"/></svg></span><span class="label"></span>';
  button.addEventListener("click", activate); parent.append(button);
  return { element: button, update(state, waiting = false) {
    const stable = state === "outsideIdle" || state === "insidePOV";
    button.disabled = !stable || waiting;
    button.classList.toggle("transitioning", !stable);
    if (stable) {
      button.querySelector(".label").textContent = LABELS[state];
      button.setAttribute("aria-label", state === "outsideIdle"
        ? "进入人偶的目光，从橱窗内望向街道 / Enter the mannequin's gaze"
        : "返回橱窗外观看人偶 / Return outside the window");
    }
    button.setAttribute("aria-busy", String(waiting));
  }};
}
