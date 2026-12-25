/** Atlas regions as [x, y, w, h] in a 1024 square. All artwork is generic or the game's own. */
export const SIGN_RECTS = {
  startFinish: [0, 0, 1024, 128],
  start: [0, 128, 1024, 128],
  finish: [0, 256, 1024, 128],
  checkpoint: [0, 384, 1024, 128],
  garage: [0, 512, 512, 128],
  checker: [512, 512, 512, 128],
  chevron: [0, 640, 256, 256],
  bend: [256, 640, 256, 256],
  hazard: [512, 640, 256, 256],
  direction: [768, 640, 256, 256],
  posterA: [0, 896, 512, 128],
  posterB: [512, 896, 512, 128],
};
