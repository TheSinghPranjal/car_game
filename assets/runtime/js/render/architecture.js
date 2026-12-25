import * as THREE from "three";
import { MeshBatch, hex } from "./geo.js";
import { FACADES, FRONTS, getMaterial, signUv, surfaceEnv } from "./surfaces.js";

const THEMES = {
  neon_bay: "metro",
  coastal_metro: "metro",
  industrial_district: "industrial",
  industrial: "industrial",
  midnight_port: "industrial",
  port: "industrial",
  green_hills: "village",
  countryside: "village",
  old_quarter: "village",
  frost_peak: "alpine",
  alpine: "alpine",
  dust_valley: "desert",
  desert: "desert",
  redstone_canyon: "desert",
  canyon: "desert",
  crown_heights: "metro",
  crown: "metro",
  palm_coast: "metro",
  palm: "metro",
};

const PALETTES = {
  metro: [0x9fb4c4, 0xb9b2a6, 0x8d9ba8, 0xc9c0b0, 0x7f98a0, 0xa9a4a0],
  industrial: [0x8a939a, 0x6f8088, 0x9a8f7c, 0x7b8a7e, 0xa28a74, 0x8a8480],
  village: [0xe8dcc4, 0xd8c8ac, 0xe6e2d8, 0xd9c0a0],
  alpine: [0xd8c0a0, 0xc8a888, 0xe0d4c0],
  desert: [0xd8b088, 0xc89c74, 0xe0c4a0, 0xcaa58a],
};

export function buildingColor(theme, rng = Math.random) {
  const palette = PALETTES[THEMES[theme] || "metro"];
  return palette[Math.floor(rng() * palette.length)];
}

/** Facade textures already carry their own shade, so a wall colour becomes a light tint of the same hue. */
function wallTint(color) {
  const hsl = {};
  hex(color).getHSL(hsl, THREE.SRGBColorSpace);
  return new THREE.Color().setHSL(hsl.h, hsl.s * 0.55, Math.max(0.74, Math.min(0.95, hsl.l + 0.22)), THREE.SRGBColorSpace);
}

const pick = (rng, list) => list[Math.floor(rng() * list.length)];

/** Footprint polygon, listed so that each edge faces outward. */
function footprint(w, d, chamfer = 0, cx = 0, cz = 0) {
  const x = w / 2;
  const z = d / 2;
  const c = Math.min(chamfer, x * 0.6, z * 0.6);
  const pts = c
    ? [[-x + c, z], [x - c, z], [x, z - c], [x, -z + c], [x - c, -z], [-x + c, -z], [-x, -z + c], [-x, z - c]]
    : [[-x, z], [x, z], [x, -z], [-x, -z]];
  return pts.map(([px, pz]) => [px + cx, pz + cz]);
}

function grow(poly, amount) {
  let cx = 0;
  let cz = 0;
  for (const [x, z] of poly) {
    cx += x / poly.length;
    cz += z / poly.length;
  }
  const hx = Math.max(...poly.map(([x]) => Math.abs(x - cx)));
  const hz = Math.max(...poly.map(([, z]) => Math.abs(z - cz)));
  return poly.map(([x, z]) => [cx + (x - cx) * ((hx + amount) / hx), cz + (z - cz) * ((hz + amount) / hz)]);
}

function edges(poly) {
  return poly.map((a, i) => {
    const b = poly[(i + 1) % poly.length];
    return { a, b, length: Math.hypot(b[0] - a[0], b[1] - a[1]) };
  });
}

/** Walls whose UVs always span whole windows and storeys, starting at a random room. */
function facade(batch, env, style, poly, y0, y1, tint, rng) {
  const { bay, floor } = FACADES[style];
  const material = getMaterial(`facade:${style}`, env);
  const floors = Math.max(1, Math.round((y1 - y0) / floor));
  const v = Math.floor(rng() * 8) / 4;
  for (const { a, b, length } of edges(poly)) {
    const bays = Math.max(1, Math.round(length / bay));
    const u = Math.floor(rng() * 8) / 4;
    batch.quad(material, [a[0], y0, a[1]], [b[0], y0, b[1]], [b[0], y1, b[1]], [a[0], y1, a[1]], [u, v, u + bays / 4, v + floors / 4], tint);
  }
}

function front(batch, env, style, poly, y0, y1, rng, only = null) {
  const material = getMaterial(`front:${style}`, env);
  edges(poly).forEach(({ a, b, length }, i) => {
    if (only && !only.includes(i)) return;
    const bays = Math.max(1, Math.round(length / FRONTS[style].bay));
    const u = Math.floor(rng() * 4) / 4;
    batch.quad(material, [a[0], y0, a[1]], [b[0], y0, b[1]], [b[0], y1, b[1]], [a[0], y1, a[1]], [u, 0, u + bays / 4, 1]);
  });
}

