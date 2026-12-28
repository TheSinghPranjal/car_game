import * as THREE from "three";

/**
 * Procedural vehicle meshes. +Z is the nose, +Y up, origin on the ground at the car centre.
 *
 * Every panel is sampled from one analytic body surface (see `makeBody`), so lights, grilles and
 * shut lines are laid onto the bodywork instead of being boxes parked next to it. Geometry is
 * merged per material and cached per visual variant; only paint is created per car.
 */

export const CATEGORY = {
  starter: { l: 3.8, w: 1.7, h: 1.35, ride: 0.38, wheel: 0.32 },
  sport: { l: 4.3, w: 1.85, h: 1.18, ride: 0.3, wheel: 0.34 },
  super: { l: 4.6, w: 1.95, h: 1.12, ride: 0.26, wheel: 0.35 },
  hyper: { l: 4.8, w: 2.02, h: 1.08, ride: 0.24, wheel: 0.36 },
  offroad: { l: 4.5, w: 2.0, h: 1.55, ride: 0.55, wheel: 0.46 },
  drift: { l: 4.25, w: 1.9, h: 1.16, ride: 0.28, wheel: 0.34 },
};

/*
 * Shape tables. Curves are [z, value] keys, nose first.
 *   top    centreline height of the lower body (hood, cowl, deck)
 *   sh     shoulder height where the top rolls into the flank
 *   wid    plan-view width as a fraction of the half width
 *   floor  underside height
 *   roof   greenhouse centreline, from windshield base to rear-glass base
 *   lean*  how far the end fascia is set back, by height fraction (0 = bottom, 1 = top)
 * header / rearHeader / glassEnd / sideEnd / pillar are z positions of the greenhouse panel breaks.
 */
const SHAPE = {
  starter: {
    axF: 1.2, axR: -1.23, arch: 0.05, tyreF: 0.2, tyreR: 0.2, rim: 0.66, camber: [0.008, 0.008],
    top: [[1.9, 0.76], [1.65, 0.85], [1.2, 0.93], [0.92, 0.98], [0, 0.98], [-1.4, 0.99], [-1.9, 0.97]],
    sh: [[1.9, 0.72], [1.5, 0.84], [1.0, 0.91], [0.3, 0.93], [-0.8, 0.97], [-1.5, 0.99], [-1.9, 0.95]],
    wid: [[1.9, 0.88], [1.55, 0.95], [1.1, 0.985], [0, 0.985], [-1.2, 1], [-1.65, 0.97], [-1.9, 0.92]],
    floor: [[1.9, 0.22], [1.3, 0.18], [-1.3, 0.18], [-1.9, 0.27]],
    roof: [[1.0, 0.95], [0.62, 1.2], [0.24, 1.4], [-0.15, 1.465], [-0.8, 1.46], [-1.4, 1.41], [-1.58, 1.33], [-1.84, 0.97]],
    header: 0.24, rearHeader: -1.5, glassEnd: -1.8, sideEnd: -1.22, pillar: -0.42, roofHalf: 0.69, beltHalf: 0.885,
    leanF: [[0, 0.07], [0.3, 0], [0.6, 0.02], [1, 0.13]], leanR: [[0, 0.06], [0.35, 0], [0.7, 0.02], [1, 0.05]],
    bowF: 0.2, bowR: 0.1, flare: 0.022, fender: 0.02, sculpt: 0.7,
  },
  sport: {
    axF: 1.34, axR: -1.26, arch: 0.045, tyreF: 0.235, tyreR: 0.265, rim: 0.71, camber: [0.018, 0.018],
    top: [[2.15, 0.64], [1.85, 0.75], [1.3, 0.83], [0.65, 0.9], [-0.4, 0.9], [-1.5, 0.95], [-1.9, 0.955], [-2.15, 0.93]],
    sh: [[2.15, 0.6], [1.8, 0.74], [1.34, 0.825], [0.7, 0.82], [-0.2, 0.84], [-1.2, 0.93], [-1.8, 0.92], [-2.15, 0.88]],
    wid: [[2.15, 0.84], [1.8, 0.93], [1.34, 0.985], [0.4, 0.955], [-0.4, 0.96], [-1.2, 1], [-1.75, 0.975], [-2.15, 0.88]],
    floor: [[2.15, 0.17], [1.4, 0.14], [-1.3, 0.14], [-2.15, 0.27]],
    roof: [[0.78, 0.86], [0.4, 1.06], [0.02, 1.21], [-0.35, 1.26], [-0.8, 1.22], [-1.25, 1.09], [-1.78, 0.92]],
    header: 0.02, rearHeader: -0.82, glassEnd: -1.55, sideEnd: -0.98, pillar: -0.42, roofHalf: 0.63, beltHalf: 0.87,
    leanF: [[0, 0.09], [0.25, 0], [0.55, 0.02], [1, 0.16]], leanR: [[0, 0.1], [0.4, 0.03], [0.75, 0], [1, 0.03]],
    bowF: 0.21, bowR: 0.12, flare: 0.03, fender: 0.035, sculpt: 1,
  },
  super: {
    axF: 1.42, axR: -1.32, arch: 0.045, tyreF: 0.255, tyreR: 0.315, rim: 0.73, camber: [0.022, 0.022],
    top: [[2.3, 0.55], [1.95, 0.68], [1.45, 0.77], [1.0, 0.84], [0.2, 0.84], [-0.9, 0.93], [-1.9, 0.95], [-2.3, 0.92]],
    sh: [[2.3, 0.53], [1.95, 0.69], [1.42, 0.815], [0.8, 0.78], [0.1, 0.8], [-0.8, 0.89], [-1.35, 0.93], [-2.3, 0.88]],
    wid: [[2.3, 0.86], [1.95, 0.94], [1.42, 0.985], [0.5, 0.93], [-0.2, 0.93], [-0.9, 0.98], [-1.35, 1], [-1.9, 0.98], [-2.3, 0.9]],
    floor: [[2.3, 0.14], [1.5, 0.12], [-1.4, 0.12], [-2.3, 0.3]],
    roof: [[1.16, 0.8], [0.72, 0.99], [0.34, 1.13], [0.02, 1.17], [-0.4, 1.145], [-1.0, 1.05], [-1.6, 0.965], [-1.95, 0.91]],
    header: 0.34, rearHeader: -0.5, glassEnd: -1.02, sideEnd: -0.62, pillar: -0.32, roofHalf: 0.56, beltHalf: 0.85,
    leanF: [[0, 0.12], [0.25, 0], [0.5, 0.02], [1, 0.2]], leanR: [[0, 0.16], [0.4, 0.06], [0.75, 0], [1, 0.03]],
    bowF: 0.2, bowR: 0.1, flare: 0.04, fender: 0.055, sculpt: 1.5,
  },
  hyper: {
    axF: 1.5, axR: -1.38, arch: 0.045, tyreF: 0.265, tyreR: 0.335, rim: 0.75, camber: [0.024, 0.024],
    top: [[2.4, 0.5], [2.05, 0.62], [1.55, 0.72], [1.12, 0.79], [0.3, 0.8], [-0.8, 0.88], [-1.8, 0.92], [-2.4, 0.88]],
    sh: [[2.4, 0.49], [2.05, 0.67], [1.5, 0.83], [0.9, 0.745], [0.2, 0.76], [-0.8, 0.87], [-1.4, 0.94], [-2.4, 0.86]],
    wid: [[2.4, 0.88], [2.05, 0.95], [1.5, 0.99], [0.6, 0.9], [-0.1, 0.895], [-0.9, 0.97], [-1.4, 1], [-2.0, 0.985], [-2.4, 0.92]],
    floor: [[2.4, 0.12], [1.6, 0.105], [-1.4, 0.105], [-2.4, 0.33]],
    roof: [[1.32, 0.75], [0.86, 0.94], [0.46, 1.07], [0.12, 1.11], [-0.35, 1.085], [-1.0, 1.0], [-1.7, 0.925], [-2.1, 0.87]],
    header: 0.46, rearHeader: -0.42, glassEnd: -0.92, sideEnd: -0.52, pillar: -0.26, roofHalf: 0.5, beltHalf: 0.83,
    leanF: [[0, 0.14], [0.22, 0], [0.5, 0.03], [1, 0.22]], leanR: [[0, 0.2], [0.4, 0.08], [0.75, 0], [1, 0.04]],
    bowF: 0.2, bowR: 0.08, flare: 0.045, fender: 0.075, sculpt: 1.9,
  },
  offroad: {
    axF: 1.38, axR: -1.38, arch: 0.085, tyreF: 0.3, tyreR: 0.3, rim: 0.57, camber: [0, 0],
    top: [[2.12, 1.12], [1.8, 1.2], [1.2, 1.24], [0.72, 1.26], [0, 1.22], [-1.6, 1.22], [-2.12, 1.2]],
    sh: [[2.12, 1.08], [1.8, 1.16], [1.2, 1.18], [0.4, 1.19], [-1.6, 1.21], [-2.12, 1.18]],
    wid: [[2.12, 0.93], [1.8, 0.97], [1.3, 1], [-1.6, 1], [-2.12, 0.95]],
    floor: [[2.12, 0.6], [1.4, 0.5], [-1.4, 0.5], [-2.12, 0.62]],
    roof: [[0.82, 1.2], [0.62, 1.44], [0.42, 1.71], [0.1, 1.79], [-0.8, 1.81], [-1.65, 1.78], [-1.86, 1.68], [-2.03, 1.19]],
    header: 0.42, rearHeader: -1.8, glassEnd: -1.99, sideEnd: -1.55, pillar: -0.3, roofHalf: 0.79, beltHalf: 0.9,
    leanF: [[0, 0.08], [0.25, 0], [0.7, 0], [1, 0.06]], leanR: [[0, 0.05], [0.3, 0], [0.7, 0], [1, 0.03]],
    bowF: 0.09, bowR: 0.05, flare: 0.0, fender: 0.01, sculpt: 0.6,
  },
  drift: {
    axF: 1.33, axR: -1.25, arch: 0.03, tyreF: 0.245, tyreR: 0.315, rim: 0.72, camber: [0.075, 0.045],
    top: [[2.12, 0.63], [1.85, 0.74], [1.3, 0.82], [0.62, 0.89], [-0.4, 0.88], [-1.3, 0.93], [-1.9, 0.945], [-2.12, 0.93]],
    sh: [[2.12, 0.6], [1.8, 0.74], [1.33, 0.81], [0.7, 0.82], [-0.3, 0.84], [-1.2, 0.905], [-1.8, 0.905], [-2.12, 0.88]],
    wid: [[2.12, 0.86], [1.8, 0.93], [1.33, 0.97], [0.4, 0.93], [-0.5, 0.935], [-1.25, 1], [-1.75, 0.97], [-2.12, 0.9]],
    floor: [[2.12, 0.13], [1.4, 0.105], [-1.3, 0.105], [-2.12, 0.24]],
    roof: [[0.78, 0.85], [0.42, 1.04], [0.08, 1.18], [-0.25, 1.22], [-0.72, 1.2], [-1.05, 1.1], [-1.44, 0.91]],
    header: 0.08, rearHeader: -0.76, glassEnd: -1.34, sideEnd: -0.86, pillar: -0.38, roofHalf: 0.64, beltHalf: 0.87,
    leanF: [[0, 0.06], [0.25, 0], [0.6, 0.01], [1, 0.12]], leanR: [[0, 0.07], [0.4, 0.02], [0.75, 0], [1, 0.02]],
    bowF: 0.2, bowR: 0.11, flare: 0.035, fender: 0.025, sculpt: 1,
  },
};

const FACTORY_SPOILER = { starter: "roof", sport: "lip", super: "wing", hyper: "bigwing", offroad: "roof", drift: "duck" };
const FACTORY_RIMS = {
  starter: ["multi", "split5"],
  sport: ["split5", "multi"],
  super: ["split5", "blade"],
  hyper: ["blade", "split5"],
  offroad: ["rally"],
  drift: ["deep", "mesh"],
};
const CALIPERS = ["#c8202b", "#d9a514", "#1c5fc4", "#d8dbe0"];

const PALETTE = {
  black: [0.012, 0.013, 0.016],
  trim: [0.03, 0.032, 0.037],
  plastic: [0.05, 0.053, 0.058],
  seat: [0.055, 0.05, 0.052],
  seatAccent: [0.3, 0.03, 0.035],
  steel: [0.46, 0.47, 0.49],
  chrome: [0.82, 0.84, 0.87],
  alloy: [0.6, 0.62, 0.65],
  gunmetal: [0.17, 0.18, 0.2],
  bronze: [0.42, 0.26, 0.11],
  led: [3.4, 3.6, 4.0],
  lamp: [2.2, 2.1, 1.85],
  amber: [1.9, 0.72, 0.06],
  red: [3.0, 0.07, 0.06],
  redDim: [0.75, 0.018, 0.016],
  heat: [2.4, 0.62, 0.1],
  plate: [0.62, 0.64, 0.66],
};

