// Runs in the page opened by tool/bake_textures.mjs. bake(name) returns { "<file>": dataUrl }.
import { hashString } from "/assets/runtime/js/math.js";
import { Surface } from "./fields.js";
import { MINERALS } from "./minerals.js";
import { barrier, corrugated, facade, front, signs, tiles } from "./painters.js";

const drawn = (maps, look, dirt) => {
  const seed = hashString(look.name) % 1000;
  return { ...Surface.fromCanvas(maps).weather(seed, dirt).bake(look), glow: maps.glow };
};

const JOBS = {
  ...MINERALS,
  ...Object.fromEntries(
    ["curtain", "ribbon", "stone", "brick", "mill", "adobe", "render", "timber"].map((k) => [`facade_${k}`, () => drawn(facade(k), { name: k, depth: 5, reach: 12, occlusion: 1.1 })]),
  ),
  ...Object.fromEntries(["shop", "lobby", "loading"].map((k) => [`front_${k}`, () => drawn(front(k), { name: k, depth: 4, reach: 12, occlusion: 1 })])),
  corrugated: () => drawn(corrugated(), { name: "corrugated", depth: 10, reach: 10, occlusion: 0.8 }, { grit: 0.015 }),
  tiles: () => drawn(tiles(), { name: "tiles", depth: 8, reach: 8, occlusion: 1.2 }),
  barrier: () => drawn(barrier(), { name: "barrier", depth: 5, reach: 8 }),
  signs,
};

/** Occlusion and roughness vary slowly enough for half size; colour and normals do not. */
const SIZE = { orm: 0.5, glow: 0.5 };
const QUALITY = { color: 0.82, normal: 0.86, orm: 0.8, glow: 0.85 };

function toCanvas(image) {
  if (image instanceof HTMLCanvasElement) return image;
  const c = document.createElement("canvas");
  c.width = image.width;
  c.height = image.height;
  c.getContext("2d").putImageData(image, 0, 0);
  return c;
}

window.bakeNames = Object.keys(JOBS);
window.bake = (name) => {
  const out = {};
  for (const [map, image] of Object.entries(JOBS[name]())) {
    if (!image) continue;
    let c = toCanvas(image);
    if (SIZE[map] && c.width >= 1024) {
      const half = document.createElement("canvas");
      half.width = c.width * SIZE[map];
      half.height = c.height * SIZE[map];
      half.getContext("2d").drawImage(c, 0, 0, half.width, half.height);
      c = half;
    }
    out[`${name}_${map}`] = c.toDataURL("image/webp", QUALITY[map]);
  }
  return JSON.stringify(out);
};
