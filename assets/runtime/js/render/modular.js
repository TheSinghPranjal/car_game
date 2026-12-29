import * as THREE from "three";
import { hex, partsOf } from "./geo.js";
import { FACADES, FRONTS, getMaterial } from "./surfaces.js";

/**
 * Modular buildings.
 *
 * Every structure snaps to a grid of bays and storeys and is assembled from a small
 * kit: wall bays, shopfronts, loading doors, corner posts, ledges, parapets, roof
 * slopes, balconies and rooftop plant. Modules are laid into the city's StaticBatch,
 * so thousands of pieces draw in one call per material. Walls are flat panels; the
 * `solid` block behind them casts their shadow and hides what is behind the building.
 */
const THEMES = {
  coastal_metro: "metro",
  industrial: "industrial",
  port: "industrial",
  countryside: "village",
  old_quarter: "quarter",
  alpine: "alpine",
  desert: "desert",
  canyon: "desert",
};

const PALETTES = {
  metro: [0x9fb4c4, 0xb9b2a6, 0x8d9ba8, 0xc9c0b0, 0x7f98a0, 0xa9a4a0],
  quarter: [0xd8b490, 0xc99a78, 0xe0ccaa, 0xb98a70, 0xd6c6a8],
  industrial: [0x8a939a, 0x6f8088, 0x9a8f7c, 0x7b8a7e, 0xa28a74, 0x8a8480],
  village: [0xe8dcc4, 0xd8c8ac, 0xe6e2d8, 0xd9c0a0],
  alpine: [0xd8c0a0, 0xc8a888, 0xe0d4c0],
  desert: [0xd8b088, 0xc89c74, 0xe0c4a0, 0xcaa58a],
};

const NEON = [0x19c8ff, 0xff2f9e, 0x8a4dff, 0x18ffb0, 0xff7a1c, 0x3a78ff];
const AWNINGS = [0xb8322d, 0x1f7f8c, 0xe8b72a, 0x2f5f3a, 0x3a4c7a];
const pick = (rng, list) => list[Math.floor(rng() * list.length)];

/** Facade maps carry their own shade, so a wall colour becomes a light tint of the same hue. */
function wallTint(color) {
  const hsl = {};
  hex(color).getHSL(hsl, THREE.SRGBColorSpace);
  return new THREE.Color().setHSL(hsl.h, hsl.s * 0.6, Math.max(0.72, Math.min(0.94, hsl.l + 0.2)), THREE.SRGBColorSpace);
}

const kit = new Map();
function module(name, draw, options) {
  let parts = kit.get(name);
  if (!parts) {
    parts = partsOf(draw, options);
    kit.set(name, parts);
  }
  return parts;
}

const unit = (material, shadow = true) =>
  module(`unit:${material}`, (b) => b.box(getMaterial(material), 0, 0, 0, 1, 1, 1, 0xffffff, { bottom: true }), { castShadow: shadow });

/** One bay by one storey. `v` picks one of 16 window variations in the facade map. */
const wallBay = (style, v) =>
  module(`wall:${style}:${v}`, (b) => {
    const { bay, floor } = FACADES[style];
    const u = (v % 4) / 4;
    const t = (v >> 2) / 4;
    b.quad(getMaterial(`facade:${style}`), [-bay / 2, 0, 0], [bay / 2, 0, 0], [bay / 2, floor, 0], [-bay / 2, floor, 0], [u, t, u + 0.25, t + 0.25]);
  }, { castShadow: false });

const frontBay = (style, v) =>
  module(`front:${style}:${v}`, (b) => {
    const { bay, height } = FRONTS[style];
    b.quad(getMaterial(`front:${style}`), [-bay / 2, 0, 0], [bay / 2, 0, 0], [bay / 2, height, 0], [-bay / 2, height, 0], [v / 4, 0, v / 4 + 0.25, 1]);
  }, { castShadow: false });

