export const TAU = Math.PI * 2;

export function clamp(v, a, b) {
  return Math.max(a, Math.min(b, v));
}

export function lerp(a, b, t) {
  return a + (b - a) * t;
}

export function damp(current, target, lambda, dt) {
  return lerp(current, target, 1 - Math.exp(-lambda * dt));
}

export function wrapAngle(a) {
  while (a > Math.PI) a -= TAU;
  while (a < -Math.PI) a += TAU;
  return a;
}

export function hypot2(x, z) {
  return Math.hypot(x, z);
}

export function mulberry32(seed) {
  let t = seed >>> 0;
  return function rand() {
    t += 0x6d2b79f5;
    let r = Math.imul(t ^ (t >>> 15), 1 | t);
    r ^= r + Math.imul(r ^ (r >>> 7), 61 | r);
    return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
  };
}

export function hashString(str) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export class Spline {
  constructor(points, closed = true) {
    this.points = points.map((p) =>
      Array.isArray(p) ? { x: p[0], y: p[1] ?? 0, z: p[2] } : { x: p.x, y: p.y ?? 0, z: p.z },
    );
    this.closed = closed;
    this.seg = [];
    this.length = 0;
    const n = this.points.length;
    const last = closed ? n : n - 1;
    for (let i = 0; i < last; i++) {
      const a = this.points[i];
      const b = this.points[(i + 1) % n];
      const len = Math.hypot(b.x - a.x, b.z - a.z) || 0.0001;
      this.seg.push({ a, b, len, start: this.length });
      this.length += len;
    }
  }

  sample(dist) {
    if (this.closed) {
      dist = ((dist % this.length) + this.length) % this.length;
    } else {
      dist = clamp(dist, 0, this.length);
    }
    let s = this.seg[this.seg.length - 1];
    for (const seg of this.seg) {
      if (dist <= seg.start + seg.len) {
        s = seg;
        break;
      }
    }
    const t = (dist - s.start) / s.len;
    const x = lerp(s.a.x, s.b.x, t);
    const y = lerp(s.a.y, s.b.y, t);
    const z = lerp(s.a.z, s.b.z, t);
    const tx = (s.b.x - s.a.x) / s.len;
    const tz = (s.b.z - s.a.z) / s.len;
    return { x, y, z, tx, tz, heading: Math.atan2(tx, tz), dist };
  }

  closest(x, z) {
    let best = { distSq: Infinity, along: 0, point: this.points[0], heading: 0 };
    for (const seg of this.seg) {
      const vx = seg.b.x - seg.a.x;
      const vz = seg.b.z - seg.a.z;
      const wx = x - seg.a.x;
      const wz = z - seg.a.z;
      const t = clamp((wx * vx + wz * vz) / (seg.len * seg.len), 0, 1);
      const px = seg.a.x + vx * t;
      const pz = seg.a.z + vz * t;
      const dx = x - px;
      const dz = z - pz;
      const d2 = dx * dx + dz * dz;
      if (d2 < best.distSq) {
        best = {
          distSq: d2,
          along: seg.start + seg.len * t,
          point: { x: px, y: lerp(seg.a.y, seg.b.y, t), z: pz },
          heading: Math.atan2(vx, vz),
          lateral: (dx * vz - dz * vx) / seg.len,
        };
      }
    }
    best.distance = Math.sqrt(best.distSq);
    return best;
  }

  curvature(along, look = 12) {
    const a = this.sample(along);
    const b = this.sample(along + look);
    return Math.abs(wrapAngle(b.heading - a.heading)) / look;
  }
}

export function heightAt(kind, x, z) {
  switch (kind) {
    case "neon":
      return 0.4 + Math.sin(x * 0.01) * 0.25 + (z < -150 ? -1.8 : 0);
    case "dust":
      return 2 + Math.sin(x * 0.02) * 3 + Math.cos(z * 0.018) * 2.4 + mesa(x, z);
    case "hills":
      return 4 + Math.sin(x * 0.015) * 6 + Math.cos(z * 0.013) * 5 + Math.sin((x + z) * 0.03) * 1.5 - lake(x + 20, z - 10) * 2.4;
    case "frost":
      return 3 + Math.abs(Math.sin(x * 0.012)) * 8 + Math.abs(Math.cos(z * 0.011)) * 6 - lake(x, z) * 3.2;
    case "industrial":
      return 0.3 + (Math.abs(z) < 18 ? -0.8 : 0) + (z < -145 ? -1.1 : 0);
    case "quarter":
      return 0.5 + Math.sin(x * 0.02) * 0.18 + Math.cos(z * 0.018) * 0.14;
    case "canyon":
      return 6 + Math.abs(Math.sin(x * 0.011)) * 10 + Math.abs(Math.cos(z * 0.01)) * 8 + ridge(x, z);
    case "port":
      return 0.32 + (z < -150 ? -1.5 : 0) + Math.sin(x * 0.02) * 0.08;
    case "crown":
      return 5 + Math.sin(x * 0.014) * 5 + Math.cos(z * 0.012) * 4 + Math.sin((x - z) * 0.02) * 1.4;
    case "palm":
      return 0.38 + Math.sin(x * 0.012) * 0.2 + (z < -145 ? -1.6 : 0);
    default:
      return 0.4;
  }
}

function mesa(x, z) {
  const d = Math.hypot(x - 80, z + 40);
  return d < 70 ? (70 - d) * 0.08 : 0;
}

function lake(x, z) {
  const d = Math.hypot(x, z);
  return d < 55 ? 1 : 0;
}

function ridge(x, z) {
  const d = Math.abs(z - Math.sin(x * 0.02) * 40);
  return d < 28 ? (28 - d) * 0.18 : 0;
}