function plainWalls(batch, material, poly, y0, y1, color, scale = 4) {
  for (const { a, b, length } of edges(poly)) {
    batch.quad(material, [a[0], y0, a[1]], [b[0], y0, b[1]], [b[0], y1, b[1]], [a[0], y1, a[1]], [0, y0 / scale, length / scale, y1 / scale], color);
  }
}

function slab(batch, material, poly, y, color) {
  const cx = poly.reduce((s, p) => s + p[0], 0) / poly.length;
  const cz = poly.reduce((s, p) => s + p[1], 0) / poly.length;
  for (const { a, b } of edges(poly)) {
    batch.tri(material, [a[0], y, a[1]], [b[0], y, b[1]], [cx, y, cz], [a[0] / 4, a[1] / 4, b[0] / 4, b[1] / 4, cx / 4, cz / 4], color);
  }
}

/** Solid collar around a footprint: cornices, ledges, parapets and plinths. */
function collar(batch, material, poly, outward, inward, y0, y1, color) {
  const outer = grow(poly, outward);
  const inner = grow(poly, -inward);
  plainWalls(batch, material, outer, y0, y1, color);
  const o = edges(outer);
  const i = edges(inner);
  o.forEach(({ a, b, length }, k) => {
    const { a: c, b: d } = i[k];
    const uv = [0, 0, length / 4, 0.1];
    batch.quad(material, [a[0], y1, a[1]], [b[0], y1, b[1]], [d[0], y1, d[1]], [c[0], y1, c[1]], uv, color);
    batch.quad(material, [b[0], y0, b[1]], [a[0], y0, a[1]], [c[0], y0, c[1]], [d[0], y0, d[1]], uv, color);
    batch.quad(material, [d[0], y0, d[1]], [c[0], y0, c[1]], [c[0], y1, c[1]], [d[0], y1, d[1]], uv, color);
  });
}

function flatRoof(batch, env, poly, y, wallColor, parapet = 0.9) {
  const trim = getMaterial("trim", env);
  slab(batch, trim, poly, y, 0x6d6c68);
  collar(batch, trim, poly, 0.12, 0.28, y - 0.35, y + parapet, wallColor);
}

function rooftopUnit(batch, env, x, y, z, w, d, rng) {
  const metal = getMaterial("metal", env);
  const trim = getMaterial("trim", env);
  const h = 0.9 + rng() * 0.5;
  batch.box(trim, x, y, z, w * 0.9, 0.18, d * 0.9, 0x55585a);
  batch.box(metal, x, y + 0.18, z, w, h, d, 0xb9bec0);
  batch.box(trim, x, y + 0.35, z + d / 2 + 0.01, w * 0.82, h * 0.6, 0.04, 0x33383b);
  batch.cylinder(trim, x, y + 0.18 + h, z, Math.min(w, d) * 0.36, Math.min(w, d) * 0.36, 0.14, 10, 0x2c3033);
}

function roofClutter(batch, env, w, d, y, rng, { tall = false, tank = false } = {}) {
  const trim = getMaterial("trim", env);
  const metal = getMaterial("metal", env);
  const pw = w * (0.28 + rng() * 0.12);
  const pd = d * (0.28 + rng() * 0.12);
  const px = (rng() - 0.5) * w * 0.25;
  const pz = -d * 0.18;
  const ph = 2.4 + rng() * 1.2;
  batch.box(trim, px, y, pz, pw, ph, pd, 0x8b8d8c);
  batch.box(trim, px, y + ph, pz, pw + 0.3, 0.15, pd + 0.3, 0x5c5f60);
  for (let k = 0; k < 4; k++) batch.box(trim, px, y + 0.6 + k * 0.4, pz + pd / 2 + 0.02, pw * 0.6, 0.2, 0.05, 0x3c4143);

  const units = 2 + Math.floor(rng() * 2);
  for (let k = 0; k < units; k++) {
    const ux = -w * 0.32 + (k * w * 0.64) / Math.max(1, units - 1);
    rooftopUnit(batch, env, ux, y, d * 0.24, 1.5 + rng() * 0.6, 1.3, rng);
  }
  batch.beam(metal, [px, y + 0.7, pz + pd / 2], [px, y + 0.7, d * 0.2], 0.5, 0xa5abad, 0.4);
  for (let k = 0; k < 3; k++) {
    const vx = w * (0.18 + 0.08 * k);
    batch.cylinder(metal, vx, y, -d * 0.36, 0.12, 0.12, 0.9 + rng() * 0.6, 6, 0x9aa0a2);
  }
  if (tank) {
    const tx = -w * 0.28;
    const tz = -d * 0.26;
    for (const [lx, lz] of [[-0.8, -0.8], [0.8, -0.8], [0.8, 0.8], [-0.8, 0.8]]) {
      batch.beam(trim, [tx + lx, y, tz + lz], [tx + lx * 0.8, y + 2, tz + lz * 0.8], 0.14, 0x4a4540);
    }
    batch.cylinder(trim, tx, y + 2, tz, 1.25, 1.2, 2.3, 10, 0x7a5a40);
    batch.cylinder(trim, tx, y + 4.3, tz, 1.4, 0.05, 0.9, 10, 0x4b443e, { cap: false });
  }
  if (tall) {
    const mh = 5 + rng() * 5;
    const top = y + ph;
    batch.cylinder(metal, px, top, pz, 0.16, 0.05, mh, 6, 0xb8bcbe);
    for (let k = 1; k < 4; k++) batch.beam(metal, [px - 0.7 / k, top + (mh * k) / 4, pz], [px + 0.7 / k, top + (mh * k) / 4, pz], 0.06, 0xb8bcbe);
    batch.box(getMaterial("glow", env), px, top + mh, pz, 0.24, 0.24, 0.24, 0xff3b30);
  }
}