const awning = () =>
  module("awning", (b) => {
    const m = getMaterial("trim");
    b.quad(m, [-0.5, 2.7, 1.5], [0.5, 2.7, 1.5], [0.5, 3.4, 0], [-0.5, 3.4, 0]);
    b.quad(m, [0.5, 2.7, 1.5], [-0.5, 2.7, 1.5], [-0.5, 3.4, 0], [0.5, 3.4, 0]);
    b.quad(m, [-0.5, 2.45, 1.5], [0.5, 2.45, 1.5], [0.5, 2.7, 1.5], [-0.5, 2.7, 1.5]);
  });

const balcony = () =>
  module("balcony", (b) => {
    b.box(getMaterial("trim"), 0, 0, 0.6, 2.4, 0.16, 1.2, 0xb9b4aa, { bottom: true });
    b.box(getMaterial("metal"), 0, 0.16, 1.17, 2.4, 0.85, 0.05, 0x8ba0ac);
  });

const plant = () =>
  module("plant", (b) => {
    b.box(getMaterial("metal"), 0, 0.2, 0, 1.8, 1.1, 1.3, 0xb9bec0);
    b.box(getMaterial("trim"), 0, 0, 0, 1.5, 0.2, 1, 0x55585a);
    b.cylinder(getMaterial("trim"), 0, 1.3, 0, 0.45, 0.45, 0.14, 10, 0x2c3033);
  });

const waterTank = () =>
  module("tank", (b) => {
    const t = getMaterial("trim");
    for (const [x, z] of [[-0.8, -0.8], [0.8, -0.8], [0.8, 0.8], [-0.8, 0.8]]) b.box(t, x, 0, z, 0.14, 2, 0.14, 0x4a4540);
    b.cylinder(t, 0, 2, 0, 1.2, 1.2, 2.2, 10, 0x7a5a40);
    b.cylinder(t, 0, 4.2, 0, 1.35, 0.05, 0.9, 10, 0x4b443e, { cap: false });
  });

const mast = () =>
  module("mast", (b) => {
    b.cylinder(getMaterial("metal"), 0, 0, 0, 0.16, 0.05, 8, 6, 0xb8bcbe);
    for (const y of [2.5, 4.5, 6]) b.box(getMaterial("metal"), 0, y, 0, 3 / y, 0.08, 0.08, 0xb8bcbe);
    b.box(getMaterial("glow"), 0, 8, 0, 0.26, 0.26, 0.26, 0xff3b30);
  });

/** Unit gable roof: ridge along x, spans 1 x 1, rises 1. Scaled per building. */
const roofSlope = (material) =>
  module(`roof:${material}`, (b) => {
    const m = getMaterial(material);
    b.quad(m, [-0.5, 0, 0.5], [0.5, 0, 0.5], [0.5, 1, 0], [-0.5, 1, 0], [0, 0, 1, 1.4]);
    b.quad(m, [0.5, 0, -0.5], [-0.5, 0, -0.5], [-0.5, 1, 0], [0.5, 1, 0], [0, 0, 1, 1.4]);
  });

const gableEnd = () =>
  module("gable", (b) => {
    const m = getMaterial("trim");
    b.tri(m, [0.5, 0, 0.5], [0.5, 0, -0.5], [0.5, 1, 0], [0, 0, 1, 0, 0.5, 1]);
    b.tri(m, [-0.5, 0, -0.5], [-0.5, 0, 0.5], [-0.5, 1, 0], [0, 0, 1, 0, 0.5, 1]);
  });