const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const lerp = (a, b, t) => a + (b - a) * t;
const smooth = (a, b, v) => {
  const t = clamp((v - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};
const gauss = (d, s) => Math.exp(-(d * d) / (s * s));

/** Monotone cubic through [x, y] keys: no overshoot, so panels never ripple between keys. */
function curve(keys) {
  const k = keys[0][0] <= keys[keys.length - 1][0] ? keys : [...keys].reverse();
  const n = k.length;
  const slope = [];
  for (let i = 0; i < n - 1; i++) slope.push((k[i + 1][1] - k[i][1]) / (k[i + 1][0] - k[i][0]));
  const m = k.map((_, i) => {
    if (i === 0) return slope[0];
    if (i === n - 1) return slope[n - 2];
    const a = slope[i - 1];
    const b = slope[i];
    return a * b <= 0 ? 0 : (2 * a * b) / (a + b);
  });
  return (x) => {
    if (x <= k[0][0]) return k[0][1];
    if (x >= k[n - 1][0]) return k[n - 1][1];
    let i = 0;
    while (x > k[i + 1][0]) i++;
    const h = k[i + 1][0] - k[i][0];
    const t = (x - k[i][0]) / h;
    const t2 = t * t;
    const t3 = t2 * t;
    return (
      (2 * t3 - 3 * t2 + 1) * k[i][1] + (t3 - 2 * t2 + t) * h * m[i] + (-2 * t3 + 3 * t2) * k[i + 1][1] + (t3 - t2) * h * m[i + 1]
    );
  };
}

/* ------------------------------------------------------------------ geometry accumulation */

/** Raw triangle soup for one material. Positions/normals/colours are plain arrays until `build`. */
class Bag {
  constructor(alpha = false) {
    this.alpha = alpha;
    this.p = [];
    this.n = [];
    this.c = [];
    this.i = [];
  }

  vertex(p, n, c) {
    this.p.push(p[0], p[1], p[2]);
    this.n.push(n[0], n[1], n[2]);
    this.c.push(c[0], c[1], c[2]);
    if (this.alpha) this.c.push(c[3] ?? 1);
    return this.p.length / 3 - 1;
  }

  /** Append a three geometry, mirrored across X when requested. */
  add(geo, color, matrix = null, mirror = false) {
    const g = geo.clone();
    if (matrix) g.applyMatrix4(matrix);
    const pos = g.attributes.position;
    const nor = g.attributes.normal;
    const s = mirror ? -1 : 1;
    const base = this.p.length / 3;
    for (let i = 0; i < pos.count; i++) {
      this.vertex([pos.getX(i) * s, pos.getY(i), pos.getZ(i)], [nor.getX(i) * s, nor.getY(i), nor.getZ(i)], color);
    }
    const count = g.index ? g.index.count : pos.count;
    for (let i = 0; i < count; i += 3) {
      const a = base + (g.index ? g.index.getX(i) : i);
      const b = base + (g.index ? g.index.getX(i + 1) : i + 1);
      const c = base + (g.index ? g.index.getX(i + 2) : i + 2);
      if (mirror) this.i.push(a, c, b);
      else this.i.push(a, b, c);
    }
    g.dispose();
    geo.dispose();
    return this;
  }

  pair(geo, color, matrix = null) {
    this.add(geo.clone(), color, matrix, false);
    return this.add(geo, color, matrix, true);
  }

  build() {
    if (!this.i.length) return null;
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(this.p, 3));
    g.setAttribute("normal", new THREE.Float32BufferAttribute(this.n, 3));
    g.setAttribute("color", new THREE.Float32BufferAttribute(this.c, this.alpha ? 4 : 3));
    g.setIndex(this.i);
    return g;
  }
}

/** Sampled surface with smooth normals. `outward(p)` picks the visible side. */
class Grid {
  constructor(cols, rows, sample, outward) {
    this.cols = cols;
    this.rows = rows;
    this.p = [];
    for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) this.p.push(sample(c, r));
    this.n = this.p.map(() => [0, 0, 0]);
    let facing = 0;
    this.quads((a, b, c, d) => {
      for (const [i, j, k] of [[a, b, c], [a, c, d]]) {
        const f = faceNormal(this.p[i], this.p[j], this.p[k]);
        const o = outward(this.p[i]);
        facing += f[0] * o[0] + f[1] * o[1] + f[2] * o[2];
        for (const v of [i, j, k]) for (let x = 0; x < 3; x++) this.n[v][x] += f[x];
      }
    });
    this.flip = facing < 0;
    if (this.flip) for (const n of this.n) for (let x = 0; x < 3; x++) n[x] = -n[x];
    this.raw = this.n.map((n) => [...n]);
    this.n.forEach(normalize);
  }

  quads(fn) {
    for (let r = 0; r < this.rows - 1; r++) {
      for (let c = 0; c < this.cols - 1; c++) {
        const a = r * this.cols + c;
        fn(a, a + 1, a + this.cols + 1, a + this.cols, c, r);
      }
    }
  }

  /** Emit into bags. `pick(col, row)` returns a Bag (or null to skip); `tint(p, bag)` its colour. */
  emit(pick, tint) {
    const maps = new Map();
    this.quads((a, b, c, d, col, row) => {
      const bag = pick(col, row);
      if (!bag) return;
      let map = maps.get(bag);
      if (!map) maps.set(bag, (map = new Map()));
      const at = (v) => {
        if (!map.has(v)) map.set(v, bag.vertex(this.p[v], this.n[v], tint(this.p[v], bag)));
        return map.get(v);
      };
      for (const t of [[a, b, c], [a, c, d]]) {
        if (triArea(this.p[t[0]], this.p[t[1]], this.p[t[2]]) < 1e-8) continue;
        const [x, y, z] = t.map(at);
        if (this.flip) bag.i.push(x, z, y);
        else bag.i.push(x, y, z);
      }
    });
  }
}

function faceNormal(a, b, c) {
  const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2];
  const vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
  return [uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx];
}

function triArea(a, b, c) {
  const n = faceNormal(a, b, c);
  return Math.hypot(n[0], n[1], n[2]) / 2;
}

function normalize(n) {
  const l = Math.hypot(n[0], n[1], n[2]) || 1;
  n[0] /= l;
  n[1] /= l;
  n[2] /= l;
}

/** Share normals between grids where edges touch, so a fascia blends into the fenders. */
function blendNormals(grids, minDot = 0.35) {
  const at = new Map();
  for (const g of grids) {
    g.p.forEach((p, i) => {
      const key = `${Math.round(p[0] * 2000)},${Math.round(p[1] * 2000)},${Math.round(p[2] * 2000)}`;
      if (!at.has(key)) at.set(key, []);
      at.get(key).push([g, i, [...g.n[i]]]);
    });
  }
  for (const list of at.values()) {
    if (list.length < 2) continue;
    for (const [g, i, own] of list) {
      const sum = [0, 0, 0];
      for (const [h, j, other] of list) {
        if (own[0] * other[0] + own[1] * other[1] + own[2] * other[2] < minDot) continue;
        for (let x = 0; x < 3; x++) sum[x] += h.raw[j][x];
      }
      if (Math.hypot(...sum) < 1e-10) continue;
      normalize(sum);
      g.n[i] = sum;
    }
  }
}

const M = (x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1) =>
  new THREE.Matrix4().compose(
    new THREE.Vector3(x, y, z),
    new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)),
    new THREE.Vector3(sx, sy, sz),
  );
const box = (w, h, d) => new THREE.BoxGeometry(w, h, d);

/** Box with chamfered long edges, for seats, blades and housings. */
function softBox(w, h, d, r) {
  const s = new THREE.Shape();
  const x = w / 2;
  const y = h / 2;
  s.moveTo(-x + r, -y);
  s.lineTo(x - r, -y);
  s.lineTo(x, -y + r);
  s.lineTo(x, y - r);
  s.lineTo(x - r, y);
  s.lineTo(-x + r, y);
  s.lineTo(-x, y - r);
  s.lineTo(-x, -y + r);
  const g = new THREE.ExtrudeGeometry(s, { depth: d, bevelEnabled: false });
  g.translate(0, 0, -d / 2);
  return g;
}

function tube(a, b, r, seg = 7) {
  const from = new THREE.Vector3(...a);
  const to = new THREE.Vector3(...b);
  const dir = to.clone().sub(from);
  const g = new THREE.CylinderGeometry(r, r, dir.length(), seg, 1);
  g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize()));
  g.translate((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2);
  return g;
}

/** Flat plate from an x/z outline, `y` is its underside. */
function plate(outline, y, thickness) {
  const s = new THREE.Shape(outline.map(([x, z]) => new THREE.Vector2(x, -z)));
  const g = new THREE.ExtrudeGeometry(s, { depth: thickness, bevelEnabled: false });
  g.rotateX(-Math.PI / 2);
  g.translate(0, y, 0);
  return g;
}

/** Thin plate from a z/y outline, centred on x. */
function fin(outline, x, thickness) {
  const s = new THREE.Shape(outline.map(([z, y]) => new THREE.Vector2(-z, y)));
  const g = new THREE.ExtrudeGeometry(s, { depth: thickness, bevelEnabled: false });
  g.rotateY(Math.PI / 2);
  g.translate(x - thickness / 2, 0, 0);
  return g;
}

/* ------------------------------------------------------------------ body surface */

const BEVEL = 0.05;
const TOP_XN = [0, 0.2, 0.4, 0.6, 0.76, 0.87];
const SIDE_ROWS = 8;

function makeBody(cat, s, wide) {
  const L = cat.l / 2;
  const nose = s.top[0][0];
  const lipOut = cat === CATEGORY.offroad ? 0.055 : wide ? 0.045 : 0.012;
  const half = cat.w / 2 - lipOut - s.flare;
  const topC = curve(s.top);
  const shC = curve(s.sh);
  const widC = curve(s.wid);
  const floorC = curve(s.floor);
  const roofC = curve(s.roof);
  const leanF = curve(s.leanF);
  const leanR = curve(s.leanR);
  const flank = curve([[0, 0.965], [0.16, 0.996], [0.32, 1], [0.58, 1 - 0.022 * s.sculpt], [0.78, 1 - 0.026 * s.sculpt], [0.92, 0.985], [1, 0.965]]);
  const archR = cat.wheel + s.arch;

  const inset = (z) => {
    const d = clamp(nose - Math.abs(z), 0, BEVEL);
    return BEVEL - Math.sqrt(Math.max(0, BEVEL * BEVEL - (BEVEL - d) ** 2));
  };
  const nearAxle = (z, spread) => Math.max(gauss(z - s.axF, spread), gauss(z - s.axR, spread));
  const width = (z) => half * widC(z) - inset(z);
  const top = (z) => topC(z) - inset(z);
  const sh = (z) => shC(z) - inset(z);
  const floor = (z) => floorC(z) + inset(z);

  const cabin = { front: s.header + (s.roof[0][0] - s.header) * 0.45, rear: Math.max(s.rearHeader - 0.12, s.axR) };
  const well = (z) => smooth(cabin.front + 0.02, cabin.front - 0.12, z) * smooth(cabin.rear - 0.02, cabin.rear + 0.12, z);

  const topY = (xn, z) => {
    const t = Math.pow(clamp(Math.abs(xn) / TOP_XN[5], 0, 1), 1.7);
    const crest = s.fender * nearAxle(z, 0.55) * gauss(Math.abs(xn) - 0.74, 0.2);
    const drop = Math.abs(xn) < 0.7 ? 0.2 * well(z) : 0;
    return lerp(top(z), sh(z) + 0.012, smooth(0, 1, t)) + crest - drop;
  };
  const sideX = (y, z) => {
    const v = clamp((sh(z) - y) / (sh(z) - floor(z)), 0, 1);
    const open = nearAxle(z, 0.5);
    const profile = lerp(flank(v), 1 - 0.03 * (1 - smooth(0, 0.2, v)), open);
    return width(z) * profile + s.flare * open * smooth(0, 0.28, v);
  };

  const overhangF = nose - (s.axF + archR);
  const overhangR = nose + (s.axR - archR);
  /** Curves both ends in plan and profile; fades to nothing at the wheel openings. */
  const setback = (x, y, z) => {
    const front = z > 0;
    const e = front ? clamp((z - s.axF - archR) / overhangF, 0, 1) : clamp((s.axR - archR - z) / overhangR, 0, 1);
    if (e === 0) return 0;
    const end = front ? nose : -nose;
    const xn = Math.min(1.05, Math.abs(x) / (half * widC(end)));
    const yn = clamp((y - floorC(end)) / (topC(end) - floorC(end)), 0, 1);
    const back = (front ? s.bowF : s.bowR) * Math.pow(xn, 2.4) + (front ? leanF(yn) : leanR(yn));
    return (front ? -1 : 1) * e * back;
  };
  const place = (x, y, z) => [x, y, z + setback(x, y, z)];

  return {
    cat, s, L, nose, half, archR, lipOut, topC, shC, floorC, roofC, width, top, sh, floor, topY, sideX, place, cabin,
    onTop: (xn, z) => place(xn * width(z), topY(xn, z), z),
    onSide: (z, y) => place(sideX(y, z), y, z),
    /** Point on the front (+1) or rear (-1) fascia, xn in -1..1. */
    onEnd: (sign, xn, y) => {
      const end = sign * nose;
      const yy = clamp(y, floor(end), top(end));
      const edge = sideX(Math.min(yy, sh(end) - 0.04), end);
      return place(xn * edge, yy, end);
    },
  };
}

