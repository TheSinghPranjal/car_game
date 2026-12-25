import { MeshBatch } from "./geo.js";
import { getMaterial, signUv } from "./surfaces.js";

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

function flatRoof(batch, poly, y, wallColor, parapet = 0.9) {
  const trim = getMaterial("trim");
  slab(batch, trim, poly, y, 0x6d6c68);
  collar(batch, trim, poly, 0.12, 0.28, y - 0.35, y + parapet, wallColor);
}

function rooftopUnit(batch, x, y, z, w, d, rng) {
  const metal = getMaterial("metal");
  const trim = getMaterial("trim");
  const h = 0.9 + rng() * 0.5;
  batch.box(trim, x, y, z, w * 0.9, 0.18, d * 0.9, 0x55585a);
  batch.box(metal, x, y + 0.18, z, w, h, d, 0xb9bec0);
  batch.box(trim, x, y + 0.35, z + d / 2 + 0.01, w * 0.82, h * 0.6, 0.04, 0x33383b);
  batch.cylinder(trim, x, y + 0.18 + h, z, Math.min(w, d) * 0.36, Math.min(w, d) * 0.36, 0.14, 10, 0x2c3033);
}

function roofClutter(batch, w, d, y, rng, { tall = false, tank = false } = {}) {
  const trim = getMaterial("trim");
  const metal = getMaterial("metal");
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
    rooftopUnit(batch, ux, y, d * 0.24, 1.5 + rng() * 0.6, 1.3, rng);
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
    batch.box(getMaterial("glow"), px, top + mh, pz, 0.24, 0.24, 0.24, 0xff3b30);
  }
}

function foundation(batch, w, d, color = 0x77736b) {
  plainWalls(batch, getMaterial("trim"), footprint(w + 0.2, d + 0.2), -3, 0.12, color);
  slab(batch, getMaterial("trim"), footprint(w + 0.2, d + 0.2), 0.12, color);
}

/** The player's garage by the start line. Origin at ground centre, doors facing +z. */
export function buildGarage(w, h, d, accent, rng) {
  const batch = new MeshBatch();
  const trim = getMaterial("trim");
  const glow = getMaterial("glow");
  const poly = footprint(w, d);
  foundation(batch, w, d, 0x85817a);
  batch.box(trim, 0, 0, d / 2 + 2.4, w + 1, 0.14, 5, 0x8c8a85);
  plainWalls(batch, getMaterial("corrugated"), poly, 0, h, 0x66717c, 8);
  collar(batch, trim, poly, 0.12, 0, 0, 0.9, 0x8f8b83);
  const doors = Math.max(1, Math.floor((w - 0.6) / 4.4));
  const dw = doors * 4.4;
  batch.quad(getMaterial("front:loading"), [-dw / 2, 0.14, d / 2 + 0.15], [dw / 2, 0.14, d / 2 + 0.15], [dw / 2, 4, d / 2 + 0.15], [-dw / 2, 4, d / 2 + 0.15], [0, 0, doors / 4, 1]);
  flatRoof(batch, poly, h, 0x4b535b, 0.5);
  const fascia = Math.min(1.5, h - 4.2);
  const z = d / 2 + 0.5;
  batch.box(trim, 0, h - fascia - 0.1, d / 2 + 0.22, w + 0.3, fascia, 0.5, 0x232c36, { bottom: true });
  const sh = fascia * 0.8;
  const sw = Math.min(w * 0.7, sh * 4);
  const sy = h - fascia - 0.1 + fascia * 0.1;
  batch.quad(getMaterial("sign"), [-sw / 2, sy, z], [sw / 2, sy, z], [sw / 2, sy + sh, z], [-sw / 2, sy + sh, z], signUv("garage"));
  batch.box(glow, 0, h - fascia - 0.2, d / 2 + 0.48, w + 0.3, 0.1, 0.06, accent);
  roofClutter(batch, w * 0.85, d * 0.85, h, rng);
  return batch.build();
}