function groundFloor(batch, env, w, d, height, rng, { style, pier, accent, plain }) {
  const trim = getMaterial("trim", env);
  const inner = footprint(w - 1, d - 1);
  front(batch, env, style, inner, 0, height, rng);
  if (plain) return;
  // Piers stand proud of the glazing so the entrance level is really recessed.
  for (const { a, b, length } of edges(footprint(w - 0.5, d - 0.5))) {
    const n = Math.max(1, Math.round(length / FRONTS[style].bay));
    for (let k = 0; k < n; k++) {
      const t = k / n;
      batch.box(trim, a[0] + (b[0] - a[0]) * t, 0, a[1] + (b[1] - a[1]) * t, 0.5, height, 0.5, pier);
    }
  }
  const glow = getMaterial("glow", env);
  batch.box(trim, 0, height - 0.45, d / 2 + 0.55, Math.min(w * 0.55, 6), 0.22, 1.7, 0x3b4146, { bottom: true });
  batch.box(glow, 0, height - 0.41, d / 2 + 1.41, Math.min(w * 0.55, 6) * 0.96, 0.12, 0.04, accent);
}

function foundation(batch, env, w, d, color = 0x77736b) {
  plainWalls(batch, getMaterial("trim", env), footprint(w + 0.2, d + 0.2), -3, 0.12, color);
  slab(batch, getMaterial("trim", env), footprint(w + 0.2, d + 0.2), 0.12, color);
}

function streetAwning(batch, env, w, d, accent) {
  const trim = getMaterial("trim", env);
  const aw = Math.min(w * 0.72, 7.5);
  batch.box(trim, 0, 3.15, d / 2 + 0.85, aw, 0.08, 1.5, accent ?? 0x8a3b32, { bottom: true });
  batch.box(trim, -aw / 2 + 0.08, 2.2, d / 2 + 1.45, 0.08, 0.95, 0.08, 0x3a4148);
  batch.box(trim, aw / 2 - 0.08, 2.2, d / 2 + 1.45, 0.08, 0.95, 0.08, 0x3a4148);
  batch.box(trim, 0, 0, d / 2 + 0.7, 1.6, 0.16, 1.1, 0x8d877c);
}

