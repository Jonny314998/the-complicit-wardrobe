// Keep these values in sync with repair_web_head.py and its rendered video.
export const HEAD_MOVE_SECONDS = 1.7;
export const HEAD_HOLD_SECONDS = 2;
export const HEAD_CYCLE_SECONDS = 4 * (HEAD_MOVE_SECONDS + HEAD_HOLD_SECONDS);
export const HEAD_CENTER_RATE = HEAD_MOVE_SECONDS / 0.4;

export function returnSegment(time) {
  const move = HEAD_MOVE_SECONDS, hold = HEAD_HOLD_SECONDS;
  const phase = time % HEAD_CYCLE_SECONDS;
  const half = HEAD_CYCLE_SECONDS / 2;
  const start = phase >= half ? half : 0;
  const local = phase - start;
  const end = 2 * move + hold;
  if (local >= end) return null;
  return {
    from: start + (local < move ? end - local : local < move + hold ? move + hold : local),
    end: start + end,
  };
}