function ringHalf(b, z, bottom) {
  const pts = TOP_XN.map((xn) => [xn * b.width(z), b.topY(xn, z)]);
  const yc = b.sh(z) - 0.055;
  const from = pts[pts.length - 1];
  const to = [b.sideX(yc, z), yc];
  const ctrl = [b.sideX(b.sh(z), z), b.sh(z) + 0.004];
  for (const t of [0.36, 0.7]) {
    const u = 1 - t;
    pts.push([u * u * from[0] + 2 * u * t * ctrl[0] + t * t * to[0], u * u * from[1] + 2 * u * t * ctrl[1] + t * t * to[1]]);
  }
  for (let r = 0; r < SIDE_ROWS; r++) {
    const y = lerp(yc, bottom, r / (SIDE_ROWS - 1));
    pts.push([b.sideX(y, z), y]);
  }
  return pts;
}

function bodyStations(b) {
  const { s, archR, nose } = b;
  const out = [];
  const plain = (z) => out.push([z, b.floor(z)]);
  const span = (a, z1, n, first = true, last = true) => {
    for (let i = first ? 0 : 1; i <= (last ? n : n - 1); i++) plain(lerp(a, z1, i / n));
  };
  const arch = (ax) => {
    const n = 10;
    for (let i = 0; i <= n; i++) {
      const a = (i / n) * Math.PI;
      out.push([ax + archR * Math.cos(a), Math.max(b.floor(ax), b.cat.wheel + archR * Math.sin(a))]);
    }
  };
  for (const d of [0, 0.006, 0.02]) plain(nose - d);
  span(nose - BEVEL, s.axF + archR, 3);
  arch(s.axF);
  span(s.axF - archR, s.axR + archR, 6);
  arch(s.axR);
  span(s.axR - archR, -nose + BEVEL, 3);
  for (const d of [0.02, 0.006, 0]) plain(-nose + d);
  return out;
}

function buildShell(b, bags, paintTint) {
  const stations = bodyStations(b);
  const rings = stations.map(([z, bottom]) => ringHalf(b, z, bottom));
  const h = rings[0].length;
  const cols = h * 2 - 1;
  const at = (c) => (c < h ? [h - 1 - c, -1] : [c - h + 1, 1]);
  const shell = new Grid(
    cols,
    stations.length,
    (c, r) => {
      const [i, side] = at(c);
      const [x, y] = rings[r][i];
      return b.place(x * side, y, stations[r][0]);
    },
    (p) => [p[0], (p[1] - 0.45) * 2, 0],
  );

  const capCols = 9;
  const cap = (sign) => {
    const end = sign * b.nose;
    const ring = sign > 0 ? rings[0] : rings[rings.length - 1];
    return new Grid(
      capCols * 2 - 1,
      SIDE_ROWS,
      (c, r) => {
        const k = Math.abs(c - (capCols - 1));
        const side = Math.sign(c - (capCols - 1)) || 1;
        const edge = ring[8 + r];
        const x = ring[k][0] * (edge[0] / ring[8][0]);
        const y = lerp(ring[k][1], edge[1], smooth(0, 1, k / 8));
        const yy = r === 0 ? ring[k][1] : k === 8 ? edge[1] : lerp(ring[k][1], ring[ring.length - 1][1], r / (SIDE_ROWS - 1));
        return b.place(x * side, k === 8 ? y : yy, end);
      },
      () => [0, 0, sign],
    );
  };
  const caps = [cap(1), cap(-1)];
  blendNormals([shell, ...caps]);

  shell.emit((c, r) => {
    const z = (stations[r][0] + stations[r + 1][0]) / 2;
    const [i, side] = at(c);
    const [j] = at(c + 1);
    const inner = side < 0 ? i : j;
    return inner <= 4 && z < b.cabin.front && z > b.cabin.rear ? bags.trim : bags.paint;
  }, (p, bag) => (bag === bags.paint ? paintTint(p) : PALETTE.black));
  for (const g of caps) g.emit(() => bags.paint, paintTint);
}

/* ------------------------------------------------------------------ overlays on the surface */

const HINT = { top: [0, 1, 0], side: [1, 0, 0], front: [0, 0, 1], rear: [0, 0, -1] };

/**
 * Raised panel that follows a surface. `map(u, v)` returns a point on it; the skirt drops back
 * into the surface so the panel has a real edge.
 */
function panel(bag, color, map, nu, nv, lift, hint, { skirt = true, mirror = false } = {}) {
  const base = new Grid(nu + 1, nv + 1, (c, r) => map(c / nu, r / nv), () => hint);
  const lifted = base.p.map((p, i) => p.map((x, k) => x + base.n[i][k] * lift));
  const emit = (side) => {
    const flip = base.flip !== side < 0;
    const col = typeof color === "function" ? color : () => color;
    const put = (p, n) => bag.vertex([p[0] * side, p[1], p[2]], [n[0] * side, n[1], n[2]], col(p));
    const tri = (a, c, d) => (flip ? bag.i.push(a, d, c) : bag.i.push(a, c, d));
    const ids = lifted.map((p, i) => put(p, base.n[i]));
    base.quads((a, c, d, e) => {
      tri(ids[a], ids[c], ids[d]);
      tri(ids[a], ids[d], ids[e]);
    });
    if (!skirt) return;
    const loop = [];
    for (let c = 0; c < nu; c++) loop.push(c);
    for (let r = 0; r < nv; r++) loop.push(r * (nu + 1) + nu);
    for (let c = nu; c > 0; c--) loop.push(nv * (nu + 1) + c);
    for (let r = nv; r > 0; r--) loop.push(r * (nu + 1));
    loop.forEach((i, k) => {
      const j = loop[(k + 1) % loop.length];
      const low = (v) => lifted[v].map((x, q) => x - base.n[v][q] * (lift + 0.006));
      const e = lifted[j].map((x, q) => x - lifted[i][q]);
      const n = faceNormal([0, 0, 0], e, base.n[i]);
      if (base.flip) for (let q = 0; q < 3; q++) n[q] = -n[q];
      normalize(n);
      const a = put(lifted[i], n), c = put(lifted[j], n), d = put(low(j), n), f = put(low(i), n);
      tri(a, d, c);
      tri(a, f, d);
    });
  };
  emit(1);
  if (mirror) emit(-1);
}

/** Quad in surface parameter space: corners [a, b] in order, mapped through `on(a, b)`. */
const quadMap = (on, [p00, p10, p11, p01]) => (u, v) =>
  on(
    lerp(lerp(p00[0], p10[0], u), lerp(p01[0], p11[0], u), v),
    lerp(lerp(p00[1], p10[1], u), lerp(p01[1], p11[1], u), v),
  );

/** Constant-width strip along a polyline in surface parameter space. */
function strip(bag, color, on, path, width, lift, hint, { mirror = false, scaleA = 1, steps = 1, skirt = false } = {}) {
  const pts = [];
  path.forEach((p, i) => {
    if (i === 0) return pts.push(p);
    for (let k = 1; k <= steps; k++) pts.push([lerp(path[i - 1][0], p[0], k / steps), lerp(path[i - 1][1], p[1], k / steps)]);
  });
  const side = pts.map((p, i) => {
    const a = pts[Math.max(0, i - 1)];
    const c = pts[Math.min(pts.length - 1, i + 1)];
    const da = (c[0] - a[0]) * scaleA;
    const db = c[1] - a[1];
    const l = Math.hypot(da, db) || 1;
    return [(-db / l / scaleA) * (width / 2), (da / l) * (width / 2)];
  });
  const n = pts.length - 1;
  panel(
    bag,
    color,
    (u, v) => {
      const i = Math.round(u * n);
      const k = v * 2 - 1;
      return on(pts[i][0] + side[i][0] * k, pts[i][1] + side[i][1] * k);
    },
    n, 1, lift, hint, { skirt, mirror },
  );
}

/* ------------------------------------------------------------------ greenhouse */

function buildGreenhouse(b, bags, paintTint, blackRoof) {
  const { s } = b;
  const zF = s.roof[0][0];
  const zR = s.roof[s.roof.length - 1][0];
  const breaks = [zF, s.header, s.pillar + 0.05, s.pillar - 0.05, s.sideEnd, s.rearHeader, s.glassEnd, zR].sort((x, y) => y - x);
  const zs = [];
  breaks.forEach((z, i) => {
    if (i === 0) return zs.push(z);
    const n = Math.max(1, Math.round((breaks[i - 1] - z) / 0.19));
    for (let k = 1; k <= n; k++) zs.push(lerp(breaks[i - 1], z, k / n));
  });

  // [fraction of roof half-width, height fraction]; the last two run down the side glass.
  const sect = [[0, 1], [0.36, 0.992], [0.72, 0.965], [0.94, 0.915], [1.04, 0.83], [null, 0.42], [null, 0]];
  const belt = (z) => Math.min(b.sh(z), b.roofC(z)) - 0.012;
  const taper = curve([[zF, 0.93], [s.header, 1], [s.sideEnd, 0.985], [zR, 0.86]]);
  const point = (i, z) => {
    const base = belt(z);
    const h = Math.max(0.0005, b.roofC(z) - base);
    const xb = s.beltHalf * b.half * taper(z);
    const xr = s.roofHalf * b.half * taper(z);
    const [fx, fy] = sect[i];
    const rail = xr * 1.04;
    const squash = smooth(0, 0.2, h);
    let x;
    if (fx === null) x = lerp(xb, rail, fy / 0.83) + 0.022 * Math.sin((fy / 0.83) * Math.PI) * squash;
    else x = lerp((fx / 1.04) * xb * 0.97, fx * xr, squash);
    const wrap = z > s.header ? smooth(s.header - 0.05, zF, z) * 0.17 : z < s.rearHeader ? -smooth(s.rearHeader, zR, z) * 0.1 : 0;
    return [x, base + h * fy, z - wrap * (x / xb) ** 2];
  };

  const h = sect.length;
  const at = (c) => (c < h ? [h - 1 - c, -1] : [c - h + 1, 1]);
  const grid = new Grid(
    h * 2 - 1,
    zs.length,
    (c, r) => {
      const [i, side] = at(c);
      const p = point(i, zs[r]);
      return [p[0] * side, p[1], p[2]];
    },
    (p) => [p[0], p[1] - 0.7, 0],
  );
  const skin = blackRoof ? bags.gloss : bags.paint;
  const band = (c) => Math.min(at(c)[0], at(c + 1)[0]);
  const pick = (c, r) => {
    const z = (zs[r] + zs[r + 1]) / 2;
    const k = band(c);
    if (k >= 4) {
      if (z < s.sideEnd) return bags.paint;
      return Math.abs(z - s.pillar) < 0.05 ? bags.gloss : bags.glass;
    }
    if (k === 3) return z > s.header ? bags.gloss : z < s.rearHeader ? bags.paint : skin;
    if (z > s.header) return bags.glass;
    if (z >= s.rearHeader) return skin;
    return z > s.glassEnd ? bags.glass : bags.paint;
  };
  grid.emit(pick, (p, bag) => (bag === bags.glass ? [0.05, 0.065, 0.08, 0.7] : bag === bags.gloss ? PALETTE.black : paintTint(p)));

  const sideAt = (z, f) => {
    const lo = f < 0.42;
    const a = point(lo ? 6 : 5, z);
    const c = point(lo ? 5 : 4, z);
    const t = lo ? f / 0.42 : (f - 0.42) / 0.41;
    return [lerp(a[0], c[0], t), lerp(a[1], c[1], t), lerp(a[2], c[2], t)];
  };
  const beltPath = [];
  const beltFront = lerp(s.header, zF, 0.72);
  for (let k = 0; k <= 7; k++) beltPath.push([lerp(beltFront, s.sideEnd, k / 7), 0.09]);
  strip(bags.gloss, PALETTE.black, sideAt, beltPath, 0.07, 0.006, HINT.side, { mirror: true });
  return { point, sideAt, beltFront };
}

/* ------------------------------------------------------------------ wheel openings and floor */

