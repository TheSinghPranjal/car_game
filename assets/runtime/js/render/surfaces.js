import * as THREE from "three";
import { mulberry32 } from "../math.js";
import { baked, surfaceMaps } from "./baked.js";
import { TIME_PRESETS } from "./lighting.js";
import { SIGN_RECTS } from "./sign_atlas.js";
import { instancedTwin } from "./geo.js";
import { installWetRoad } from "./reflection.js";

/**
 * Shared material library for architecture and roadside props.
 *
 * Every material is cached for the life of the page by style; its maps are baked files (see baked.js).
 * Time of day never creates a new material: `updateSurfaces` drives the emissive
 * maps (lit windows, signs, road paint) and reflections as the clock moves.
 * Nothing here may be disposed by chunk streaming.
 */
const materials = new Map();

/** glow: 0 by day, 1 at night. sky: relative sky brightness for reflections. */
export function updateSurfaces(glow, sky) {
  for (const source of materials.values()) {
    const e = source.userData.emissive;
    const level = e ? e[0] + (e[1] - e[0]) * glow : 0;
    for (const m of [source, instancedTwin(source)]) {
      if (e && m.isMeshBasicMaterial) m.color.setScalar(level);
      else if (e) m.emissiveIntensity = level;
      if (m.userData.env !== undefined) m.envMapIntensity = m.userData.env * sky;
    }
  }
}

/** emissive: [day, night] intensity. ssr: how strongly screen space reflections show. */
function tag(material, { emissive, ssr } = {}) {
  if (emissive) material.userData.emissive = emissive;
  if (ssr) material.userData.ssr = ssr;
  if (material.envMap) material.userData.env = material.envMapIntensity;
  return material;
}

function cached(map, key, make) {
  let value = map.get(key);
  if (!value) {
    value = make();
    map.set(key, value);
  }
  return value;
}

function blotches(ctx, w, h, count, rgb, alpha, radius, rng) {
  for (let i = 0; i < count; i++) {
    const x = rng() * w;
    const y = rng() * h;
    const r = radius * (0.4 + rng());
    // Drawn wrapped so the tile has no visible seam.
    for (const dx of [-w, 0, w]) {
      for (const dy of [-h, 0, h]) {
        if (x + dx < -r || x + dx > w + r || y + dy < -r || y + dy > h + r) continue;
        const g = ctx.createRadialGradient(x + dx, y + dy, 0, x + dx, y + dy, r);
        g.addColorStop(0, `rgba(${rgb},${alpha})`);
        g.addColorStop(1, `rgba(${rgb},0)`);
        ctx.fillStyle = g;
        ctx.fillRect(x + dx - r, y + dy - r, r * 2, r * 2);
      }
    }
  }
}

/** Bay and storey size in metres. A facade tile is always 4 bays by 4 storeys. */
export const FACADES = {
  curtain: { bay: 3, floor: 3.6 },
  ribbon: { bay: 3.2, floor: 3.6 },
  stone: { bay: 2.8, floor: 3.4 },
  brick: { bay: 2.8, floor: 3.4 },
  mill: { bay: 3.6, floor: 4.2 },
  adobe: { bay: 3.4, floor: 3.2 },
  render: { bay: 2.9, floor: 2.8 },
  timber: { bay: 2.9, floor: 2.8 },
};

/** Ground-floor strips: 4 bays wide, one storey high. */
export const FRONTS = {
  shop: { bay: 4.4, height: 4.2 },
  lobby: { bay: 4, height: 4.2 },
  loading: { bay: 5, height: 5 },
};

export function signUv(name, mirror = false) {
  const [x, y, w, h] = SIGN_RECTS[name];
  const pad = 1.5;
  const u0 = (x + pad) / 1024;
  const u1 = (x + w - pad) / 1024;
  const v0 = 1 - (y + h - pad) / 1024;
  const v1 = 1 - (y + pad) / 1024;
  return mirror ? [u1, v0, u0, v1] : [u0, v0, u1, v1];
}

const skies = new Map();

/** Small painted sky so glass and steel have something to reflect; the scene itself has no environment map. */
function reflection(time) {
  return cached(skies, time.id, () => {
    const c = document.createElement("canvas");
    c.width = 256;
    c.height = 128;
    const ctx = c.getContext("2d");
    const rng = mulberry32(911);
    const g = ctx.createLinearGradient(0, 0, 0, 66);
    g.addColorStop(0, time.skyTop);
    g.addColorStop(1, time.skyBottom);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 256, 66);
    blotches(ctx, 256, 60, 12, "255,255,255", time.id === "night" ? 0.05 : 0.3, 22, rng);
    ctx.fillStyle = "#33373a";
    ctx.fillRect(0, 64, 256, 64);
    ctx.fillStyle = time.id === "night" ? "#0d1420" : "#5a6875";
    for (let x = 0; x < 256; x += 9) ctx.fillRect(x, 64 - rng() * 15, 8, 16);
    const t = new THREE.CanvasTexture(c);
    t.mapping = THREE.EquirectangularReflectionMapping;
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
  });
}