function metro(batch, env, w, h, d, tint, accent, rng, detail) {
  const trim = getMaterial("trim", env);
  const plain = !detail;
  foundation(batch, env, w, d, 0x7d7b76);
  const ground = 4.2;
  if (h < 17) {
    const style = pick(rng, ["brick", "stone", "ribbon"]);
    const floors = Math.max(1, Math.round((h - ground) / FACADES[style].floor));
    const top = ground + floors * FACADES[style].floor;
    const poly = footprint(w, d);
    const stone = style === "brick" ? 0xc9bfae : 0xbab5aa;
    groundFloor(batch, env, w, d, ground, rng, { style: "shop", pier: 0x8f8a80, accent, plain });
    if (!plain) streetAwning(batch, env, w, d, accent);
    collar(batch, trim, poly, 0.14, 0.6, ground - 0.25, ground + 0.3, stone);
    facade(batch, env, style, poly, ground, top, tint, rng);
    if (!plain) {
      for (const { a, b, length } of edges(poly).filter((_, i) => i % 2 === 0)) {
        const bays = Math.max(1, Math.round(length / FACADES[style].bay));
        for (let k = 0; k <= bays; k += 2) {
          const t = Math.min(0.985, Math.max(0.015, k / bays));
          batch.box(trim, a[0] + (b[0] - a[0]) * t, ground, a[1], 0.45, top - ground, 0.36, stone);
        }
      }
      collar(batch, trim, poly, 0.42, 0, top - 0.5, top - 0.15, stone);
    }
    flatRoof(batch, env, poly, top, stone);
    if (!plain) roofClutter(batch, env, w, d, top, rng, { tank: rng() > 0.5 });
    return;
  }

  const glassy = rng() < 0.65;
  const style = glassy ? pick(rng, ["curtain", "curtain", "ribbon"]) : "stone";
  const info = FACADES[style];
  const podium = ground + FACADES.stone.floor * (h > 30 ? 2 : 1);
  const base = footprint(w, d);
  const baseTrim = glassy ? 0x9a9c9c : 0xb8b2a6;
  groundFloor(batch, env, w, d, ground, rng, { style: rng() > 0.4 ? "lobby" : "shop", pier: baseTrim, accent, plain });
  if (!plain) streetAwning(batch, env, w, d, accent);
  collar(batch, trim, base, 0.12, 0.6, ground - 0.2, ground + 0.25, baseTrim);
  facade(batch, env, glassy ? "ribbon" : "stone", base, ground, podium, tint, rng);
  flatRoof(batch, env, base, podium, baseTrim, 1);

  const inset = 0.78 + rng() * 0.1;
  const tw = w * inset;
  const td = d * inset;
  const chamfer = glassy && rng() > 0.55 ? Math.min(tw, td) * 0.2 : 0;
  const tower = footprint(tw, td, chamfer);
  const floors = Math.max(3, Math.round((h - podium) / info.floor));
  const top = podium + floors * info.floor;
  const stepped = h > 28 && rng() > 0.35;
  const shoulder = stepped ? podium + Math.floor(floors * (0.62 + rng() * 0.18)) * info.floor : top;
  facade(batch, env, style, tower, podium, shoulder, tint, rng);
  if (stepped) {
    flatRoof(batch, env, tower, shoulder, baseTrim, 0.8);
    const crown = footprint(tw * 0.76, td * 0.76, chamfer * 0.76);
    facade(batch, env, style, crown, shoulder, top, tint, rng);
    flatRoof(batch, env, crown, top, baseTrim, 1.1);
  } else {
    flatRoof(batch, env, tower, top, baseTrim, 1.1);
  }
  if (plain) return;

  const metal = getMaterial("metal", env);
  if (glassy && !chamfer && rng() > 0.4) {
    // Blade fins on the street and rear faces break up the flat curtain wall.
    const bays = Math.max(2, Math.round(tw / info.bay));
    for (let k = 0; k <= bays; k++) {
      const x = -tw / 2 + (tw * k) / bays;
      for (const s of [-1, 1]) batch.box(metal, x, podium + 0.8, (s * td) / 2, 0.14, shoulder - podium - 0.8, 0.7, 0xaab4ba);
    }
  } else {
    const every = glassy ? 5 : 4;
    for (let k = every; podium + k * info.floor < shoulder - 1; k += every) {
      const y = podium + k * info.floor;
      collar(batch, trim, tower, 0.2, 0, y - 0.15, y + 0.15, baseTrim);
    }
    if (!glassy) {
      // Balcony stacks on the residential towers.
      const bw = Math.min(3.4, tw * 0.4);
      for (let k = 1; podium + (k + 0.9) * info.floor < shoulder; k++) {
        const y = podium + k * info.floor;
        batch.box(trim, 0, y, td / 2 + 0.65, bw, 0.16, 1.3, 0xb9b4aa, { bottom: true });
        batch.box(metal, 0, y + 0.16, td / 2 + 1.27, bw, 0.9, 0.05, 0x8ba0ac);
      }
    }
  }
  const crownScale = stepped ? 0.76 : 1;
  roofClutter(batch, env, tw * crownScale * 0.9, td * crownScale * 0.9, top, rng, { tall: h > 24 });
}

/** Pitched roof with its ridge along local x. */
function gableRoof(batch, env, material, w, d, y, rise, over, thick, color, edgeColor) {
  const X = w / 2 + over;
  const Z = d / 2 + over;
  const ye = y - (over * rise) / (d / 2);
  const yr = y + rise;
  const slope = Math.hypot(Z, yr - ye);
  const uv = [0, 0, (X * 2) / 4, slope / 4];
  const trim = getMaterial("trim", env);
  const t = thick;
  batch.quad(material, [-X, ye + t, Z], [X, ye + t, Z], [X, yr + t, 0], [-X, yr + t, 0], uv, color);
  batch.quad(material, [X, ye + t, -Z], [-X, ye + t, -Z], [-X, yr + t, 0], [X, yr + t, 0], uv, color);
  for (const s of [-1, 1]) {
    batch.quad(trim, [-X * s, ye, Z * s], [X * s, ye, Z * s], [X * s, ye + t, Z * s], [-X * s, ye + t, Z * s], [0, 0, 2, 0.1], edgeColor);
    batch.quad(trim, [X * s, ye, Z * s], [-X * s, ye, Z * s], [-X * s, yr, 0], [X * s, yr, 0], uv, edgeColor);
    batch.quad(trim, [X * s, ye, Z * s], [X * s, yr, 0], [X * s, yr + t, 0], [X * s, ye + t, Z * s], [0, 0, 2, 0.1], edgeColor);
    batch.quad(trim, [X * s, yr, 0], [X * s, ye, -Z * s], [X * s, ye + t, -Z * s], [X * s, yr + t, 0], [0, 0, 2, 0.1], edgeColor);
  }
}