function buildArches(b, bags, paintTint, black) {
  const { s, archR, cat } = b;
  const n = 14;
  const lipW = black ? 0.085 : 0.028;
  for (const ax of [s.axF, s.axR]) {
    const ground = b.floor(ax) + 0.004;
    const path = [[archR, ground]];
    for (let i = 0; i <= n; i++) path.push([(i / n) * Math.PI, null]);
    path.push([archR, ground]);
    const at = (r, radius) => {
      if (r === 0 || r === path.length - 1) return [ax + (r === 0 ? radius : -radius), ground];
      const a = path[r][0];
      return [ax + radius * Math.cos(a), cat.wheel + radius * Math.sin(a)];
    };
    const surf = (z, y) => b.place(b.sideX(y, z), y, z)[0];
    const section = [
      [archR + lipW, 0.001],
      [archR + lipW * 0.72, b.lipOut * 0.85],
      [archR + 0.004, b.lipOut],
      [archR - 0.012, b.lipOut * 0.55],
      [archR - 0.012, -0.05],
    ];
    const outward = (p) => [0.6, (p[1] - cat.wheel) * 0.2, (p[2] - ax) * 0.2];
    const lip = new Grid(section.length, path.length, (c, r) => {
      const [z, y] = at(r, section[c][0]);
      return [surf(z, y) + section[c][1], y, z];
    }, outward);
    const deep = b.half - 0.44;
    const liner = new Grid(2, path.length, (c, r) => {
      const [z, y] = at(r, archR - 0.008);
      return [c === 0 ? surf(z, y) - 0.02 : deep, y, z];
    }, (p) => [0, cat.wheel - p[1], ax - p[2]]);
    for (const [g, bag, tint] of [
      [lip, black ? bags.trim : bags.paint, black ? () => PALETTE.plastic : paintTint],
      [liner, bags.trim, () => PALETTE.black],
    ]) {
      g.emit(() => bag, tint);
      const mirrored = new Grid(g.cols, g.rows, (c, r) => {
        const p = g.p[r * g.cols + c];
        return [-p[0], p[1], p[2]];
      }, (p) => (g === lip ? [-0.6, (p[1] - cat.wheel) * 0.2, (p[2] - ax) * 0.2] : [0, cat.wheel - p[1], ax - p[2]]));
      mirrored.emit(() => bag, tint);
    }
  }

  const tubTop = Math.min(b.sh(s.axF), b.sh(s.axR)) - 0.12;
  const base = b.floor(0);
  const back = -b.nose + 0.42;
  const front = b.nose - 0.42;
  bags.trim.add(box((b.half - 0.42) * 2, tubTop - base, front - back), PALETTE.black, M(0, (tubTop + base) / 2, (front + back) / 2));
  const mid = [s.axR + archR, s.axF - archR];
  bags.trim.add(box(b.width(0) * 1.9, 0.03, mid[1] - mid[0]), PALETTE.black, M(0, base + 0.02, (mid[0] + mid[1]) / 2));
  for (const sign of [1, -1]) {
    const inner = sign > 0 ? s.axF + archR : -(s.axR - archR);
    const outer = b.nose - 0.34;
    if (outer > inner) {
      const z = (sign * (inner + outer)) / 2;
      bags.trim.add(box(b.width(z) * 1.7, 0.03, outer - inner), PALETTE.black, M(0, b.floor(z) + 0.025, z));
    }
  }
}

/* ------------------------------------------------------------------ interior */

function buildInterior(b, bags) {
  const { s } = b;
  const beltY = b.sh(s.pillar);
  const roofY = b.roofC(s.pillar);
  const seatZ = s.pillar + 0.02;
  const x = b.half * 0.4;
  const top = Math.min(roofY - 0.13, beltY + 0.24);
  const rake = -0.24;
  bags.trim.pair(softBox(0.46, 0.5, 0.13, 0.05), PALETTE.seat, M(x, top - 0.3, seatZ, rake));
  bags.trim.pair(softBox(0.2, 0.5, 0.012, 0.03), PALETTE.seatAccent, M(x, top - 0.3, seatZ + 0.07, rake));
  bags.trim.pair(softBox(0.25, 0.16, 0.1, 0.035), PALETTE.seat, M(x, top - 0.02, seatZ - 0.075, rake));
  if (s === SHAPE.starter || s === SHAPE.offroad) {
    bags.trim.add(softBox(b.half * 1.35, 0.42, 0.14, 0.05), PALETTE.seat, M(0, beltY - 0.06, seatZ - 0.78, rake));
  }
  const dashZ = b.cabin.front - 0.03;
  bags.trim.add(softBox(b.half * 1.5, 0.16, 0.3, 0.05), PALETTE.trim, M(0, b.sh(dashZ) - 0.085, dashZ));
  bags.trim.add(new THREE.TorusGeometry(0.165, 0.014, 4, 14), PALETTE.trim, M(x, beltY - 0.02, dashZ - 0.28, -0.4));
}

/* ------------------------------------------------------------------ fascias, lights, aero */

function buildFront(b, bags, id) {
  const face = (xn, y) => b.onEnd(1, xn, y);
  const lo = b.floorC(b.nose);
  const hi = b.topC(b.nose);
  const Y = (t) => lerp(lo, hi, t);
  const opt = { mirror: true };
  const dark = (corners, nu = 4, nv = 2, both = true, color = PALETTE.black) =>
    panel(bags.trim, color, quadMap(face, corners), nu, nv, 0.004, HINT.front, { mirror: both, skirt: false });
  const slats = (x, y0, y1, n, color = PALETTE.gunmetal) => {
    for (let i = 0; i < n; i++) {
      const y = lerp(y0, y1, (i + 0.5) / n);
      strip(bags.metal, color, face, [[-x, y], [0, y], [x, y]], 0.011, 0.012, HINT.front, { steps: 3 });
    }
  };
  const lamp = (corners, drl, eyes, eyeSize = 0.034) => {
    panel(bags.gloss, PALETTE.black, quadMap(face, corners), 5, 2, 0.005, HINT.front, opt);
    for (const line of drl) strip(bags.glow, PALETTE.led, face, line, 0.014, 0.014, HINT.front, { mirror: true, steps: 2, scaleA: b.half });
    for (const [x, y] of eyes) {
      const p = face(x, y);
      bags.metal.pair(new THREE.CylinderGeometry(eyeSize * 1.28, eyeSize * 1.28, 0.02, 10), PALETTE.chrome, M(p[0], p[1], p[2] + 0.004, Math.PI / 2));
      bags.glow.pair(new THREE.CircleGeometry(eyeSize, 10), PALETTE.lamp, M(p[0], p[1], p[2] + 0.018));
    }
    panel(bags.glass, [0.5, 0.6, 0.7, 0.16], quadMap(face, corners), 5, 2, 0.03, HINT.front, opt);
  };

  if (id === "starter") {
    dark([[-0.62, Y(0.2)], [0.62, Y(0.2)], [0.54, Y(0.48)], [-0.54, Y(0.48)]], 8, 2, false);
    slats(0.56, Y(0.21), Y(0.47), 4);
    strip(bags.metal, PALETTE.chrome, face, [[-0.5, Y(0.68)], [0.5, Y(0.68)]], 0.014, 0.008, HINT.front, { steps: 6 });
    dark([[0.72, Y(0.2)], [0.93, Y(0.24)], [0.9, Y(0.4)], [0.72, Y(0.36)]]);
    lamp([[0.55, Y(0.62)], [0.985, Y(0.66)], [0.97, Y(0.9)], [0.58, Y(0.82)]], [[[0.6, Y(0.65)], [0.94, Y(0.69)], [0.95, Y(0.85)]]], [[0.68, Y(0.735)], [0.83, Y(0.77)]], 0.036);
  } else if (id === "sport") {
    dark([[-0.5, Y(0.14)], [0.5, Y(0.14)], [0.6, Y(0.52)], [-0.6, Y(0.52)]], 8, 3, false);
    slats(0.52, Y(0.16), Y(0.5), 5);
    dark([[0.66, Y(0.14)], [0.96, Y(0.2)], [0.93, Y(0.44)], [0.72, Y(0.36)]]);
    strip(bags.metal, PALETTE.gunmetal, face, [[0.68, Y(0.27)], [0.94, Y(0.32)]], 0.014, 0.014, HINT.front, opt);
    lamp([[0.54, Y(0.64)], [0.99, Y(0.7)], [0.98, Y(0.9)], [0.6, Y(0.78)]], [[[0.57, Y(0.665)], [0.96, Y(0.725)], [0.965, Y(0.86)]]], [[0.7, Y(0.74)], [0.84, Y(0.785)]], 0.028);
  } else if (id === "super") {
    dark([[0.34, Y(0.1)], [0.97, Y(0.16)], [0.95, Y(0.56)], [0.52, Y(0.44)]], 5, 3);
    strip(bags.paint, [1, 1, 1], face, [[0.42, Y(0.27)], [0.96, Y(0.36)]], 0.022, 0.02, HINT.front, { mirror: true, steps: 3, skirt: true });
    dark([[-0.3, Y(0.1)], [0.3, Y(0.1)], [0.38, Y(0.3)], [-0.38, Y(0.3)]], 4, 2, false);
    lamp([[0.5, Y(0.66)], [0.99, Y(0.72)], [0.97, Y(0.96)], [0.62, Y(0.8)]], [[[0.54, Y(0.69)], [0.8, Y(0.735)], [0.965, Y(0.9)]], [[0.8, Y(0.735)], [0.97, Y(0.755)]]], [[0.72, Y(0.785)], [0.86, Y(0.83)]], 0.022);
  } else if (id === "hyper") {
    dark([[0.2, Y(0.08)], [0.98, Y(0.12)], [0.96, Y(0.66)], [0.5, Y(0.42)]], 6, 3);
    strip(bags.trim, PALETTE.plastic, face, [[0.32, Y(0.22)], [0.97, Y(0.34)]], 0.02, 0.024, HINT.front, { mirror: true, steps: 3, skirt: true });
    strip(bags.paint, [1, 1, 1], face, [[0.58, Y(0.12)], [0.72, Y(0.5)]], 0.028, 0.028, HINT.front, { mirror: true, steps: 2, scaleA: b.half, skirt: true });
    lamp([[0.46, Y(0.72)], [0.99, Y(0.75)], [0.98, Y(0.96)], [0.6, Y(0.84)]], [[[0.49, Y(0.745)], [0.97, Y(0.785)]], [[0.62, Y(0.83)], [0.96, Y(0.93)]]], [[0.7, Y(0.81)], [0.8, Y(0.835)], [0.9, Y(0.86)]], 0.015);
  } else if (id === "drift") {
    dark([[-0.72, Y(0.1)], [0.72, Y(0.1)], [0.64, Y(0.5)], [-0.64, Y(0.5)]], 8, 3, false);
    panel(bags.metal, PALETTE.steel, quadMap(face, [[-0.5, Y(0.16)], [0.5, Y(0.16)], [0.5, Y(0.42)], [-0.5, Y(0.42)]]), 6, 1, 0.012, HINT.front);
    slats(0.49, Y(0.17), Y(0.41), 5, PALETTE.black);
    dark([[0.79, Y(0.14)], [0.97, Y(0.18)], [0.94, Y(0.46)], [0.78, Y(0.42)]]);
    lamp([[0.5, Y(0.64)], [0.99, Y(0.68)], [0.98, Y(0.88)], [0.52, Y(0.82)]], [[[0.54, Y(0.665)], [0.96, Y(0.7)]]], [[0.62, Y(0.75)], [0.78, Y(0.765)]], 0.036);
    for (const x of [0.3, -0.3]) bags.glow.add(box(0.05, 0.02, 0.01), PALETTE.red, M(x * b.half, Y(0.05), b.nose + 0.01));
  } else {
    dark([[-0.6, Y(0.46)], [0.6, Y(0.46)], [0.6, Y(0.84)], [-0.6, Y(0.84)]], 6, 2, false);
    for (let i = -4; i <= 4; i++) {
      strip(bags.gloss, PALETTE.plastic, face, [[i * 0.125, Y(0.47)], [i * 0.125, Y(0.83)]], 0.03, 0.022, HINT.front, { scaleA: b.half, skirt: true });
    }
    dark([[-0.97, Y(0.02)], [0.97, Y(0.02)], [0.97, Y(0.36)], [-0.97, Y(0.36)]], 8, 2, false, PALETTE.plastic);
    lamp([[0.67, Y(0.5)], [0.97, Y(0.5)], [0.97, Y(0.82)], [0.67, Y(0.82)]], [[[0.71, Y(0.54)], [0.71, Y(0.78)], [0.93, Y(0.78)], [0.93, Y(0.54)], [0.71, Y(0.54)]]], [[0.82, Y(0.66)]], 0.058);
    strip(bags.glow, PALETTE.amber, face, [[0.7, Y(0.42)], [0.94, Y(0.42)]], 0.03, 0.008, HINT.front, opt);
  }
}