const ROAD_LOOK = {
  asphalt: { bump: 1, ssr: 0.12 },
  wet: { bump: 0.7, ssr: 0.7 },
  sand: { bump: 1, ssr: 0 },
  snow: { bump: 1, ssr: 0.08 },
  ice: { bump: 0.6, ssr: 0.7 },
};

function make(name) {
  const [kind, style] = name.split(":");
  const sky = () => reflection(TIME_PRESETS.day);
  const standard = (maps, extra) => new THREE.MeshStandardMaterial({ ...maps, vertexColors: true, ...extra });
  if (kind === "road") {
    const look = ROAD_LOOK[style] || ROAD_LOOK.asphalt;
    const file = `road_${style in ROAD_LOOK ? style : "asphalt"}`;
    return installWetRoad(tag(
      standard(surfaceMaps(file, { bump: look.bump }), {
        emissive: 0xffffff, emissiveMap: baked(`${file}_glow`), side: THREE.DoubleSide,
        ...(look.ssr > 0.5 ? { envMap: sky(), envMapIntensity: 0.6 } : {}),
      }),
      { emissive: [0, 0.32], ssr: look.ssr },
    ));
  }
  if (kind === "ground") {
    const land = standard(surfaceMaps(`ground_${style}`));
    // Only paved land shines after rain; grass, sand and snow drink it.
    return style === "concrete" || style === "cobble" ? installWetRoad(land, 0.8) : land;
  }
  if (kind === "facade") {
    const glass = style === "curtain" || style === "ribbon";
    return tag(
      standard(surfaceMaps(`facade_${style}`), {
        metalnessMap: baked(`facade_${style}_orm`), metalness: 1,
        // The glow map covers 8 by 8 bays, so lit rooms repeat half as often as walls.
        emissive: 0xffffff, emissiveMap: baked(`facade_${style}_glow`, { repeat: 0.5 }), envMap: sky(), envMapIntensity: glass ? 0.8 : 0.3,
      }),
      { emissive: [0.06, 1.25], ssr: glass ? 0.35 : 0 },
    );
  }
  if (kind === "front") {
    return tag(
      standard(surfaceMaps(`front_${style}`), {
        metalnessMap: baked(`front_${style}_orm`), metalness: 1,
        emissive: 0xffffff, emissiveMap: baked(`front_${style}_glow`), envMap: sky(), envMapIntensity: 0.4,
      }),
      { emissive: [0.1, 1.5], ssr: 0.2 },
    );
  }
  switch (kind) {
    case "corrugated":
      return standard(surfaceMaps("corrugated"), { metalnessMap: baked("corrugated_orm"), metalness: 1 });
    case "metal":
      return tag(new THREE.MeshStandardMaterial({ map: baked("grime_color"), roughness: 0.42, metalness: 0.7, envMap: sky(), envMapIntensity: 0.9, vertexColors: true }));
    case "glow": {
      const m = tag(new THREE.MeshBasicMaterial({ vertexColors: true }), { emissive: [0.6, 1.9] });
      m.userData.noShadow = true;
      return m;
    }
    case "sign": {
      const atlas = baked("signs_color", { clamp: true });
      return tag(new THREE.MeshStandardMaterial({ map: atlas, roughness: 0.55, emissive: 0xffffff, emissiveMap: atlas, vertexColors: true }), { emissive: [0.12, 0.7] });
    }
    case "neon": {
      const m = tag(new THREE.MeshBasicMaterial({ vertexColors: true }), { emissive: [0.3, 1.9] });
      m.userData.noShadow = true;
      return m;
    }
    case "paving":
      return installWetRoad(standard(surfaceMaps(kind)), 0.85);
    case "barrier":
    case "tiles":
    case "rock":
    case "bark":
      return standard(surfaceMaps(kind));
    default:
      return standard(surfaceMaps("grime"), { metalness: 0.02 });
  }
}

/** Names: trim, metal, glow, neon, sign, corrugated, barrier, paving, tiles, rock, bark, ground:<kind>, road:<surface>, facade:<style>, front:<style>. */
export function getMaterial(name) {
  return cached(materials, name, () => make(name));
}