/** One sawtooth roof bay: glazed face to +z, metal slope behind. */
const sawtooth = () =>
  module("sawtooth", (b) => {
    b.quad(getMaterial("facade:mill"), [-0.5, 0, 0.5], [0.5, 0, 0.5], [0.5, 1, 0.5], [-0.5, 1, 0.5], [0, 0.03, 1, 0.22]);
    b.quad(getMaterial("corrugated"), [0.5, 0, -0.5], [-0.5, 0, -0.5], [-0.5, 1, 0.5], [0.5, 1, 0.5], [0, 0, 1.5, 0.6]);
    const t = getMaterial("trim");
    b.tri(t, [0.5, 0, 0.5], [0.5, 0, -0.5], [0.5, 1, 0.5], [0, 0, 1, 0, 0, 1], 0x8f6656);
    b.tri(t, [-0.5, 0, -0.5], [-0.5, 0, 0.5], [-0.5, 1, 0.5], [0, 0, 1, 0, 1, 1], 0x8f6656);
  });

const panel = () =>
  module("panel", (b) => b.quad(getMaterial("corrugated"), [-0.5, 0, 0], [0.5, 0, 0], [0.5, 1, 0], [-0.5, 1, 0], [0, 0, 0.5, 0.75]), { castShadow: false });

/** Assembles one building in its own frame (front faces +z, origin at ground centre). */
class Assembler {
  constructor(batch, item, x, y, z, yaw, detail) {
    Object.assign(this, { batch, item, x, y, z, yaw, detail });
    /** While true, everything placed is too small to draw from far away. */
    this.small = false;
    this.c = Math.cos(yaw);
    this.s = Math.sin(yaw);
  }

  put(parts, x, y, z, yaw = 0, sx = 1, sy = 1, sz = 1, color = null) {
    this.batch.add(this.item, parts, this.x + this.c * x + this.s * z, this.y + y, this.z - this.s * x + this.c * z, this.yaw + yaw, sx, sy, sz, color ?? 0xffffff, this.small);
  }

  /** The mass behind a ring of wall panels. */
  solid(w, d, y, h, cx = 0, cz = 0) {
    this.batch.solid(this.item, this.x + this.c * cx + this.s * cz, this.y + y, this.z - this.s * cx + this.c * cz, w, h, d, this.yaw);
  }

  /** Places small things: dropped in the distance. */
  fine(draw) {
    this.small = true;
    draw();
    this.small = false;
  }

  box(material, x, y, z, w, h, d, color, shadow = true) {
    this.put(unit(material, shadow), x, y, z, 0, w, h, d, color);
  }

  /** Calls visit(side, x, z, yaw) for `n` evenly spaced bays on each face of a w x d block. */
  faces(w, d, nx, nz, visit, cx = 0, cz = 0, lift = 0) {
    for (let side = 0; side < 4; side++) {
      const n = side % 2 ? nz : nx;
      const run = side % 2 ? d : w;
      const out = (side % 2 ? w : d) / 2 + lift;
      const yaw = (side * Math.PI) / 2;
      for (let i = 0; i < n; i++) {
        const along = ((i + 0.5) / n - 0.5) * run;
        visit(side, cx + Math.cos(yaw) * along + Math.sin(yaw) * out, cz - Math.sin(yaw) * along + Math.cos(yaw) * out, yaw, i);
      }
    }
  }

  storeys(style, nx, nz, y, floors, tint, rng, cx = 0, cz = 0) {
    const { bay, floor } = FACADES[style];
    for (let f = 0; f < floors; f++) {
      this.faces(nx * bay, nz * bay, nx, nz, (_s, x, z, yaw) => {
        this.put(wallBay(style, Math.floor(rng() * 16)), x, y + f * floor, z, yaw, 1, 1, 1, tint);
      }, cx, cz);
    }
    this.solid(nx * bay, nz * bay, y, floors * floor, cx, cz);
    return y + floors * floor;
  }

  /** Horizontal band around a block: ledges, cornices and parapets. */
  band(w, d, y, h, proud, color, cx = 0, cz = 0) {
    for (const s of [-1, 1]) {
      this.box("trim", cx, y, cz + (s * d) / 2, w + proud * 2, h, proud * 2, color, false);
      this.box("trim", cx + (s * w) / 2, y, cz, proud * 2, h, d, color, false);
    }
  }

