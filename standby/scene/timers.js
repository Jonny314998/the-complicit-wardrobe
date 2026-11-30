export function idleTimer(delay, callback) {
  let timer;
  return { clear() { clearTimeout(timer); }, reset() {
    clearTimeout(timer); timer = setTimeout(callback, delay());
  }};
}