function buildRear(b, bags, id) {
  const face = (xn, y) => b.onEnd(-1, xn, y);
  const lo = b.floorC(-b.nose);
  const hi = b.topC(-b.nose);
  const Y = (t) => lerp(lo, hi, t);
  const quad = (bag, color, corners, lift, nu = 4, nv = 2, mirror = true, skirt = false) =>
    panel(bag, color, quadMap(face, corners), nu, nv, lift, HINT.rear, { mirror, skirt });
  const led = (path, width, color = PALETTE.red, mirror = true, steps = 3) =>
    strip(bags.glow, color, face, path, width, 0.02, HINT.rear, { mirror, steps, scaleA: b.half });
  const lens = (corners, mirror = true, nu = 5) => {
    quad(bags.gloss, [0.035, 0.004, 0.005], corners, 0.008, nu, 2, mirror, true);
  };
  const diffuser = (x0, x1, top, fins) => {
    quad(bags.trim, PALETTE.black, [[-x0, Y(0)], [x0, Y(0)], [x1, Y(top)], [-x1, Y(top)]], 0.006, 8, 2, false);
    for (let i = 0; i < fins; i++) {
      const xn = lerp(-0.62, 0.62, fins === 1 ? 0.5 : i / (fins - 1));
      const p = face(xn, Y(0.05));
      const z = p[2];
      bags.trim.add(fin([[z + 0.42, lo - 0.11], [z - 0.05, lo - 0.02], [z - 0.05, Y(top * 0.72)], [z + 0.1, Y(top * 0.8)]], p[0], 0.014), PALETTE.plastic);
    }
  };

  if (id === "starter") {
    lens([[0.66, Y(0.56)], [0.985, Y(0.56)], [0.97, Y(0.93)], [0.7, Y(0.93)]]);
    led([[0.94, Y(0.6)], [0.72, Y(0.6)], [0.74, Y(0.89)], [0.93, Y(0.89)]], 0.026);
    led([[0.78, Y(0.745)], [0.93, Y(0.745)]], 0.05, PALETTE.redDim);
    diffuser(0.84, 0.78, 0.24, 2);
  } else if (id === "sport") {
    lens([[-0.97, Y(0.68)], [0.97, Y(0.68)], [0.95, Y(0.88)], [-0.95, Y(0.88)]], false, 14);
    led([[0.4, Y(0.75)], [0.94, Y(0.72)], [0.93, Y(0.84)], [0.44, Y(0.83)]], 0.02);
    led([[-0.38, Y(0.79)], [0.38, Y(0.79)]], 0.012, PALETTE.redDim, false, 6);
    diffuser(0.86, 0.74, 0.3, 4);
  } else if (id === "super") {
    quad(bags.trim, PALETTE.black, [[-0.9, Y(0.46)], [0.9, Y(0.46)], [0.94, Y(0.86)], [-0.94, Y(0.86)]], 0.005, 12, 2, false);
    for (let i = 0; i < 3; i++) strip(bags.metal, PALETTE.gunmetal, face, [[-0.5, Y(0.52 + i * 0.075)], [0.5, Y(0.52 + i * 0.075)]], 0.012, 0.014, HINT.rear, { steps: 5 });
    led([[0.44, Y(0.8)], [0.95, Y(0.8)], [0.93, Y(0.62)], [0.74, Y(0.62)]], 0.022);
    led([[-0.42, Y(0.8)], [0.42, Y(0.8)]], 0.01, PALETTE.redDim, false, 6);
    diffuser(0.92, 0.84, 0.4, 5);
  } else if (id === "hyper") {
    quad(bags.trim, PALETTE.black, [[-0.95, Y(0.4)], [0.95, Y(0.4)], [0.96, Y(0.9)], [-0.96, Y(0.9)]], 0.005, 12, 2, false);
    led([[-0.96, Y(0.84)], [0.96, Y(0.84)]], 0.016, PALETTE.red, false, 14);
    led([[0.95, Y(0.8)], [0.8, Y(0.58)], [0.58, Y(0.58)]], 0.016);
    for (let i = 0; i < 2; i++) strip(bags.metal, PALETTE.gunmetal, face, [[-0.5, Y(0.66 + i * 0.08)], [0.5, Y(0.66 + i * 0.08)]], 0.012, 0.014, HINT.rear, { steps: 5 });
    diffuser(0.95, 0.9, 0.4, 7);
  } else if (id === "drift") {
    for (const [a, c] of [[0.5, 0.7], [0.76, 0.96]]) {
      lens([[a, Y(0.64)], [c, Y(0.64)], [c + 0.01, Y(0.87)], [a + 0.04, Y(0.87)]], true, 2);
      led([[a + 0.03, Y(0.68)], [a + 0.06, Y(0.83)], [c - 0.02, Y(0.83)]], 0.022, PALETTE.red, true, 1);
    }
    quad(bags.trim, PALETTE.black, [[-0.46, Y(0.66)], [0.46, Y(0.66)], [0.5, Y(0.86)], [-0.5, Y(0.86)]], 0.005, 5, 1, false);
    diffuser(0.88, 0.8, 0.28, 4);
  } else {
    lens([[0.82, Y(0.42)], [0.98, Y(0.42)], [0.98, Y(0.88)], [0.82, Y(0.88)]], true, 2);
    led([[0.86, Y(0.46)], [0.86, Y(0.84)], [0.95, Y(0.84)], [0.95, Y(0.46)]], 0.022, PALETTE.red, true, 1);
    quad(bags.trim, PALETTE.plastic, [[-0.98, Y(0)], [0.98, Y(0)], [0.98, Y(0.28)], [-0.98, Y(0.28)]], 0.012, 8, 1, false, true);
  }
  const plateY = id === "offroad" ? Y(0.17) : id === "super" || id === "hyper" ? Y(0.47) : Y(0.48);
  const plateX = id === "offroad" ? -0.45 : 0;
  const p = face(plateX, plateY);
  bags.trim.add(box(0.5, 0.15, 0.03), PALETTE.black, M(p[0], plateY, p[2] - 0.012));
  return new THREE.Vector3(p[0], plateY, p[2] - 0.029);
}

function buildExhaust(b, bags, id) {
  const face = (xn, y) => b.onEnd(-1, xn, y);
  const lo = b.floorC(-b.nose);
  const layout = {
    starter: { at: [[0.5, 0.05]], r: 0.036, single: true },
    sport: { at: [[0.56, 0.06], [0.68, 0.065]], r: 0.038 },
    super: { at: [[0.12, 0.13], [0.24, 0.13]], r: 0.045, hot: true },
    hyper: { at: [[0.15, 0.2]], r: 0.075, hot: true },
    offroad: { at: [[0.62, -0.06]], r: 0.04, single: true },
    drift: { at: [[0.6, 0.04]], r: 0.066, single: true },
  }[id];
  const tips = [];
  for (const [xn, dy] of layout.at) {
    for (const side of layout.single ? [1] : [1, -1]) {
      const p = face(xn * side, Math.max(lo + dy, lo));
      const y = lo + dy;
      const z = p[2] - 0.03;
      const r = layout.r;
      const seg = 12;
      const can = new THREE.LatheGeometry(
        [[r * 0.8, 0.02], [r * 0.8, 0.16], [r * 0.9, 0.17], [r, 0.155], [r, 0]].map(([a, c]) => new THREE.Vector2(a, c)).reverse(),
        seg,
      );
      bags.metal.add(can, PALETTE.chrome, M(p[0], y, z + 0.1, -Math.PI / 2));
      const core = layout.hot ? bags.glow : bags.trim;
      core.add(new THREE.CircleGeometry(r * 0.8, seg), layout.hot ? PALETTE.heat : PALETTE.black, M(p[0], y, z + 0.04, 0, Math.PI));
      tips.push([p[0], y, z - 0.06]);
    }
  }
  return tips;
}

/** Outline of the nose (or tail) at height y, pushed out by `reach`, closed `depth` behind it. */
function endOutline(b, sign, y, reach, depth, spread = 1) {
  const pts = [];
  const n = 14;
  for (let i = 0; i <= n; i++) {
    const xn = lerp(-1, 1, i / n);
    const p = b.onEnd(sign, xn, y);
    pts.push([p[0] * spread, p[2] + sign * reach * (1 - 0.35 * xn * xn)]);
  }
  const back = pts[0][1] - sign * depth;
  pts.push([pts[n][0], back], [pts[0][0], back]);
  return pts;
}

function buildAero(b, bags, id, spoiler, kit) {
  const { s, nose } = b;
  const base = b.floorC(nose);
  const street = kit !== "stock";
  const splitter = { starter: 0, sport: 0.035, super: 0.06, hyper: 0.09, offroad: 0, drift: 0.06 }[id] + (street && id !== "offroad" ? 0.03 : 0);
  if (splitter > 0) {
    bags.gloss.add(plate(endOutline(b, 1, base + 0.03, splitter, 0.12, 1.01), base - 0.022, 0.02), PALETTE.black);
    if (id === "hyper" || id === "super" || id === "drift") {
      const p = b.onEnd(1, 0.98, base + 0.1);
      bags.gloss.pair(fin([[p[2] + 0.02, base - 0.02], [p[2] - 0.16, base - 0.02], [p[2] - 0.16, base + 0.2], [p[2] - 0.05, base + 0.13]], p[0] + 0.012, 0.014), PALETTE.black);
    }
    if (id === "hyper") {
      for (const lift of [0.09, 0.18]) {
        const q = b.onSide(nose - 0.24, base + lift + 0.05);
        bags.gloss.pair(box(0.11, 0.012, 0.16), PALETTE.black, M(q[0] + 0.02, q[1], q[2] - 0.02, -0.25, 0.4, 0.12));
      }
    }
  }

  if (id !== "offroad") {
    const z0 = s.axR + b.archR + 0.05;
    const z1 = s.axF - b.archR - 0.05;
    const reach = id === "starter" ? 0.012 : id === "hyper" || street ? 0.055 : 0.03;
    const out = [];
    for (let i = 0; i <= 8; i++) {
      const z = lerp(z0, z1, i / 8);
      out.push([b.sideX(b.floor(z) + 0.04, z) + reach * (1 - 0.45 * (i / 8)), z]);
    }
    out.push([b.half * 0.7, z1], [b.half * 0.7, z0]);
    const y = b.floor(0);
    bags.gloss.pair(plate(out, y - 0.016, 0.045), PALETTE.black);
    if (id === "hyper" || id === "super" || street) {
      const x = out[0][0] - 0.012;
      bags.gloss.pair(fin([[z0, y], [z0 + 0.34, y], [z0 + 0.06, y + 0.13], [z0, y + 0.13]], x, 0.012), PALETTE.black);
    }
  }

  const deckY = (z) => b.topY(0, z);
  const foil = (span, chord, x0, y, z, tilt, bag = bags.gloss, color = PALETTE.black) => {
    const sh = new THREE.Shape();
    const c = chord;
    sh.moveTo(0, 0);
    sh.quadraticCurveTo(c * 0.06, c * 0.11, c * 0.36, c * 0.1);
    sh.quadraticCurveTo(c * 0.75, c * 0.075, c, c * 0.085);
    sh.lineTo(c, c * 0.06);
    sh.quadraticCurveTo(c * 0.6, -c * 0.035, 0, 0);
    const g = new THREE.ExtrudeGeometry(sh, { depth: span, bevelEnabled: false, curveSegments: 4 });
    g.translate(-c / 2, 0, -span / 2);
    g.rotateY(Math.PI / 2);
    bag.add(g, color, M(x0, y, z, -tilt));
  };
  const wing = (span, chord, height, z, upright, swan) => {
    const y = deckY(z + 0.1) + height;
    foil(span, chord, 0, y, z, 0.16);
    const plateH = chord * 0.62;
    bags.gloss.pair(fin([[z + chord * 0.62, y + 0.05], [z - chord * 0.6, y + 0.09], [z - chord * 0.6, y - plateH + 0.05], [z + chord * 0.3, y - plateH + 0.05]], span / 2, 0.014), PALETTE.black);
    const foot = deckY(z + 0.12) - 0.02;
    const post = swan
      ? [[z + 0.3, foot], [z + 0.12, foot], [z + 0.05, y - 0.06], [z + 0.02, y + 0.012], [z + 0.13, y + 0.02], [z + 0.19, y - 0.05]]
      : [[z + 0.2, foot], [z + 0.02, foot], [z - 0.05, y + 0.012], [z + 0.07, y + 0.012]];
    bags.gloss.pair(fin(post, upright, 0.016), PALETTE.black);
  };
  const ducktail = (reach, rise) => {
    const z = -nose + 0.05;
    panel(bags.paint, [1, 1, 1], (u, v) => {
      const xn = lerp(-0.86, 0.86, u);
      const p = b.onTop(xn, lerp(z + 0.34, z, v));
      const lift = v * v * rise * (1 - 0.45 * Math.abs(xn) ** 3);
      return [p[0], p[1] + lift + 0.002, p[2] - v * v * reach];
    }, 10, 4, 0.004, HINT.top);
    panel(bags.gloss, PALETTE.black, (u, v) => {
      const xn = lerp(-0.86, 0.86, u);
      const p = b.onTop(xn, z);
      const lift = rise * (1 - 0.45 * Math.abs(xn) ** 3);
      return [p[0], lerp(p[1] + lift + 0.004, p[1] - 0.03, v), lerp(p[2] - reach - 0.002, p[2] - 0.015, v)];
    }, 10, 1, 0.001, HINT.rear, { skirt: false });
  };

  if (spoiler === "roof") {
    const z = s.rearHeader - 0.02;
    const y = b.roofC(z);
    const span = s.roofHalf * b.half * 1.8;
    foil(span, 0.3, 0, y - 0.012, z - 0.05, 0.02, bags.paint, [1, 1, 1]);
    bags.glow.add(box(0.26, 0.012, 0.012), PALETTE.red, M(0, y + 0.004, z - 0.205));
  } else if (spoiler === "lip") {
    ducktail(0.02, 0.05);
  } else if (spoiler === "duck") {
    ducktail(0.06, 0.12);
  } else if (spoiler === "wing") {
    wing(b.half * 1.78, 0.3, 0.27, -nose + 0.2, b.half * 0.52, false);
  } else if (spoiler === "bigwing") {
    wing(b.half * 1.92, 0.36, 0.32, -nose + 0.2, b.half * 0.42, true);
    foil(b.half * 1.88, 0.13, 0, deckY(-nose + 0.3) + 0.405, -nose + 0.01, 0.5);
  } else if (spoiler === "gt") {
    if (id === "offroad" || id === "starter") {
      const z = s.rearHeader + 0.02;
      const y = b.roofC(z);
      foil(b.half * 1.5, 0.27, 0, y + 0.16, z - 0.1, 0.14);
      bags.gloss.pair(fin([[z + 0.1, y - 0.03], [z - 0.06, y - 0.03], [z - 0.14, y + 0.17], [z - 0.04, y + 0.17]], b.half * 0.4, 0.016), PALETTE.black);
      bags.gloss.pair(fin([[z + 0.06, y + 0.22], [z - 0.26, y + 0.24], [z - 0.26, y + 0.07], [z, y + 0.07]], b.half * 0.75, 0.014), PALETTE.black);
    } else {
      wing(b.half * 1.84, 0.3, 0.34, -nose + 0.18, b.half * 0.46, true);
    }
  }
}