  corners(w, d, y, h, size, color, cx = 0, cz = 0) {
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) this.box("trim", cx + (sx * w) / 2, y, cz + (sz * d) / 2, size, h, size, color, false);
  }

  flatRoof(w, d, y, color, parapet = 0.9, cx = 0, cz = 0) {
    this.box("trim", cx, y - 0.3, cz, w, 0.32, d, 0x6d6c68);
    this.band(w, d, y - 0.25, parapet + 0.25, 0.16, color, cx, cz);
  }

  /** Lit tube round the top of a block, and down its corners when `drop` is more than nothing. */
  neon(w, d, y, color, drop = 0) {
    const out = 0.3;
    for (const s of [-1, 1]) {
      this.box("neon", 0, y, s * (d / 2 + out), w + out * 2, 0.16, 0.12, color, false);
      this.box("neon", s * (w / 2 + out), y, 0, 0.12, 0.16, d + out * 2, color, false);
      if (drop) for (const t of [-1, 1]) this.box("neon", s * (w / 2 + out), y - drop, t * (d / 2 + out), 0.14, drop, 0.14, color, false);
    }
  }

  foundation(w, d, color = 0x7d7b76) {
    this.box("trim", 0, -3, 0, w + 0.3, 3.15, d + 0.3, color, false);
  }

  ground(style, w, d, rng, pier) {
    const { bay, height } = FRONTS[style];
    const nx = Math.max(1, Math.round(w / bay));
    const nz = Math.max(1, Math.round(d / bay));
    const canopy = pick(rng, AWNINGS);
    this.faces(w - 0.5, d - 0.5, nx, nz, (side, x, z, yaw, i) => {
      const run = side % 2 ? (d - 0.5) / nz : (w - 0.5) / nx;
      this.put(frontBay(style, Math.floor(rng() * 4)), x, 0, z, yaw, run / bay, 1, 1);
      if (this.detail && style === "shop" && (i + side) % 2 === 0) this.fine(() => this.put(awning(), x, 0, z, yaw, run * 0.86, 1, 1, canopy));
    });
    this.solid(w - 0.5, d - 0.5, 0, height);
    this.corners(w - 0.4, d - 0.4, 0, height, 0.6, pier);
    this.band(w, d, height - 0.25, 0.5, 0.14, pier);
    return height;
  }

  rooftop(w, d, y, rng, { tank = false, tall = false } = {}) {
    const px = (rng() - 0.5) * w * 0.3;
    this.box("trim", px, y, -d * 0.18, w * 0.32, 2.6, d * 0.3, 0x8b8d8c);
    if (tall) this.put(mast(), px, y + 2.6, -d * 0.18);
    if (!this.detail) return;
    this.fine(() => {
      this.put(plant(), -w * 0.26, y, d * 0.24, rng() * 0.2);
      this.put(plant(), w * 0.22, y, d * 0.24, Math.PI / 2);
    });
    if (tank) this.put(waterTank(), w * 0.3, y, -d * 0.26);
  }

  gable(material, w, d, y, rise, over, color, edge) {
    const grow = 1 + (over * 2) / d;
    this.put(roofSlope(material), 0, y - (grow - 1) * rise, 0, 0, w + over * 2, rise * grow, d * grow, color);
    this.put(roofSlope("trim"), 0, y - (grow - 1) * rise - 0.14, 0, 0, w + over * 2, rise * grow, d * grow, edge);
  }
}

const snap = (size, bay) => Math.max(2, Math.floor(size / bay + 0.15));

