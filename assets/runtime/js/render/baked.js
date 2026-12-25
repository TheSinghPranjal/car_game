import * as THREE from "three";

/**
 * Textures baked by `node tool/bake_textures.mjs`, loaded once and kept for the life of the page.
 * `<name>_color` is sRGB; `_normal` and `_orm` (R occlusion, G roughness, B metalness) are data.
 */
const DIR = new URL("../../textures/", import.meta.url).href;
/** What a map falls back to when its file cannot be read, so the surface still shades sensibly. */
const PLAIN = { color: "#8a8a88", normal: "#8080ff", orm: "#ffe000", glow: "#000000" };

const cache = new Map();
const loading = new Set();
const fresh = new Set();
let half = false;

/** Phones on the lower presets get half-size maps: a quarter of the memory. Applies to maps not loaded yet. */
export function setTextureQuality(preset) {
  half = preset === "low" || preset === "medium";
}

function drawn(size, draw) {
  const c = document.createElement("canvas");
  [c.width, c.height] = size;
  draw(c.getContext("2d"), c);
  return c;
}

/** repeat: tiles per UV unit. */
export function baked(name, { repeat = 1, clamp = false } = {}) {
  let t = cache.get(name);
  if (t) return t;
  const map = name.slice(name.lastIndexOf("_") + 1);
  t = new THREE.Texture();
  cache.set(name, t);
  t.wrapS = t.wrapT = clamp ? THREE.ClampToEdgeWrapping : THREE.RepeatWrapping;
  t.repeat.set(repeat, repeat);
  t.anisotropy = 8;
  if (map === "color" || map === "glow") t.colorSpace = THREE.SRGBColorSpace;
  const small = half && map !== "glow" && !clamp;
  const job = new Promise((resolve) => {
    const image = new Image();
    const done = (source) => {
      t.image = source;
      t.needsUpdate = true;
      fresh.add(t);
      loading.delete(job);
      resolve();
    };
    image.onload = () => done(small ? drawn([image.width / 2, image.height / 2], (g, c) => g.drawImage(image, 0, 0, c.width, c.height)) : image);
    image.onerror = () => {
      console.error(`Texture ${name} is missing`);
      done(drawn([4, 4], (g) => ((g.fillStyle = PLAIN[map]), g.fillRect(0, 0, 4, 4))));
    };
    image.src = `${DIR}${name}.webp`;
  });
  loading.add(job);
  return t;
}

/** The maps of one surface, ready to spread into a MeshStandardMaterial. */
export function surfaceMaps(name, { repeat = 1, bump = 1 } = {}) {
  const orm = baked(`${name}_orm`, { repeat });
  return {
    map: baked(`${name}_color`, { repeat }),
    normalMap: baked(`${name}_normal`, { repeat }),
    normalScale: new THREE.Vector2(bump, bump),
    aoMap: orm,
    roughnessMap: orm,
    roughness: 1,
  };
}

/** Resolves when every requested texture is decoded and on the GPU, so none pops in while driving. */
export async function bakedReady(renderer) {
  while (loading.size) await Promise.all(loading);
  for (const t of fresh) renderer.initTexture(t);
  fresh.clear();
}