/* ------------------------------------------------------------------ panels, shut lines, mirrors */

function buildPanels(b, bags, id, house, paintTint) {
  const { s, nose } = b;
  const cowl = s.roof[0][0];
  const hoodFront = nose - 0.1;
  const hoodBack = cowl + 0.02;
  const hood = (u, v) => {
    const z = lerp(hoodBack, hoodFront, v);
    const edge = lerp(0.7, 0.6, v);
    return b.onTop(lerp(-edge, edge, u), z);
  };
  panel(bags.paint, paintTint, hood, 10, 6, 0.011, HINT.top);
  strip(bags.trim, PALETTE.black, (a, c) => b.onTop(a, c), [[-0.715, hoodBack], [-0.61, hoodFront + 0.012], [0.61, hoodFront + 0.012], [0.715, hoodBack]], 0.014, 0.002, HINT.top, { steps: 5, scaleA: b.half });
  panel(bags.trim, PALETTE.black, (u, v) => {
    const xn = lerp(-0.72, 0.72, u);
    return b.onTop(xn, hoodBack - 0.012 - 0.17 * xn * xn + lerp(0, -0.12, v));
  }, 8, 1, 0.008, HINT.top, { skirt: false });

  const deckFront = s.roof[s.roof.length - 1][0] - 0.03;
  const deckBack = -nose + 0.09;
  if (deckFront - deckBack > 0.12) {
    panel(bags.paint, paintTint, (u, v) => b.onTop(lerp(-0.74, 0.74, u), lerp(deckFront, deckBack, v)), 8, 3, 0.009, HINT.top);
    strip(bags.trim, PALETTE.black, (a, c) => b.onTop(a, c), [[-0.755, deckFront], [-0.755, deckBack], [0.755, deckBack], [0.755, deckFront]], 0.012, 0.002, HINT.top, { steps: 3, scaleA: b.half });
  }

  const side = (z, y) => b.onSide(z, y);
  const seam = (path, width = 0.009, steps = 4) => strip(bags.trim, PALETTE.black, side, path, width, 0.002, HINT.side, { mirror: true, steps });
  const doorF = Math.min(house.beltFront - 0.06, s.axF - b.archR - 0.09);
  const doorB = Math.max(s.pillar - (id === "starter" || id === "offroad" ? 0 : 0.16), s.axR + b.archR + 0.05);
  const low = b.floor(0) + (id === "offroad" ? 0.1 : 0.13);
  const beltAt = (z) => b.sh(z) - 0.02;
  seam([[doorF - 0.05, beltAt(doorF)], [doorF, lerp(low, beltAt(doorF), 0.45)], [doorF - 0.05, low], [doorB + 0.09, low], [doorB, lerp(low, beltAt(doorB), 0.4)], [doorB - 0.03, beltAt(doorB)]]);
  if (id === "offroad") {
    const end = s.axR + b.archR + 0.04;
    seam([[doorB - 0.02, low], [end, low], [end - 0.02, lerp(low, beltAt(end), 0.35)], [s.sideEnd + 0.05, beltAt(end) - 0.05], [s.sideEnd + 0.05, beltAt(end)]]);
  }
  const handleY = lerp(low, beltAt(doorB), 0.8);
  for (const z of id === "offroad" ? [doorB + 0.16, s.sideEnd + 0.22] : [doorB + 0.16]) {
    panel(bags.gloss, PALETTE.black, quadMap(side, [[z + 0.09, handleY - 0.012], [z - 0.09, handleY - 0.008], [z - 0.09, handleY + 0.016], [z + 0.09, handleY + 0.012]]), 2, 1, 0.022, HINT.side, { mirror: true });
  }
  if (id !== "offroad") {
    const cap = b.onSide(s.axR + 0.08, b.sh(s.axR) - 0.06);
    if (id === "starter" || id === "sport" || id === "drift") {
      bags.trim.add(new THREE.RingGeometry(0.062, 0.069, 14), PALETTE.black, M(cap[0] + 0.004, cap[1] - 0.0, cap[2], 0, Math.PI / 2));
    }
  }

  const vent = (corners, blades, bladeBag = bags.gloss, color = PALETTE.plastic) => {
    panel(bags.trim, PALETTE.black, quadMap(side, corners), 4, 3, 0.004, HINT.side, { mirror: true, skirt: false });
    const [a, c, d, e] = corners;
    for (let i = 1; i <= blades; i++) {
      const t = i / (blades + 1);
      strip(bladeBag, color, side, [[lerp(a[0], e[0], t), lerp(a[1], e[1], t)], [lerp(c[0], d[0], t), lerp(c[1], d[1], t)]], 0.018, 0.02, HINT.side, { mirror: true, steps: 2, skirt: true });
    }
  };
  const archB = s.axR + b.archR;
  const archF = s.axF - b.archR;
  if (id === "super") {
    vent([[archB + 0.5, 0.42], [archB + 0.07, 0.36], [archB + 0.1, 0.76], [archB + 0.3, 0.74]], 2);
    vent([[archF - 0.04, 0.42], [archF - 0.2, 0.36], [archF - 0.15, 0.56], [archF - 0.05, 0.6]], 1);
  } else if (id === "hyper") {
    vent([[archB + 0.74, 0.34], [archB + 0.07, 0.27], [archB + 0.09, 0.74], [archB + 0.36, 0.7]], 1, bags.paint, [1, 1, 1]);
    vent([[archF - 0.04, 0.3], [archF - 0.36, 0.24], [archF - 0.24, 0.58], [archF - 0.05, 0.62]], 2);
  } else if (id === "sport" || id === "drift") {
    vent([[archF - 0.05, 0.46], [archF - 0.17, 0.44], [archF - 0.19, 0.6], [archF - 0.06, 0.62]], 2);
  }

  if (id === "super" || id === "hyper") {
    const z = lerp(hoodBack, hoodFront, 0.52);
    panel(bags.trim, PALETTE.black, quadMap((a, c) => b.onTop(a, c), [[0.16, z - 0.08], [0.5, z - 0.02], [0.44, z + 0.16], [0.2, z + 0.13]]), 4, 2, 0.013, HINT.top, { mirror: true, skirt: false });
    strip(bags.paint, [1, 1, 1], (a, c) => b.onTop(a, c), [[0.19, z + 0.03], [0.46, z + 0.07]], 0.03, 0.026, HINT.top, { mirror: true, steps: 3, skirt: true });
    for (let i = 0; i < 4; i++) {
      const zz = lerp(s.glassEnd - 0.1, s.roof[s.roof.length - 1][0] + 0.26, i / 3);
      const y = b.roofC(zz);
      bags.gloss.add(softBox(b.half * lerp(0.78, 0.6, i / 3), 0.022, 0.1, 0.008), PALETTE.black, M(0, y + 0.012, zz, 0.02));
    }
  }
  if (id === "hyper") {
    const z = -0.02;
    const y = b.roofC(z);
    const g = new THREE.CylinderGeometry(0.05, 0.12, 0.62, 10, 1);
    g.rotateX(-Math.PI / 2);
    bags.gloss.add(g, PALETTE.black, M(0, y + 0.005, z - 0.33, -0.09, 0, 0, 1.25, 0.8, 1));
    bags.trim.add(new THREE.CircleGeometry(0.1, 10), [0.002, 0.002, 0.003], M(0, y + 0.012, z - 0.018, 0, 0, 0, 1.25, 0.75, 1));
    bags.gloss.add(fin([[-0.75, b.roofC(-0.75) - 0.02], [-2.05, b.roofC(-2.05)], [-2.1, b.roofC(-2.05) + 0.2], [-1.75, b.roofC(-1.75) + 0.14]], 0, 0.014), PALETTE.black);
  }
  if (id === "drift") {
    const z = lerp(hoodBack, hoodFront, 0.42);
    for (let i = 0; i < 3; i++) {
      strip(bags.trim, PALETTE.black, (a, c) => b.onTop(a, c), [[0.2, z + i * 0.07], [0.48, z + i * 0.07 + 0.02]], 0.026, 0.014, HINT.top, { mirror: true, steps: 3 });
    }
  }

  const mz = house.beltFront - 0.16;
  const root = house.sideAt(mz, 0.1);
  const big = id === "offroad" ? 1.25 : id === "super" || id === "hyper" ? 0.88 : 1;
  const mx = root[0] + 0.13;
  const my = root[1] + 0.055 * big;
  const pod = new THREE.SphereGeometry(1, 10, 6);
  bags.paint.pair(pod, [1, 1, 1], M(mx, my, root[2], 0, 0.12, 0, 0.1 * big, 0.062 * big, 0.055));
  bags.metal.pair(new THREE.CircleGeometry(1, 10), PALETTE.chrome, M(mx, my, root[2] - 0.05, 0, Math.PI - 0.12, 0, 0.083 * big, 0.048 * big, 1));
  bags.gloss.pair(tube([root[0] - 0.02, root[1] - 0.005, root[2]], [mx - 0.03, my - 0.03, root[2]], 0.013, 5), PALETTE.black);
}

function buildOffroadKit(b, bags) {
  const { s, nose } = b;
  const y0 = b.floorC(nose);
  const hoop = b.onEnd(1, 0, y0 + 0.2)[2] + 0.075;
  const r = 0.028;
  const x = b.half * 0.5;
  for (const [p, q] of [
    [[-x, y0 + 0.02, hoop], [-x * 0.82, y0 + 0.56, hoop + 0.0]],
    [[x, y0 + 0.02, hoop], [x * 0.82, y0 + 0.56, hoop + 0.0]],
    [[-x * 0.82, y0 + 0.56, hoop], [x * 0.82, y0 + 0.56, hoop]],
    [[-x * 1.55, y0 + 0.2, hoop - 0.03], [x * 1.55, y0 + 0.2, hoop - 0.03]],
  ]) bags.gloss.add(tube(p, q, r), PALETTE.plastic);
  bags.metal.add(box(b.half * 0.86, 0.02, 0.36), PALETTE.steel, M(0, y0 - 0.04, nose - 0.13, 0.42));
  for (const px of [-0.16, 0.16]) {
    bags.gloss.add(new THREE.CylinderGeometry(0.085, 0.07, 0.07, 12), PALETTE.black, M(px, y0 + 0.44, hoop + 0.05, Math.PI / 2));
    bags.glow.add(new THREE.CircleGeometry(0.068, 12), PALETTE.lamp, M(px, y0 + 0.44, hoop + 0.088));
  }

  const roofX = s.roofHalf * b.half * 0.86;
  const zA = s.header - 0.2;
  const zB = s.rearHeader + 0.25;
  const top = b.roofC(-0.8);
  bags.gloss.pair(tube([roofX, top + 0.035, zA], [roofX, top + 0.035, zB], 0.018, 6), PALETTE.plastic);
  for (let i = 0; i < 5; i++) {
    const z = lerp(zA - 0.05, zB + 0.05, i / 4);
    bags.gloss.add(box(roofX * 2, 0.02, 0.05), PALETTE.plastic, M(0, top + 0.035, z));
  }
  const barZ = s.header - 0.04;
  const barY = b.roofC(barZ) + 0.075;
  bags.gloss.add(softBox(roofX * 2, 0.085, 0.075, 0.02), PALETTE.black, M(0, barY, barZ));
  const pods = 8;
  for (let i = 0; i < pods; i++) {
    const px = lerp(-roofX + 0.08, roofX - 0.08, i / (pods - 1));
    bags.glow.add(new THREE.PlaneGeometry(0.105, 0.05), PALETTE.lamp, M(px, barY, barZ + 0.039));
  }
  bags.gloss.pair(box(0.03, 0.09, 0.04), PALETTE.plastic, M(roofX - 0.06, barY - 0.06, barZ));

  const stepX = b.sideX(b.floor(0) + 0.05, 0) + 0.045;
  const zs = [s.axR + b.archR + 0.08, s.axF - b.archR - 0.08];
  bags.gloss.pair(tube([stepX, b.floor(0) - 0.03, zs[0]], [stepX, b.floor(0) - 0.03, zs[1]], 0.036), PALETTE.plastic);
  for (const z of zs) bags.gloss.pair(tube([stepX, b.floor(0) - 0.03, z + (z > 0 ? -0.1 : 0.1)], [stepX - 0.16, b.floor(0) + 0.03, z + (z > 0 ? -0.1 : 0.1)], 0.02, 5), PALETTE.plastic);

  const back = b.onEnd(-1, 0, b.shC(-nose) - 0.2)[2];
  const cy = b.shC(-nose) - 0.13;
  const spare = new THREE.LatheGeometry(
    [[0.33, 0], [0.37, 0.05], [0.37, 0.15], [0.33, 0.2]].map(([a, c]) => new THREE.Vector2(a, c)),
    20,
  );
  bags.trim.add(spare, PALETTE.trim, M(0, cy, back, -Math.PI / 2));
  const cover = new THREE.LatheGeometry([[0.33, 0.2], [0.27, 0.212], [0.24, 0.2], [0.001, 0.206]].map(([a, c]) => new THREE.Vector2(a, c)), 20);
  bags.paint.add(cover, [0.85, 0.85, 0.85], M(0, cy, back, -Math.PI / 2));
}