function metro(a, w, h, d, tint, rng) {
  const low = h < 17;
  const style = low ? pick(rng, ["brick", "stone", "ribbon"]) : pick(rng, ["curtain", "curtain", "ribbon", "stone"]);
  const { bay, floor } = FACADES[style];
  let nx = snap(w, bay);
  let nz = snap(d, bay);
  const W = nx * bay;
  const D = nz * bay;
  const stone = pick(rng, [0xc9bfae, 0xbab5aa, 0x9a9c9c]);
  a.foundation(W, D);
  // Taken from the place, not the shared dice, so adding neon does not reshuffle the city.
  const roll = Math.abs(Math.sin(a.x * 12.9898 + a.z * 78.233) * 43758.5453) % 1;
  const tube = a.neonOn && roll < 0.75 ? NEON[Math.floor(roll * 97) % NEON.length] : null;
  let y = a.ground(low || rng() > 0.4 ? "shop" : "lobby", W, D, rng, stone);
  if (low) {
    const floors = Math.max(1, Math.round((h - y) / floor));
    const top = a.storeys(style, nx, nz, y, floors, tint, rng);
    a.corners(W, D, y, top - y, 0.4, stone);
    a.flatRoof(W, D, top, stone);
    a.rooftop(W, D, top, rng, { tank: rng() > 0.5 });
    if (tube) a.neon(W, D, top + 0.55, tube);
    return { w: W, d: D, h: top };
  }
  const podium = h > 30 ? 2 : 1;
  y = a.storeys(style, nx, nz, y, podium, tint, rng);
  a.flatRoof(W, D, y, stone, 1);
  // The tower steps in by whole bays, so its windows still line up with the podium.
  let floors = Math.max(3, Math.round((h - y) / floor));
  const tiers = h > 28 && nx > 4 && nz > 4 && rng() > 0.35 ? 2 : 1;
  let top = y;
  for (let t = 0; t < tiers; t++) {
    nx = Math.max(2, nx - 2);
    nz = Math.max(2, nz - 2);
    const n = t === tiers - 1 ? floors : Math.round(floors * 0.65);
    floors -= n;
    const base = top;
    top = a.storeys(style, nx, nz, base, n, tint, rng);
    a.corners(nx * bay, nz * bay, base, top - base, 0.34, stone);
    if (a.detail) {
      a.fine(() => {
        for (let f = 4; f < n; f += 4) a.band(nx * bay, nz * bay, base + f * floor - 0.12, 0.24, 0.12, stone);
        if (style === "stone") for (let f = 1; f < n; f++) a.put(balcony(), 0, base + f * floor, (nz * bay) / 2);
      });
    }
    a.flatRoof(nx * bay, nz * bay, top, stone, 1);
  }
  a.rooftop(nx * bay, nz * bay, top, rng, { tall: h > 26 });
  if (tube) {
    a.neon(W, D, FRONTS.shop.height + 0.1, tube);
    a.neon(nx * bay, nz * bay, top + 0.6, tube, Math.min(14, top - y));
  }
  return { w: W, d: D, h: top };
}

function quarter(a, w, h, d, tint, rng) {
  const style = pick(rng, ["brick", "render", "stone"]);
  const { bay, floor } = FACADES[style];
  const nx = snap(w, bay);
  const nz = snap(d, bay);
  const W = nx * bay;
  const D = nz * bay;
  a.foundation(W, D, 0x857a6c);
  const y = a.ground("shop", W, D, rng, 0xb8a78c);
  const top = a.storeys(style, nx, nz, y, Math.max(1, Math.round((h - y) / floor)), tint, rng);
  a.corners(W, D, y, top - y, 0.36, 0xcbb898);
  a.band(W, D, top - 0.2, 0.35, 0.24, 0xcbb898);
  if (a.detail) a.faces(W, D, nx, nz, (side, x, z, yaw, i) => side % 2 === 0 && i % 3 === 1 && a.fine(() => a.put(balcony(), x, y + floor, z, yaw, 0.8)));
  const rise = Math.min(4, D * 0.3);
  a.put(gableEnd(), 0, top, 0, 0, W, rise, D, tint);
  a.gable("tiles", W, D, top, rise, 0.4, pick(rng, [0xc8745a, 0xb5654c, 0xa8705c]), 0x5a4636);
  a.box("trim", W * 0.28, top, -D * 0.12, 0.9, rise + 1, 0.8, 0x9a6552);
  return { w: W, d: D, h: top + rise * 0.6 };
}

