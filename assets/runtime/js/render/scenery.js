import * as THREE from "three";
import { mulberry32 } from "../math.js";
import { Instancer, partsOf } from "./geo.js";
import { getMaterial } from "./surfaces.js";

/** Side of one square of ground cover. Each square is one culling unit. */
const CELL = 110;
/** Ground cover is too small to see past this. */
const COVER_RANGE = 120;
/** Benches, bins and planters are a few pixels tall past this. */
const PROP_RANGE = 170;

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

/** Half the side of a small park, in metres. */
const PARK = 5.5;
const park = () => model("park", (b) => {
  const curb = getMaterial("trim");
  const side = PARK * 2;
  b.box(getMaterial("ground:grass"), 0, -1, 0, side, 1.1, side, 0xffffff, { uvScale: 6 });
  for (const s of [-1, 1]) {
    b.box(curb, 0, -1, s * PARK, side + 0.3, 1.18, 0.3, 0x9a958c);
    b.box(curb, s * PARK, -1, 0, 0.3, 1.18, side, 0x9a958c);
  }
}, { castShadow: false });
const hedge = () => model("hedge", (b) => {
  // Overlapping leafy lumps, so the outline is never a plain block.
  const rng = mulberry32(23);
  for (let i = 0; i < 7; i++) b.cylinder(blades, (i - 3) * 0.55, 0, (rng() - 0.5) * 0.12, 0.42 + rng() * 0.1, 0.26, 0.72 + rng() * 0.25, 7, GREEN[i % 3]);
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

/** The kinds of tree `Scenery` plants in a theme. */
export const sceneryTrees = (theme) => ROADSIDE[theme] || ["oak"];

/**
 * Dresses the land beside the track: ground cover and trees in the country, street trees,
 * benches and bins in town. Everything is placed by seed: trees go to the TreeField, street
 * furniture to the city's StaticBatch, and ground cover is instanced here.
 */
export class Scenery {
  /** blocked(x, z, radius) says whether something already stands there. */
  constructor({ theme, points, half, seed, density, heightAt, blocked, batch, trees }) {
    this.group = new THREE.Group();
    this.cover = [];
    const rng = mulberry32(seed);
    const cells = new Map();
    const putCover = (parts, x, y, z, yaw, size) => {
      const key = `${Math.floor(x / CELL)}:${Math.floor(z / CELL)}`;
      if (!cells.has(key)) cells.set(key, { batch: new Instancer(), x: (Math.floor(x / CELL) + 0.5) * CELL, z: (Math.floor(z / CELL) + 0.5) * CELL });
      cells.get(key).batch.add(parts, x, y, z, yaw, size, size, size);
    };
    const put = (parts, x, y, z, yaw) => batch.prop(parts, x, y, z, yaw, 1, { range: PROP_RANGE });
    // One tree shape per square reads as a planting; size and turn hide the repeats.
    const shape = (x, z) => Math.abs(Math.sin(Math.floor(x / CELL) * 12.9 + Math.floor(z / CELL) * 78.2));
    const side = (p, s, off) => [p.x - p.tz * s * off, p.z + p.tx * s * off];
    const wild = ROADSIDE[theme];
    const cover = COVER[theme];

    const parks = [];
    /** Lawn, hedge and trees on open land between the road and the buildings. */
    const addPark = (p, s) => {
      const [x, z] = side(p, s, half + 14 + rng() * 30);
      const yaw = Math.atan2(p.tx, p.tz);
      if (parks.some((o) => Math.hypot(o.x - x, o.z - z) < PARK * 3.2)) return;
      const at = (u, v) => [x + Math.cos(yaw) * u + Math.sin(yaw) * v, z - Math.sin(yaw) * u + Math.cos(yaw) * v];
      for (const u of [-1, 0, 1]) for (const v of [-1, 0, 1]) if (blocked(...at(u * PARK, v * PARK), 0.4)) return;
      parks.push({ x, z });
      const y = heightAt(x, z) + 0.02;
      const item = batch.item(x, z, yaw);
      const set = (parts, u, v, lift, turn) => {
        const [px, pz] = at(u, v);
        batch.add(item, parts, px, y + lift, pz, turn);
      };
      const tree = (u, v, turn, size) => {
        const [px, pz] = at(u, v);
        trees.add("oak", shape(x, z), px, y + 0.06, pz, turn, size);
      };
      set(park(), 0, 0, 0, yaw);
      for (const [u, v] of [[-3, -3], [3, 3], [-3, 3], [3, -3]]) if (rng() < 0.72) tree(u + rng() - 0.5, v + rng() - 0.5, rng() * 6.28, 0.75 + rng() * 0.45);
      for (const v of [-2.3, 2.3]) set(hedge(), -s * 4.7, v, 0.08, yaw + Math.PI / 2);
      if (rng() < 0.6) set(bench(), -s * 3.2, 0, 0.1, yaw + (s * Math.PI) / 2);
    };

    points.forEach((p, i) => {
      for (const s of [-1, 1]) {
        if (!wild && density) for (let k = 0; k < 2; k++) addPark(p, s);
        if (wild) {
          if (rng() < 0.16) {
            const [x, z] = side(p, s, half + 11 + rng() * 26);
            const kind = wild[Math.floor(rng() * wild.length)];
            if (!blocked(x, z, 2)) trees.add(kind, shape(x, z), x, heightAt(x, z) - 0.06, z, rng() * 6.28, 0.7 + rng() * 0.8);
          }
          for (let k = 0; k < density; k++) {
            const [x, z] = side(p, s, half + 2.8 + rng() ** 1.7 * 24);
            if (!blocked(x, z, 0)) putCover(cover[0](), x, heightAt(x, z) - 0.03, z, rng() * 6.28, 0.7 + rng() * 0.8);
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
          put(planter(), x, y, z, yaw);
          trees.add("oak", shape(x, z), x, y + 0.45, z, rng() * 6.28, 0.62 + rng() * 0.25);
        } else if (pick < 0.84) {
          put(bench(), x, y, z, yaw + Math.PI);
          put(bin(), x + p.tx * 1.6, y, z + p.tz * 1.6, 0);
        } else put(hydrant(), x, y, z, yaw);
      }
    });
    for (const { batch: tufts, x, z } of cells.values()) {
      const built = tufts.build();
      built.traverse((o) => (o.userData.noMirror = true));
      this.cover.push({ built, x, z });
      this.group.add(built);
    }
  }

  update(x, z) {
    for (const c of this.cover) c.built.visible = Math.hypot(c.x - x, c.z - z) < COVER_RANGE + CELL * 0.6;
  }
}