/* ------------------------------------------------------------------ wheels */

const AXLE = new THREE.Matrix4().makeRotationZ(-Math.PI / 2);

function lathe(points, seg) {
  return new THREE.LatheGeometry(points.map(([r, a]) => new THREE.Vector2(r, a)), seg);
}

/** Wheel parts with the axle on X and the outer face towards +X. */
function buildWheelGeometry(R, w, rimRatio, style, knobbly) {
  const rr = R * rimRatio;
  const seg = 22;
  const e = w / 2;
  const tyre = new Bag();
  const g = knobbly ? 0.02 : 0.009;
  const rubber = [0.028, 0.028, 0.03];
  tyre.add(
    lathe(
      [
        [rr * 0.99, -e * 0.9], [lerp(rr, R, 0.45), -e], [R * 0.965, -e * 0.92], [R, -e * 0.74],
        [R, -e * 0.34], [R - g, -e * 0.3], [R - g, -e * 0.18], [R, -e * 0.14],
        [R, e * 0.14], [R - g, e * 0.18], [R - g, e * 0.3], [R, e * 0.34],
        [R, e * 0.74], [R * 0.965, e * 0.92], [lerp(rr, R, 0.45), e], [rr * 0.99, e * 0.9],
      ],
      seg,
    ),
    rubber,
    AXLE,
  );
  const blocks = knobbly ? 18 : 22;
  for (let i = 0; i < blocks; i++) {
    for (const side of [-1, 1]) {
      const a = ((i + (side > 0 ? 0.5 : 0)) / blocks) * Math.PI * 2;
      if (knobbly) {
        const m = new THREE.Matrix4().makeRotationX(a).multiply(M(side * e * 0.8, R - 0.004, 0));
        tyre.add(box(w * 0.26, 0.04, 0.085), [0.034, 0.034, 0.036], m);
      } else {
        const m = new THREE.Matrix4().makeRotationX(a).multiply(M(side * e * 0.55, R + 0.0015, 0, -Math.PI / 2, 0, side * 0.35));
        tyre.add(new THREE.PlaneGeometry(w * 0.19, 0.012), [0.004, 0.004, 0.005], m);
      }
    }
  }

  const alloy = new Bag();
  const tone = { split5: PALETTE.alloy, multi: PALETTE.alloy, blade: PALETTE.gunmetal, mesh: PALETTE.bronze, deep: PALETTE.gunmetal, rally: PALETTE.steel }[style];
  const lipTone = style === "deep" ? PALETTE.chrome : tone;
  const dish = style === "deep" ? -e * 0.1 : e * 0.5;
  alloy.add(lathe([[rr * 1.035, e * 0.86], [rr * 1.03, e * 0.97], [rr * 0.97, e * 0.95], [rr * 0.93, e * 0.72]].reverse(), seg), lipTone, AXLE);
  alloy.add(lathe([[rr * 0.93, -e * 0.85], [rr * 0.93, e * 0.72]].reverse(), seg), style === "deep" ? PALETTE.alloy : PALETTE.gunmetal, AXLE);

  const hubFace = dish - w * (style === "deep" ? 0.02 : 0.1);
  /** Bevelled bar from hub to rim. Angles in radians, `twist` leans it for lattice designs. */
  const spoke = (angle, w0, w1, twist = 0, depth = 0.035) => {
    const rows = [[rr * 0.16, w0, hubFace], [rr * 0.55, lerp(w0, w1, 0.4), lerp(hubFace, dish, 0.35)], [rr * 0.945, w1, dish]];
    const grid = new Grid(5, 3, (c, r) => {
      const [rad, wid, x] = rows[r];
      const [off, down] = [[-0.5, depth], [-0.5, 0.006], [0, 0], [0.5, 0.006], [0.5, depth]][c];
      const a = angle + twist * (r / 2);
      const t = off * wid;
      return [x - down, rad * Math.cos(a) - t * Math.sin(a), rad * Math.sin(a) + t * Math.cos(a)];
    }, () => [1, 0, 0]);
    grid.emit(() => alloy, () => tone);
  };
  const ring = (n, fn) => {
    for (let i = 0; i < n; i++) fn((i / n) * Math.PI * 2);
  };
  if (style === "split5") {
    ring(5, (a) => {
      spoke(a - 0.1, 0.034, 0.026, -0.12);
      spoke(a + 0.1, 0.034, 0.026, 0.12);
    });
  } else if (style === "multi") {
    ring(10, (a) => spoke(a, 0.03, 0.022));
  } else if (style === "blade") {
    ring(7, (a) => {
      spoke(a, 0.045, 0.024, 0.3);
      spoke(a + 0.1, 0.02, 0.016, 0.5);
    });
  } else if (style === "mesh") {
    ring(8, (a) => {
      spoke(a, 0.02, 0.018, 0.4, 0.028);
      spoke(a, 0.02, 0.018, -0.4, 0.028);
    });
  } else if (style === "deep") {
    ring(6, (a) => spoke(a, 0.06, 0.05));
  } else {
    const face = new THREE.Shape();
    face.absarc(0, 0, rr * 0.945, 0, Math.PI * 2);
    ring(8, (a) => {
      const hole = new THREE.Path();
      hole.absarc(Math.cos(a) * rr * 0.64, Math.sin(a) * rr * 0.64, rr * 0.15, 0, Math.PI * 2, true);
      face.holes.push(hole);
    });
    const disc = new THREE.ExtrudeGeometry(face, { depth: 0.02, bevelEnabled: false, curveSegments: 7 });
    disc.rotateY(Math.PI / 2);
    alloy.add(disc, tone, M(dish - 0.03));
  }
  alloy.add(new THREE.CylinderGeometry(rr * 0.17, rr * 0.22, 0.04, 10), tone, M(hubFace - 0.012).multiply(AXLE));
  alloy.add(new THREE.CylinderGeometry(rr * 0.1, rr * 0.1, 0.012, 8), PALETTE.black, M(hubFace + 0.012).multiply(AXLE));

  const discX = -e * 0.12;
  const discR = rr * 0.8;
  alloy.add(lathe([[discR, -0.012], [discR, 0.012], [discR * 0.52, 0.012], [discR * 0.5, 0.03], [0.01, 0.03]], 20), PALETTE.steel, M(discX).multiply(AXLE));

  const caliper = new Bag();
  const arc = new THREE.Shape();
  arc.absarc(0, 0, discR * 1.06, -0.48, 0.48, false);
  arc.absarc(0, 0, discR * 0.66, 0.4, -0.4, true);
  const block = new THREE.ExtrudeGeometry(arc, { depth: 0.075, bevelEnabled: false, curveSegments: 4 });
  block.rotateY(Math.PI / 2);
  caliper.add(block, [1, 1, 1], M(discX - 0.035, 0, 0, Math.PI * 0.16));
  return { tyre: tyre.build(), alloy: alloy.build(), caliper: caliper.build() };
}

/* ------------------------------------------------------------------ textures and materials */

let shared = null;

/** Small HDR street scene used only for reflections; the runtime ships no environment map. */
function makeReflection() {
  const w = 256;
  const h = 128;
  const data = new Uint16Array(w * h * 4);
  const half = THREE.DataUtils.toHalfFloat;
  const one = half(1);
  for (let y = 0; y < h; y++) {
    const el = (y + 0.5) / h - 0.5;
    for (let x = 0; x < w; x++) {
      const az = (x + 0.5) / w;
      let r, g, b;
      if (el < 0) {
        const t = Math.pow(clamp(-el * 2, 0, 1), 0.5);
        r = lerp(0.3, 0.05, t);
        g = lerp(0.31, 0.052, t);
        b = lerp(0.33, 0.06, t);
      } else {
        const t = Math.pow(clamp(el * 2, 0, 1), 0.55);
        r = lerp(1.25, 0.3, t);
        g = lerp(1.25, 0.46, t);
        b = lerp(1.2, 0.8, t);
        const slot = Math.floor(az * 26);
        const skyline = 0.018 + 0.05 * Math.abs(Math.sin(slot * 12.9898) * 43758.5453 % 1);
        if (el < skyline) {
          r *= 0.3;
          g *= 0.32;
          b *= 0.36;
        }
        const cloud = 0.5 * smooth(0.4, 1, Math.sin(az * 18.8 + el * 9) * Math.sin(az * 6.3 - el * 22 + 1.4)) * smooth(0.04, 0.12, el);
        r += cloud;
        g += cloud;
        b += cloud * 0.95;
        const key = 9 * gauss(az - 0.3, 0.035) * gauss(el - 0.27, 0.05);
        const fill = 2.2 * smooth(0.075, 0.06, Math.abs(((az + 0.25) % 0.5) - 0.25)) * smooth(0.035, 0.02, Math.abs(el - 0.36));
        r += key + fill;
        g += key * 0.94 + fill;
        b += key * 0.82 + fill;
      }
      const i = (y * w + x) * 4;
      data[i] = half(r);
      data[i + 1] = half(g);
      data[i + 2] = half(b);
      data[i + 3] = one;
    }
  }
  const tex = new THREE.DataTexture(data, w, h, THREE.RGBAFormat, THREE.HalfFloatType);
  tex.mapping = THREE.EquirectangularReflectionMapping;
  tex.colorSpace = THREE.LinearSRGBColorSpace;
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearFilter;
  tex.wrapS = THREE.RepeatWrapping;
  tex.needsUpdate = true;
  return tex;
}

/** Soft rounded footprint, white with alpha, for the contact shadow and neon pool. */
function makeFootprint() {
  const n = 64;
  const data = new Uint8Array(n * n * 4);
  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++) {
      const u = Math.abs((x + 0.5) / n - 0.5) * 2;
      const v = Math.abs((y + 0.5) / n - 0.5) * 2;
      const d = Math.hypot(Math.max(0, u - 0.42), Math.max(0, v - 0.62) * 1.5) / 0.58;
      const a = smooth(1, 0, d);
      const i = (y * n + x) * 4;
      data[i] = data[i + 1] = data[i + 2] = 255;
      data[i + 3] = Math.round(a * 255);
    }
  }
  const tex = new THREE.DataTexture(data, n, n, THREE.RGBAFormat);
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearFilter;
  tex.needsUpdate = true;
  return tex;
}

function sharedAssets() {
  if (shared) return shared;
  const envMap = makeReflection();
  const std = (o) => new THREE.MeshStandardMaterial({ vertexColors: true, envMap, ...o });
  shared = {
    envMap,
    footprint: makeFootprint(),
    trim: std({ metalness: 0.05, roughness: 0.72, envMapIntensity: 0.6 }),
    gloss: std({ metalness: 0.2, roughness: 0.22 }),
    metal: std({ metalness: 0.95, roughness: 0.26 }),
    alloy: std({ metalness: 0.88, roughness: 0.32 }),
    rubber: std({ metalness: 0, roughness: 0.92, envMapIntensity: 0.5 }),
    glass: new THREE.MeshPhysicalMaterial({
      vertexColors: true, transparent: true, metalness: 0, roughness: 0.05, clearcoat: 1, clearcoatRoughness: 0.03,
      ior: 1.52, envMap, envMapIntensity: 1.2, depthWrite: false,
    }),
    glow: new THREE.MeshBasicMaterial({ vertexColors: true }),
    calipers: new Map(),
    contact: null,
  };
  shared.contact = new THREE.MeshBasicMaterial({
    map: shared.footprint, color: 0x000000, transparent: true, opacity: 0.62, depthWrite: false,
    polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
  });
  for (const m of [shared.trim, shared.gloss, shared.metal, shared.alloy, shared.rubber, shared.glass]) m.userData.env = m.envMapIntensity;
  return shared;
}

const TINTS = { smoke: 0x6a7078, limo: 0x15181c, ice: 0x6fc3ff, amber: 0xffa040 };
const tintCache = new Map();
/** Window glass, shared between cars that chose the same tint. */
function tintedGlass(id) {
  const base = sharedAssets().glass;
  if (!TINTS[id]) return base;
  if (!tintCache.has(id)) {
    const m = base.clone();
    m.color.setHex(TINTS[id]);
    m.userData.env = base.userData.env * (id === "limo" ? 0.6 : 0.9);
    tintCache.set(id, m);
  }
  return tintCache.get(id);
}

