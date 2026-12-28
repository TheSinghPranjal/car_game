import * as THREE from "three";
import { mulberry32 } from "../math.js";
import { Instancer, partsOf } from "./geo.js";
import { foliageParts } from "./foliage.js";
import { getMaterial } from "./surfaces.js";

/** Side of one square of scenery. Each square is one culling unit. */
const CELL = 110;
/** Ground cover is too small to see past this. */
const COVER_RANGE = 120;

const blades = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, side: THREE.DoubleSide });
const cache = new Map();
const model = (name, draw, options) => {
  if (!cache.has(name)) cache.set(name, partsOf(draw, options));
  return cache.get(name);
};

function tuft(name, tones, height, spread) {
  return model(name, (b) => {
    const rng = mulberry32(name.length * 31 + 7);
    for (let i = 0; i < 16; i++) {
      const a = rng() * Math.PI * 2;
      const r = rng() * spread;
      const x = Math.cos(a) * r;
      const z = Math.sin(a) * r;
      const h = height * (0.6 + rng() * 0.6);
      const lean = 0.25 + rng() * 0.3;
      const wx = Math.sin(a) * 0.045;
      const wz = -Math.cos(a) * 0.045;
      b.tri(blades, [x - wx, 0, z - wz], [x + wx, 0, z + wz], [x + Math.cos(a) * lean * h, h, z + Math.sin(a) * lean * h], [0, 0, 1, 0, 0.5, 1], tones[i % tones.length]);
    }
  }, { castShadow: false });
}

const planter = () => model("planter", (b) => {
  b.box(getMaterial("trim"), 0, 0, 0, 1.7, 0.55, 1.7, 0x8f8b83);
  b.box(getMaterial("trim"), 0, 0.5, 0, 1.45, 0.08, 1.45, 0x3b2f25);
});
const bench = () => model("bench", (b) => {
  const m = getMaterial("trim");
  for (const x of [-0.75, 0.75]) b.box(m, x, 0, 0, 0.08, 0.45, 0.45, 0x2a2e33);
  b.box(m, 0, 0.42, 0, 1.9, 0.07, 0.5, 0x7a5232);
  b.box(m, 0, 0.62, -0.24, 1.9, 0.34, 0.06, 0x7a5232);
});
const bin = () => model("bin", (b) => b.cylinder(getMaterial("trim"), 0, 0, 0, 0.26, 0.3, 0.95, 10, 0x2f4a3a));
const hydrant = () => model("hydrant", (b) => {
  b.cylinder(getMaterial("trim"), 0, 0, 0, 0.14, 0.13, 0.6, 8, 0xc0392b);
  b.cylinder(getMaterial("trim"), 0, 0.6, 0, 0.15, 0.04, 0.16, 8, 0xc0392b);
  b.box(getMaterial("trim"), 0, 0.36, 0, 0.42, 0.13, 0.13, 0xa93226);
});

const GREEN = [0x5f8f3c, 0x4c7a33, 0x7aa04a];
const DRY = [0xb59a5e, 0x9c8450, 0xc4ad74];
const COVER = {
  countryside: [() => tuft("meadow", GREEN, 0.36, 0.7)],
  alpine: [() => tuft("frost", [0x8d9a86, 0xa9b3a4], 0.32, 0.35)],
  desert: [() => tuft("scrub", DRY, 0.45, 0.4)],
  canyon: [() => tuft("scrub", DRY, 0.45, 0.4)],
};
const ROADSIDE = {
  countryside: ["oak", "oak", "pine"], alpine: ["pine"], desert: ["cactus", "rock"], canyon: ["rock", "cactus"],
};

/**
 * Dresses the land beside the track: ground cover and trees in the country, street trees,
 * benches and bins in town. Everything is placed by seed and drawn by instancing.
 */
export class Scenery {
  /** blocked(x, z, radius) says whether something already stands there. */
  constructor({ theme, points, half, seed, density, heightAt, blocked }) {
    this.group = new THREE.Group();
    this.cover = [];
    const rng = mulberry32(seed);
    const cells = new Map();
    const put = (kind, parts, x, y, z, yaw, size) => {
      const key = `${kind}:${Math.floor(x / CELL)}:${Math.floor(z / CELL)}`;
      if (!cells.has(key)) cells.set(key, { kind, batch: new Instancer(), x: (Math.floor(x / CELL) + 0.5) * CELL, z: (Math.floor(z / CELL) + 0.5) * CELL });
      cells.get(key).batch.add(parts, x, y, z, yaw, size, size, size);
    };
    // One tree shape per square keeps draw calls down; size and turn hide the repeats.
    const shape = (x, z) => Math.abs(Math.sin(Math.floor(x / CELL) * 12.9 + Math.floor(z / CELL) * 78.2));
    const side = (p, s, off) => [p.x - p.tz * s * off, p.z + p.tx * s * off];
    const wild = ROADSIDE[theme];
    const cover = COVER[theme];

    points.forEach((p, i) => {
      for (const s of [-1, 1]) {
        if (wild) {
          if (rng() < 0.16) {
            const [x, z] = side(p, s, half + 11 + rng() * 26);
            const kind = wild[Math.floor(rng() * wild.length)];
            if (!blocked(x, z, 2)) put("tall", foliageParts(kind, shape(x, z)), x, heightAt(x, z) - 0.06, z, rng() * 6.28, 0.7 + rng() * 0.8);
          }
          for (let k = 0; k < density; k++) {
            const [x, z] = side(p, s, half + 2.8 + rng() ** 1.7 * 24);
            if (!blocked(x, z, 0)) put("cover", cover[0](), x, heightAt(x, z) - 0.03, z, rng() * 6.28, 0.7 + rng() * 0.8);
          }
          continue;
        }
        if (i % 4 !== (s > 0 ? 0 : 2)) continue;
        const [x, z] = side(p, s, half + 7.4);
        if (blocked(x, z, 0.6)) continue;
        const y = heightAt(x, z);
        const yaw = Math.atan2(p.tx, p.tz) + (s > 0 ? -Math.PI / 2 : Math.PI / 2);
        const pick = rng();
        if (pick < 0.62) {
          put("tall", planter(), x, y, z, yaw, 1);
          put("tall", foliageParts("oak", shape(x, z)), x, y + 0.45, z, rng() * 6.28, 0.62 + rng() * 0.25);
        } else if (pick < 0.84) {
          put("tall", bench(), x, y, z, yaw + Math.PI, 1);
          put("tall", bin(), x + p.tx * 1.6, y, z + p.tz * 1.6, 0, 1);
        } else put("tall", hydrant(), x, y, z, yaw, 1);
      }
    });
    for (const { kind, batch, x, z } of cells.values()) {
      const built = batch.build();
      if (kind === "cover") {
        built.traverse((o) => (o.userData.noMirror = true));
        this.cover.push({ built, x, z });
      }
      this.group.add(built);
    }
  }

  update(x, z) {
    for (const c of this.cover) c.built.visible = Math.hypot(c.x - x, c.z - z) < COVER_RANGE + CELL * 0.6;
  }
}