function gableWalls(batch, material, w, d, y, rise, color, scale = 4) {
  for (const s of [-1, 1]) {
    const x = (s * w) / 2;
    batch.tri(material, [x, y, (s * d) / 2], [x, y, (-s * d) / 2], [x, y + rise, 0], [0, y / scale, d / scale, y / scale, d / 2 / scale, (y + rise) / scale], color);
  }
}

function warehouse(batch, env, w, h, d, tint, accent, rng, detail) {
  const trim = getMaterial("trim", env);
  const skin = getMaterial("corrugated", env);
  const eave = Math.max(5.2, h * 0.78);
  const rise = Math.max(1.1, Math.min(2.6, w * 0.13));
  const poly = footprint(w, d);
  foundation(batch, env, w, d, 0x85817a);
  plainWalls(batch, skin, poly, 0, eave, tint, 8);
  collar(batch, trim, poly, 0.1, 0, 0, 1, 0x8f8b83);
  batch.push(0, 0, 0, Math.PI / 2);
  gableWalls(batch, skin, d, w, eave, rise, tint, 8);
  gableRoof(batch, env, skin, d, w, eave, rise, 0.45, 0.14, 0x9aa0a2, 0x4d5254);
  if (detail) {
    for (let k = 0; k < 3; k++) {
      const x = d * (-0.3 + k * 0.3);
      batch.cylinder(getMaterial("metal", env), x, eave + rise, 0, 0.36, 0.36, 0.7, 8, 0xa9afb1);
      batch.cylinder(getMaterial("metal", env), x, eave + rise + 0.7, 0, 0.58, 0.3, 0.5, 8, 0xb8bdbf);
    }
  }
  batch.pop();

  // Dock face: roller doors as one textured strip, then real canopies and bumpers.
  const doors = Math.max(1, Math.floor((w - 1.2) / 5));
  const dw = doors * 5;
  const y1 = Math.min(5, eave - 0.3);
  const u = Math.floor(rng() * 4) / 4;
  batch.quad(getMaterial("front:loading", env), [-dw / 2, 0, d / 2 + 0.14], [dw / 2, 0, d / 2 + 0.14], [dw / 2, y1, d / 2 + 0.14], [-dw / 2, y1, d / 2 + 0.14], [u, 0, u + doors / 4, 1]);
  batch.box(trim, 0, y1, d / 2 + 0.1, dw + 0.3, 0.25, 0.3, 0x5a5e60);
  if (!detail) return;
  for (let k = 0; k < doors; k++) {
    const x = -dw / 2 + 2.5 + k * 5;
    batch.box(skin, x, y1 - 0.05, d / 2 + 0.95, 4.4, 0.12, 1.7, 0x6d7678, { bottom: true });
    for (const s of [-1, 1]) {
      batch.beam(trim, [x + s * 2, y1 - 0.05, d / 2 + 1.7], [x + s * 2, y1 + 1, d / 2 + 0.1], 0.07, 0x3c4042);
      batch.box(trim, x + s * 2.15, 0, d / 2 + 0.5, 0.3, 0.9, 0.35, 0x202224);
      batch.cylinder(trim, x + s * 2.4, 0, d / 2 + 2.2, 0.11, 0.11, 1.05, 6, 0xd9a520);
    }
    batch.box(getMaterial("glow", env), x, y1 + 0.35, d / 2 + 0.25, 0.7, 0.18, 0.14, 0xffb765);
  }
  for (const [x, z] of [[-w / 2 - 0.08, d / 2 - 0.4], [w / 2 + 0.08, d / 2 - 0.4], [-w / 2 - 0.08, -d / 2 + 0.4], [w / 2 + 0.08, -d / 2 + 0.4]]) {
    batch.box(trim, x, 0, z, 0.16, eave, 0.16, 0x4a4f52);
  }
  // Lean-to site office on one flank.
  const ow = 2.6;
  const side = rng() > 0.5 ? 1 : -1;
  const office = footprint(ow, Math.min(6, d * 0.6), 0, side * (w / 2 + ow / 2), 0);
  facade(batch, env, "brick", office, 0, 3.4, 0xe0dcd4, rng);
  flatRoof(batch, env, office, 3.4, 0x8f8b83, 0.35);
  batch.box(getMaterial("glow", env), side * (w / 2 + ow / 2), 3.05, Math.min(6, d * 0.6) / 2 + 0.05, 1.6, 0.14, 0.06, accent);
}