function caliperMaterial(hex) {
  const s = sharedAssets();
  if (!s.calipers.has(hex)) {
    const m = new THREE.MeshStandardMaterial({ color: hex, metalness: 0.25, roughness: 0.38, envMap: s.envMap });
    m.userData.env = 1;
    s.calipers.set(hex, m);
  }
  return s.calipers.get(hex);
}

/** The reflection map is a daylight scene, so dim it to match whatever sky the scene is using. */
function matchSky(_renderer, scene, _camera, _geometry, material) {
  if (material.userData.env === undefined) return;
  const sky = scene.background?.isColor ? scene.background : scene.fog?.color;
  const lum = sky ? 0.2126 * sky.r + 0.7152 * sky.g + 0.0722 * sky.b : 0.7;
  material.envMapIntensity = material.userData.env * clamp(0.18 + Math.sqrt(lum) * 0.92, 0.3, 1.05);
}

/* ------------------------------------------------------------------ assembly */

const bodyCache = new Map();
const wheelCache = new Map();

function bodyAssets(id, spoiler, kit, blackRoof) {
  const key = `${id}|${spoiler}|${kit}|${blackRoof}`;
  if (bodyCache.has(key)) return bodyCache.get(key);
  const cat = CATEGORY[id];
  const s = SHAPE[id];
  const wide = kit === "wide";
  const b = makeBody(cat, s, wide);
  const bags = {
    paint: new Bag(), gloss: new Bag(), trim: new Bag(), metal: new Bag(), glass: new Bag(true), glow: new Bag(),
  };
  const base = b.floorC(0);
  // Baked occlusion: sills and the undersides of the fascias sit in the car's own shade.
  const paintTint = (p) => {
    const v = lerp(0.42, 1, smooth(base - 0.02, base + 0.3, p[1]));
    return [v, v, v];
  };
  buildShell(b, bags, paintTint);
  const house = buildGreenhouse(b, bags, paintTint, blackRoof);
  buildArches(b, bags, paintTint, id === "offroad" || wide);
  buildInterior(b, bags);
  buildPanels(b, bags, id, house, paintTint);
  buildFront(b, bags, id);
  const plateAt = buildRear(b, bags, id);
  const tips = buildExhaust(b, bags, id);
  buildAero(b, bags, id, spoiler, kit);
  if (id === "offroad") buildOffroadKit(b, bags);
  const geometry = {};
  for (const [name, bag] of Object.entries(bags)) geometry[name] = bag.build();
  const assets = { b, geometry, plateAt, tips };
  bodyCache.set(key, assets);
  return assets;
}

function wheelAssets(id, rear, style) {
  const key = `${id}|${rear}|${style}`;
  if (!wheelCache.has(key)) {
    const s = SHAPE[id];
    wheelCache.set(key, buildWheelGeometry(CATEGORY[id].wheel, rear ? s.tyreR : s.tyreF, s.rim, style, id === "offroad"));
  }
  return wheelCache.get(key);
}

function hash(str) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) h = Math.imul(h ^ str.charCodeAt(i), 16777619);
  return h >>> 0;
}

function plateTexture(text) {
  if (typeof document === "undefined") return null;
  const c = document.createElement("canvas");
  c.width = 256;
  c.height = 72;
  const ctx = c.getContext("2d");
  if (!ctx) return null;
  ctx.fillStyle = "#d9dde2";
  ctx.fillRect(0, 0, 256, 72);
  ctx.strokeStyle = "#1b2230";
  ctx.lineWidth = 5;
  ctx.strokeRect(5, 5, 246, 62);
  if (text) {
    ctx.fillStyle = "#1b2230";
    ctx.font = "bold 50px sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(String(text).slice(0, 8), 128, 39, 220);
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

const plateMaterials = new Map();
function plateMaterial(text) {
  const key = text || "";
  if (!plateMaterials.has(key)) {
    plateMaterials.set(key, new THREE.MeshStandardMaterial({ color: 0xb8bcc2, map: plateTexture(key), roughness: 0.55, metalness: 0.05 }));
  }
  return plateMaterials.get(key);
}

let flameGeometry = null;
let flameMaterial = null;
function buildFlame(tips) {
  if (!flameGeometry) {
    const bag = new Bag(true);
    const cone = (r, len, base, tip) => {
      const g = new THREE.ConeGeometry(r, len, 10, 3, true);
      g.translate(0, len / 2, 0);
      const start = bag.p.length / 3;
      bag.add(g, [1, 1, 1, 1], M(0, 0, 0, -Math.PI / 2));
      for (let v = start; v < bag.p.length / 3; v++) {
        const t = clamp(-bag.p[v * 3 + 2] / len, 0, 1);
        for (let k = 0; k < 4; k++) bag.c[v * 4 + k] = lerp(base[k], tip[k], t);
      }
    };
    cone(0.15, 1.75, [0.1, 0.55, 2.6, 0.85], [0.18, 0.08, 1.4, 0]);
    cone(0.085, 1.0, [1.8, 2.8, 3.6, 1], [0.2, 0.9, 3, 0.1]);
    flameGeometry = bag.build();
    flameMaterial = new THREE.MeshBasicMaterial({
      vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true, fog: false,
    });
  }
  const flame = new THREE.Group();
  flame.name = "nitroFlame";
  const xs = tips.map((t) => t[0]);
  const jets = xs.length <= 2 ? tips : [tips.filter((t) => t[0] > 0), tips.filter((t) => t[0] < 0)].map((side) => [
    side.reduce((a, t) => a + t[0], 0) / side.length, side[0][1], side[0][2],
  ]);
  for (const [x, y, z] of jets) {
    const m = new THREE.Mesh(flameGeometry, flameMaterial);
    m.position.set(x, y, z);
    if (jets.length === 1) m.scale.set(1.3, 1.3, 1.08);
    flame.add(m);
  }
  flame.visible = false;
  return flame;
}

const RIM_BY_OPTION = { mesh: "mesh", deep: "deep", rally: "rally" };
const SPOILER_BY_OPTION = { lip: "lip", gt: "gt" };
let brakeMat = null;
/** Soft red bloom laid over the tail lamps while braking. */
function brakeMaterial() {
  brakeMat ??= new THREE.MeshBasicMaterial({
    map: sharedAssets().footprint, color: new THREE.Color(3.2, 0.12, 0.06), transparent: true, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true, blending: THREE.AdditiveBlending,
  });
  return brakeMat;
}
const flatPlane = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
const plateGeometry = new THREE.PlaneGeometry(0.46, 0.125).rotateY(Math.PI);

/**
 * Build one car.
 *
 * userData:
 *   wheels  [frontL, frontR, rearL, rearR] hub groups. `hub.userData.spin` is the rotating assembly;
 *           the caliper stays on the hub. Euler order is ZYX, so spinning the hub itself is also safe.
 *   flame   nitro jets, hidden until `.visible` is set
 *   brakes  brake-lamp glow, hidden until `.visible` is set
 *   dims    { l, w, h, ride, wheel }
 */
export function buildCarMesh(carDef, customization = {}) {
  const options = customization || {};
  const id = CATEGORY[carDef?.category] ? carDef.category : "starter";
  const cat = CATEGORY[id];
  const s = SHAPE[id];
  const seed = hash(carDef?.id || id);
  const mats = sharedAssets();

  const spoiler = SPOILER_BY_OPTION[options.spoiler] || FACTORY_SPOILER[id];
  const kit = options.kit === "street" || options.kit === "wide" ? options.kit : "stock";
  const blackRoof = id !== "offroad" && (seed >>> 3) % 3 === 0;
  const { b, geometry, plateAt, tips } = bodyAssets(id, spoiler, kit, blackRoof);

  const paint = new THREE.Color(options.paint || carDef?.paints?.[0] || "#d9dee7");
  // Lacquer deepens the pigment under it: colours grow richer while white stays white.
  for (const k of ["r", "g", "b"]) paint[k] = paint[k] ** 1.55 * 0.82;
  const paintMat = new THREE.MeshPhysicalMaterial({
    color: paint, vertexColors: true,
    // Metallic base under a hard, polished clear coat: broad soft colour with sharp reflections on top.
    metalness: 0.5, roughness: 0.34, clearcoat: 1, clearcoatRoughness: 0.06,
    envMap: mats.envMap,
  });
  paintMat.userData.ssr = 0.4;
  paintMat.userData.env = 1.7;

  const group = new THREE.Group();
  group.name = `car:${carDef?.id || id}`;
  const add = (geo, mat, cast) => {
    if (!geo) return null;
    const mesh = new THREE.Mesh(geo, mat);
    mesh.castShadow = cast;
    mesh.receiveShadow = cast;
    mesh.onBeforeRender = matchSky;
    group.add(mesh);
    return mesh;
  };
  add(geometry.paint, paintMat, true);
  add(geometry.gloss, mats.gloss, true);
  add(geometry.trim, mats.trim, true);
  add(geometry.metal, mats.metal, false);
  add(geometry.glow, mats.glow, false);
  const glass = add(geometry.glass, tintedGlass(options.tint), false);
  glass.renderOrder = 3;

  const tag = new THREE.Mesh(plateGeometry, plateMaterial(options.plate));
  tag.position.copy(plateAt);
  group.add(tag);

  const styles = FACTORY_RIMS[id];
  const style = RIM_BY_OPTION[options.wheels] || styles[seed % styles.length];
  const caliperMat = caliperMaterial(id === "offroad" || id === "starter" ? "#5b6068" : CALIPERS[(seed >>> 5) % CALIPERS.length]);
  const wheels = [];
  for (const rear of [false, true]) {
    const parts = wheelAssets(id, rear, style);
    const tread = rear ? s.tyreR : s.tyreF;
    const z = rear ? s.axR : s.axF;
    const camber = s.camber[rear ? 1 : 0];
    for (const side of [-1, 1]) {
      const hub = new THREE.Group();
      hub.rotation.order = "ZYX";
      const poke = b.sideX(cat.wheel + b.archR - 0.02, z) + b.lipOut * 0.6;
      hub.position.set(side * (poke - tread / 2 - 0.004), cat.wheel, z);
      hub.rotation.z = side * camber;
      const spin = new THREE.Group();
      hub.add(spin);
      const part = (geo, mat, parent, cast) => {
        const m = new THREE.Mesh(geo, mat);
        if (side < 0) m.rotation.y = Math.PI;
        m.castShadow = cast;
        m.onBeforeRender = matchSky;
        parent.add(m);
      };
      part(parts.tyre, mats.rubber, spin, true);
      part(parts.alloy, mats.alloy, spin, false);
      part(parts.caliper, caliperMat, hub, false);
      hub.userData.spin = spin;
      group.add(hub);
      wheels.push(hub);
    }
  }

  const contact = new THREE.Mesh(flatPlane, mats.contact);
  contact.scale.set(cat.w * 1.42, 1, cat.l * 1.2);
  contact.position.y = 0.012;
  contact.renderOrder = 1;
  group.add(contact);

  if (options.neon && options.neon.toLowerCase() !== "#000000") {
    const color = new THREE.Color(options.neon);
    const light = new THREE.PointLight(color, 2.6, 6, 1.6);
    light.position.set(0, 0.16, 0);
    const pool = new THREE.Mesh(
      flatPlane,
      new THREE.MeshBasicMaterial({
        map: mats.footprint, color, transparent: true, opacity: 0.75, depthWrite: false, blending: THREE.AdditiveBlending,
        polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3,
      }),
    );
    pool.scale.set(cat.w * 1.85, 1, cat.l * 1.3);
    pool.position.y = 0.02;
    pool.renderOrder = 2;
    const tubeMat = new THREE.MeshBasicMaterial({ color: color.clone().multiplyScalar(2) });
    const length = s.axF - s.axR - b.archR * 2 - 0.1;
    const tubeGeo = new THREE.BoxGeometry(0.02, 0.016, length);
    for (const side of [-1, 1]) {
      const bar = new THREE.Mesh(tubeGeo, tubeMat);
      bar.position.set(side * (b.width(0) * 0.95), b.floorC(0) - 0.026, (s.axF + s.axR) / 2);
      group.add(bar);
    }
    group.add(light, pool);
  }

  const flame = buildFlame(tips);
  group.add(flame);

  const brakes = new THREE.Group();
  for (const side of [-1, 1]) {
    const lamp = new THREE.Mesh(flatPlane, brakeMaterial());
    lamp.rotation.x = -Math.PI / 2;
    lamp.position.set(side * cat.w * 0.36, cat.ride + cat.h * 0.36, -cat.l / 2 - 0.06);
    lamp.scale.set(0.62, 1, 0.42);
    brakes.add(lamp);
  }
  brakes.visible = false;
  group.add(brakes);

  group.rotation.order = "YXZ";
  group.userData.brakes = brakes;
  group.userData.wheels = wheels;
  group.userData.flame = flame;
  group.userData.dims = cat;
  return group;
}
