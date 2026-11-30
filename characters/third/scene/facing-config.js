export const FACING = {
  frames: 21,
  duration: 1100,
  headDuration: 1000,
  width: 2048,
  height: 1152,
  source: index => `assets/facing/${String(index).padStart(2, '0')}.png`,
  returnSource: index => `assets/facing/return/${String(index).padStart(2, '0')}.png`,
};