function sawtoothFactory(batch, env, w, h, d, tint, accent, rng, detail) {
  const trim = getMaterial("trim", env);
  const tooth = Math.min(3, h * 0.28);
  const floors = Math.max(1, Math.round((h - tooth) / FACADES.mill.floor));
  const eave = floors * FACADES.mill.floor + 0.8;
  const poly = footprint(w, d);
  foundation(batch, env, w, d);
  collar(batch, trim, poly, 0.12, 0, 0, 0.8, 0x7f7a72);
  facade(batch, env, "mill", poly, 0.8, eave, tint, rng);
  collar(batch, trim, poly, 0.18, 0.2, eave - 0.3, eave + 0.15, 0x8d8378);
  slab(batch, trim, poly, eave, 0x6a6864);
  const n = Math.max(2, Math.round(d / 4.5));
  const step = d / n;
  const glass = getMaterial("facade:mill", env);
  const roof = getMaterial("corrugated", env);
  for (let k = 0; k < n; k++) {
    const z1 = d / 2 - k * step;
    const z0 = z1 - step;
    const x = w / 2;
    batch.quad(glass, [-x, eave, z1], [x, eave, z1], [x, eave + tooth, z1], [-x, eave + tooth, z1], [0, 0.03, Math.round(w / 3.6) / 4, 0.22], 0xe8e4dc);
    batch.quad(roof, [x, eave, z0], [-x, eave, z0], [-x, eave + tooth, z1], [x, eave + tooth, z1], [0, 0, w / 8, step / 8], 0x9a9e9f);
    batch.tri(trim, [x, eave, z1], [x, eave, z0], [x, eave + tooth, z1], [0, 0, 1, 0, 0, 0.6], 0x8f6656);
    batch.tri(trim, [-x, eave, z0], [-x, eave, z1], [-x, eave + tooth, z1], [0, 0, 1, 0, 1, 0.6], 0x8f6656);
  }
  if (!detail) return;
  const cx = w / 2 - 1.3;
  const cz = -d / 2 + 1.3;
  const ch = eave + tooth + 7 + rng() * 5;
  batch.cylinder(trim, cx, 0, cz, 1.1, 0.72, ch, 10, 0x9a6552);
  batch.cylinder(trim, cx, ch - 0.7, cz, 0.92, 0.95, 0.45, 10, 0x7d7469);
  batch.box(getMaterial("glow", env), cx, ch, cz, 0.22, 0.22, 0.22, 0xff3b30);
  const doors = Math.max(1, Math.round(w / 3 / 5));
  batch.quad(getMaterial("front:loading", env), [-doors * 2.5, 0, d / 2 + 0.15], [doors * 2.5, 0, d / 2 + 0.15], [doors * 2.5, 4.2, d / 2 + 0.15], [-doors * 2.5, 4.2, d / 2 + 0.15], [0, 0, doors / 4, 1]);
  batch.box(trim, 0, 4.2, d / 2 + 0.6, doors * 5 + 0.4, 0.2, 1.2, 0x4d5254, { bottom: true });
  batch.box(getMaterial("glow", env), 0, 4.23, d / 2 + 1.21, doors * 5, 0.12, 0.03, accent);
}