function warehouse(a, w, h, d, tint, rng) {
  const bay = 5;
  const nx = snap(w, bay);
  const nz = snap(d, bay);
  const W = nx * bay;
  const D = nz * bay;
  const eave = Math.max(5.4, h * 0.8);
  const rise = Math.min(2.6, D * 0.13);
  a.foundation(W, D, 0x85817a);
  a.faces(W, D, nx, nz, (side, x, z, yaw) => {
    a.put(panel(), x, 0, z, yaw, bay, eave, 1, tint);
    if (side === 0) {
      a.put(frontBay("loading", Math.floor(rng() * 4)), x, 0, z + 0.12, yaw);
      if (a.detail) {
        a.box("corrugated", x, 5, z + 0.9, 4.4, 0.12, 1.7, 0x6d7678);
        a.box("glow", x, 5.3, z + 0.2, 0.7, 0.18, 0.14, 0xffb765, false);
      }
    }
  });
  a.solid(W, D, 0, eave);
  a.corners(W, D, 0, eave, 0.3, 0x4a4f52);
  a.band(W, D, 0, 0.9, 0.08, 0x8f8b83);
  a.put(gableEnd(), 0, eave, 0, 0, W, rise, D, 0x8a9093);
  a.gable("corrugated", W, D, eave, rise, 0.35, 0x9aa0a2, 0x4d5254);
  return { w: W, d: D, h: eave + rise * 0.6 };
}

function factory(a, w, h, d, tint, rng) {
  const { bay, floor } = FACADES.mill;
  const nx = snap(w, bay);
  const nz = snap(d, bay);
  const W = nx * bay;
  const D = nz * bay;
  a.foundation(W, D);
  const top = a.storeys("mill", nx, nz, 0, Math.max(1, Math.round((h - 2.5) / floor)), tint, rng);
  a.corners(W, D, 0, top, 0.4, 0x8d8378);
  a.box("trim", 0, top - 0.3, 0, W, 0.32, D, 0x6a6864);
  a.band(W, D, top - 0.25, 0.4, 0.16, 0x8d8378);
  for (let i = 0; i < nz; i++) a.put(sawtooth(), 0, top, ((i + 0.5) / nz - 0.5) * D, 0, W, 2.2, bay, 0xd8d4cc);
  if (a.detail) {
    a.box("trim", W / 2 - 1.2, 0, -D / 2 + 1.2, 1.6, top + 8, 1.6, 0x9a6552);
    a.box("glow", W / 2 - 1.2, top + 8, -D / 2 + 1.2, 0.24, 0.24, 0.24, 0xff3b30, false);
  }
  return { w: W, d: D, h: top + 1 };
}

function desert(a, w, h, d, tint, rng) {
  const { bay, floor } = FACADES.adobe;
  const nx = snap(w, bay);
  const nz = snap(d, bay);
  const W = nx * bay;
  const D = nz * bay;
  const wall = hex(tint).clone().multiply(hex(0xdcb790));
  a.foundation(W, D, 0xa8845e);
  const main = a.storeys("adobe", nx, nz, 0, 1, tint, rng);
  a.flatRoof(W, D, main, wall, 0.6);
  a.corners(W, D, 0, main * 0.85, 0.7, wall);
  let top = main;
  if (h > 5.5) {
    const ux = Math.max(1, nx - 1);
    const uz = Math.max(1, nz - 1);
    const cx = ((nx - ux) * bay * (rng() > 0.5 ? 1 : -1)) / 2;
    const cz = (-(nz - uz) * bay) / 2;
    top = a.storeys("adobe", ux, uz, main, 1, tint, rng, cx, cz);
    a.flatRoof(ux * bay, uz * bay, top, wall, 0.5, cx, cz);
  }
  if (a.detail) {
    a.faces(W, D, nx * 2, 0, (side, x, z) => side === 0 && a.box("trim", x, main - 0.5, z + 0.25, 0.18, 0.18, 0.7, 0x5f4128, false));
    a.put(awning(), W * 0.22, -0.4, D / 2, 0, 3, 1, 1.4, pick(rng, AWNINGS));
    a.box("trim", -W * 0.15, 0, D / 2 + 0.03, 1.2, 2.3, 0.12, 0x3f6a6a, false);
  }
  return { w: W, d: D, h: top };
}