function adobe(batch, env, w, h, d, tint, accent, rng, detail) {
  const trim = getMaterial("trim", env);
  const wall = hex(tint).clone().multiply(hex(0xdcb790));
  const floors = Math.max(1, Math.min(3, Math.round(h / FACADES.adobe.floor)));
  const main = Math.max(1, floors - 1) * FACADES.adobe.floor;
  const poly = footprint(w, d);
  foundation(batch, env, w, d, 0xa8845e);
  facade(batch, env, "adobe", poly, 0, main, tint, rng);
  collar(batch, trim, poly, 0.22, 0, 0, 0.5, wall);
  flatRoof(batch, env, poly, main, wall, 0.65);
  if (floors > 1) {
    const uw = w * 0.56;
    const ud = d * 0.62;
    const ux = (rng() > 0.5 ? 1 : -1) * (w - uw) * 0.42;
    const upper = footprint(uw, ud, 0, ux, -(d - ud) * 0.4);
    facade(batch, env, "adobe", upper, main, main + FACADES.adobe.floor, tint, rng);
    flatRoof(batch, env, upper, main + FACADES.adobe.floor, wall, 0.5);
  }
  if (!detail) return;
  for (let x = -w / 2 + 0.7; x < w / 2 - 0.4; x += 1.2) batch.beam(trim, [x, main - 0.5, d / 2 - 0.1], [x, main - 0.5, d / 2 + 0.6], 0.18, 0x5f4128);
  for (const s of [-1, 1]) batch.box(trim, (s * w) / 2, 0, d / 2, 0.7, main * 0.8, 0.7, wall);
  batch.box(trim, 0, 0, d / 2 + 0.03, 1.5, 2.6, 0.14, wall);
  batch.box(trim, 0, 0, d / 2 + 0.07, 1.1, 2.25, 0.12, 0x3f6a6a);
  const px = w * 0.27;
  for (const x of [px - 1.6, px + 1.6]) batch.box(trim, x, 0, d / 2 + 2.3, 0.18, 2.6, 0.18, 0x6b4a30);
  batch.beam(trim, [px - 1.8, 2.65, d / 2 + 2.3], [px + 1.8, 2.65, d / 2 + 2.3], 0.16, 0x6b4a30);
  for (let k = 0; k < 7; k++) batch.beam(trim, [px - 1.6 + k * 0.53, 2.78, d / 2], [px - 1.6 + k * 0.53, 2.78, d / 2 + 2.6], 0.1, 0x7a5638);
  batch.cylinder(trim, -w * 0.28, main, -d * 0.2, 0.7, 0.7, 1.2, 10, 0xb9b2a4);
  batch.box(getMaterial("glow", env), 0, 2.75, d / 2 + 0.16, 0.24, 0.3, 0.14, accent ?? 0xffc67a);
}

function house(batch, env, w, h, d, tint, accent, rng, detail, alpine) {
  const trim = getMaterial("trim", env);
  const floors = h > 5.5 ? 2 : 1;
  const plinth = 0.45;
  const eave = plinth + floors * 2.8;
  const rise = (d / 2) * (alpine ? 1.05 : 0.8);
  const poly = footprint(w, d);
  foundation(batch, env, w, d, 0x807a70);
  collar(batch, trim, poly, 0.1, 0, 0, plinth, 0x8d877c);
  const upper = alpine ? "timber" : "render";
  if (alpine && floors === 2) {
    facade(batch, env, "render", poly, plinth, plinth + 2.8, tint, rng);
    facade(batch, env, "timber", poly, plinth + 2.8, eave, 0xffffff, rng);
  } else {
    facade(batch, env, upper, poly, plinth, eave, alpine ? 0xffffff : tint, rng);
  }
  const gable = alpine ? hex(0x8a5f3c) : hex(tint).clone().multiplyScalar(0.86);
  gableWalls(batch, trim, w, d, eave, rise, gable);
  const over = alpine ? 1 : 0.5;
  if (alpine) {
    gableRoof(batch, env, trim, w, d, eave, rise, over, 0.18, 0x4a3526, 0x4a3526);
    // The snow slab is a second, smaller roof resting on the first.
    batch.push(0, 0.18, 0);
    gableRoof(batch, env, trim, w, d, eave, rise, over - 0.1, 0.34, 0xf4f8fc, 0xdfe9f2);
    batch.pop();
  } else {
    gableRoof(batch, env, getMaterial("tiles", env), w, d, eave, rise, over, 0.16, pick(rng, [0xc8745a, 0xa8705c, 0x8f8a88]), 0x5a4636);
  }
  const cx = w * (rng() > 0.5 ? 0.28 : -0.28);
  const top = eave + rise + 0.9;
  batch.box(trim, cx, eave, -d * 0.12, 0.8, top - eave, 0.7, alpine ? 0x8b857c : 0x9a6552);
  batch.box(trim, cx, top, -d * 0.12, 1, 0.16, 0.9, alpine ? 0xf0f5fa : 0x6d675f);
  if (!detail) return;

  const door = -w * 0.08;
  batch.box(trim, door, plinth, d / 2 + 0.05, 1.35, 2.3, 0.16, alpine ? 0x5a3a22 : 0xeee8da);
  batch.box(trim, door, plinth, d / 2 + 0.1, 1.05, 2.1, 0.14, alpine ? 0x7a2f28 : 0x3f5f55);
  batch.box(trim, door, 0, d / 2 + 0.6, 1.7, 0.26, 1, 0x8d877c);
  batch.box(getMaterial("glow", env), door + 1, plinth + 1.9, d / 2 + 0.12, 0.2, 0.28, 0.18, accent ?? 0xffcf8a);
  if (alpine && floors === 2) {
    const y = plinth + 2.8;
    const bw = w * 0.86;
    batch.box(trim, 0, y - 0.12, d / 2 + 0.6, bw, 0.14, 1.2, 0x5a3a22, { bottom: true });
    batch.box(trim, 0, y + 0.9, d / 2 + 1.15, bw, 0.1, 0.12, 0x6b4528);
    for (let k = 0; k <= 12; k++) batch.box(trim, -bw / 2 + (bw * k) / 12, y, d / 2 + 1.15, 0.12, 0.9, 0.06, 0x6b4528);
    batch.box(trim, 0, y + 1, d / 2 + 1.15, bw, 0.08, 0.18, 0xf4f8fc);
  } else {
    batch.beam(trim, [door - 1.1, plinth + 2.5, d / 2 + 1], [door + 1.1, plinth + 2.5, d / 2 + 1], 0.1, 0x5a4636);
    batch.quad(getMaterial(alpine ? "trim" : "tiles", env), [door - 1.2, plinth + 2.55, d / 2 + 1.1], [door + 1.2, plinth + 2.55, d / 2 + 1.1], [door + 1.2, plinth + 2.95, d / 2], [door - 1.2, plinth + 2.95, d / 2], [0, 0, 0.6, 0.3], alpine ? 0xf4f8fc : 0xb0705a);
  }
  for (let k = 0; k < 4; k++) batch.beam(trim, [-w / 2 - 0.3, 0.2 + k * 0.24, -d * 0.3], [-w / 2 - 0.3, 0.2 + k * 0.24, d * 0.1], 0.24, 0x7a5638);
}