function house(a, w, h, d, tint, rng, alpine) {
  const { bay, floor } = FACADES.render;
  const nx = snap(w, bay);
  const nz = snap(d, bay);
  const W = nx * bay;
  const D = nz * bay;
  a.foundation(W, D, 0x8d877c);
  let y = a.storeys("render", nx, nz, 0.15, 1, tint, rng);
  if (h > 5.5) y = a.storeys(alpine ? "timber" : "render", nx, nz, y, 1, alpine ? 0xffffff : tint, rng);
  a.corners(W, D, 0, y, 0.26, alpine ? 0x5a3a22 : 0xd8d0c0);
  const rise = (D / 2) * (alpine ? 1 : 0.75);
  a.put(gableEnd(), 0, y, 0, 0, W, rise, D, alpine ? 0x8a5f3c : tint);
  if (alpine) a.gable("trim", W, D, y + 0.12, rise, 0.9, 0xf4f8fc, 0x4a3526);
  else a.gable("tiles", W, D, y + 0.05, rise, 0.5, pick(rng, [0xc8745a, 0xa8705c, 0x8f8a88]), 0x5a4636);
  a.box("trim", W * 0.27, y, -D * 0.12, 0.8, rise + 0.9, 0.7, alpine ? 0x8b857c : 0x9a6552);
  if (a.detail) {
    a.box("trim", 0, 0.1, D / 2 + 0.04, 1.2, 2.2, 0.14, alpine ? 0x7a2f28 : 0x3f5f55, false);
    a.box("glow", 0.95, 2, D / 2 + 0.1, 0.2, 0.28, 0.18, 0xffcf8a, false);
    a.box("trim", 0, 0, D / 2 + 0.6, 1.7, 0.26, 1, 0x8d877c, false);
    if (alpine && h > 5.5) a.faces(W, D, Math.max(1, nx - 1), 0, (side, x, z, yaw) => side === 0 && a.put(balcony(), x, 0.15 + floor, z, yaw, 1.05, 1, 1, 0xa08060));
  }
  return { w: W, d: D, h: y + rise * 0.5 };
}

/** District-wide builder: every building is one item of the batch. `add` returns the real (bay-snapped) size for collision and lighting. */
export class ModularDistrict {
  constructor(theme, detail, batch) {
    this.family = THEMES[theme] || "metro";
    this.detail = detail;
    this.neon = theme === "coastal_metro" || theme === "port";
    this.batch = batch;
  }

  add(lot, y, rng) {
    const item = this.batch.item(lot.x, lot.z, lot.yaw || 0);
    const a = new Assembler(this.batch, item, lot.x, y, lot.z, lot.yaw || 0, this.detail);
    a.neonOn = this.neon;
    const color = pick(rng, PALETTES[this.family]);
    const tint = wallTint(color);
    const { w, h, d } = lot;
    let size;
    if (this.family === "industrial") size = rng() < 0.6 ? warehouse(a, w, h, d, tint, rng) : factory(a, w, h, d, tint, rng);
    else if (this.family === "desert") size = desert(a, w, h, d, tint, rng);
    else if (this.family === "quarter") size = quarter(a, w, h, d, tint, rng);
    else if (this.family === "village" || this.family === "alpine") size = house(a, w, h, d, tint, rng, this.family === "alpine");
    else size = metro(a, w, h, d, tint, rng);
    return { ...size, x: lot.x, z: lot.z, y, yaw: lot.yaw || 0, color };
  }
}