function garage(batch, env, w, h, d, accent, rng) {
  const trim = getMaterial("trim", env);
  const glow = getMaterial("glow", env);
  const poly = footprint(w, d);
  foundation(batch, env, w, d, 0x85817a);
  batch.box(trim, 0, 0, d / 2 + 2.4, w + 1, 0.14, 5, 0x8c8a85);
  plainWalls(batch, getMaterial("corrugated", env), poly, 0, h, 0x66717c, 8);
  collar(batch, trim, poly, 0.12, 0, 0, 0.9, 0x8f8b83);
  const doors = Math.max(1, Math.floor((w - 0.6) / 4.4));
  const dw = doors * 4.4;
  batch.quad(getMaterial("front:loading", env), [-dw / 2, 0.14, d / 2 + 0.15], [dw / 2, 0.14, d / 2 + 0.15], [dw / 2, 4, d / 2 + 0.15], [-dw / 2, 4, d / 2 + 0.15], [0, 0, doors / 4, 1]);
  flatRoof(batch, env, poly, h, 0x4b535b, 0.5);
  const fascia = Math.min(1.5, h - 4.2);
  const z = d / 2 + 0.5;
  batch.box(trim, 0, h - fascia - 0.1, d / 2 + 0.22, w + 0.3, fascia, 0.5, 0x232c36, { bottom: true });
  const sh = fascia * 0.8;
  const sw = Math.min(w * 0.7, sh * 4);
  const sy = h - fascia - 0.1 + fascia * 0.1;
  batch.quad(getMaterial("sign", env), [-sw / 2, sy, z], [sw / 2, sy, z], [sw / 2, sy + sh, z], [-sw / 2, sy + sh, z], signUv("garage"));
  batch.box(glow, 0, h - fascia - 0.2, d / 2 + 0.48, w + 0.3, 0.1, 0.06, accent);
  roofClutter(batch, env, w * 0.85, d * 0.85, h, rng);
}

/**
 * Builds one structure as a Group whose origin is the ground centre of its
 * footprint. The street front faces local +z. Footing walls continue below y = 0
 * so sloping terrain never shows a gap.
 *
 * options: theme, rng, nightWindows (0..1 or boolean), time (a TIME_PRESETS
 * entry), kind ("garage"), detail (false drops small parts for far buildings).
 */
export function buildBuilding(w, h, d, color, emissive, options = {}) {
  const { theme, rng = Math.random, kind, detail = true } = options;
  const env = surfaceEnv(options);
  const batch = new MeshBatch();
  const family = THEMES[theme] || "metro";
  const tint = wallTint(color ?? buildingColor(theme, rng));
  const accent = emissive ?? 0xffc67a;
  if (kind === "garage") garage(batch, env, w, h, d, accent, rng);
  else if (family === "industrial") {
    if (rng() < 0.62) warehouse(batch, env, w, h, d, tint, accent, rng, detail);
    else sawtoothFactory(batch, env, w, h, d, tint, accent, rng, detail);
  } else if (family === "desert") adobe(batch, env, w, h, d, tint, accent, rng, detail);
  else if (family === "village" || family === "alpine") house(batch, env, w, h, d, tint, accent, rng, detail, family === "alpine");
  else metro(batch, env, w, h, d, tint, accent, rng, detail);
  const group = batch.build();
  group.userData.footprint = { w, d };
  return group;
}
