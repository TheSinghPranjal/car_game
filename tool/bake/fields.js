// Tileable noise and the shared finishing step that turns height into normals, occlusion and dirt.
import { mulberry32 } from "/assets/runtime/js/math.js";

export const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);
export const step = (a, b, v) => {
  const t = clamp01((v - a) / (b - a));
  return t * t * (3 - 2 * t);
};

/** Gradient noise in about [-1, 1]. `fx` and `fy` are whole cells across the tile, so it always wraps. */
export function noise(w, h, fx, fy, octaves, seed, gain = 0.5) {
  const out = new Float32Array(w * h);
  let amp = 1;
  let total = 0;
  for (let o = 0; o < octaves; o++, fx *= 2, fy *= 2, amp *= gain) {
    if (fx * 2 > w || fy * 2 > h) break;
    total += amp;
    const rng = mulberry32(seed * 7919 + o * 104729 + 1);
    const gx = new Float32Array(fx * fy);
    const gy = new Float32Array(fx * fy);
    for (let i = 0; i < gx.length; i++) {
      const a = rng() * Math.PI * 2;
      gx[i] = Math.cos(a);
      gy[i] = Math.sin(a);
    }
    for (let y = 0; y < h; y++) {
      const py = (y / h) * fy;
      const y0 = Math.floor(py);
      const ty = py - y0;
      const v = ty * ty * ty * (ty * (ty * 6 - 15) + 10);
      const r0 = y0 * fx;
      const r1 = ((y0 + 1) % fy) * fx;
      for (let x = 0; x < w; x++) {
        const px = (x / w) * fx;
        const x0 = Math.floor(px);
        const x1 = (x0 + 1) % fx;
        const tx = px - x0;
        const u = tx * tx * tx * (tx * (tx * 6 - 15) + 10);
        const a = gx[r0 + x0] * tx + gy[r0 + x0] * ty;
        const b = gx[r0 + x1] * (tx - 1) + gy[r0 + x1] * ty;
        const c = gx[r1 + x0] * tx + gy[r1 + x0] * (ty - 1);
        const d = gx[r1 + x1] * (tx - 1) + gy[r1 + x1] * (ty - 1);
        const top = a + (b - a) * u;
        out[y * w + x] += (top + (c + (d - c) * u - top) * v) * amp * 1.5;
      }
    }
  }
  for (let i = 0; i < out.length; i++) out[i] /= total;
  return out;
}

/** White noise in [-1, 1]. */
export function speckle(n, seed) {
  const rng = mulberry32(seed);
  return Float32Array.from({ length: n }, () => rng() * 2 - 1);
}

/** Cell noise. edge: distance to the nearest border, near: to the nearest centre, id: a random number per cell. */
export function cells(w, h, cx, cy, seed, { warp = null, bend = 0 } = {}) {
  const rng = mulberry32(seed);
  const px = new Float32Array(cx * cy);
  const py = new Float32Array(cx * cy);
  const rand = new Float32Array(cx * cy);
  for (let i = 0; i < px.length; i++) {
    px[i] = 0.1 + rng() * 0.8;
    py[i] = 0.1 + rng() * 0.8;
    rand[i] = rng();
  }
  const near = new Float32Array(w * h);
  const edge = new Float32Array(w * h);
  const id = new Float32Array(w * h);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const k = y * w + x;
      const shift = warp ? warp[k] * bend : 0;
      const u = (x / w) * cx + shift;
      const v = (y / h) * cy - shift;
      const u0 = Math.floor(u);
      const v0 = Math.floor(v);
      let f1 = 9;
      let f2 = 9;
      let best = 0;
      for (let j = -1; j <= 1; j++) {
        for (let i = -1; i <= 1; i++) {
          const c = ((((v0 + j) % cy) + cy) % cy) * cx + ((((u0 + i) % cx) + cx) % cx);
          const d = Math.hypot(u0 + i + px[c] - u, v0 + j + py[c] - v);
          if (d < f1) {
            f2 = f1;
            f1 = d;
            best = c;
          } else if (d < f2) f2 = d;
        }
      }
      near[k] = f1;
      edge[k] = f2 - f1;
      id[k] = rand[best];
    }
  }
  return { near, edge, id };
}

function blur(src, w, h, r) {
  const pass = (from, n, stride, lines, lineStride) => {
    const to = new Float32Array(from.length);
    for (let l = 0; l < lines; l++) {
      const base = l * lineStride;
      let sum = 0;
      for (let i = -r; i <= r; i++) sum += from[base + ((i + n) % n) * stride];
      for (let i = 0; i < n; i++) {
        to[base + i * stride] = sum / (2 * r + 1);
        sum += from[base + ((i + r + 1) % n) * stride] - from[base + ((i - r + n) % n) * stride];
      }
    }
    return to;
  };
  let a = src;
  for (let k = 0; k < 2; k++) a = pass(pass(a, w, 1, h, w), h, w, w, 1);
  return a;
}

/** A surface being baked: sRGB colour 0-255, and height, roughness and metalness 0-1. */
export class Surface {
  constructor(w, h = w) {
    this.w = w;
    this.h = h;
    this.color = new Float32Array(w * h * 3);
    this.height = new Float32Array(w * h).fill(0.5);
    this.rough = new Float32Array(w * h).fill(0.9);
    this.metal = new Float32Array(w * h);
  }

  static fromCanvas({ color, data }) {
    const s = new Surface(color.width, color.height);
    const read = (c) => c.getContext("2d").getImageData(0, 0, c.width, c.height).data;
    const c = read(color);
    const d = data && read(data);
    for (let i = 0; i < s.height.length; i++) {
      for (let k = 0; k < 3; k++) s.color[i * 3 + k] = c[i * 4 + k];
      if (d) {
        s.height[i] = d[i * 4] / 255;
        s.rough[i] = d[i * 4 + 1] / 255;
        s.metal[i] = d[i * 4 + 2] / 255;
      }
    }
    return s;
  }

  /** Calls `fn(i, x, y)` for every texel; it returns [r, g, b, height, roughness]. */
  fill(fn) {
    for (let y = 0, i = 0; y < this.h; y++) {
      for (let x = 0; x < this.w; x++, i++) {
        const v = fn(i, x, y);
        this.color[i * 3] = v[0];
        this.color[i * 3 + 1] = v[1];
        this.color[i * 3 + 2] = v[2];
        this.height[i] = v[3];
        this.rough[i] = v[4];
      }
    }
    return this;
  }

  /** Fine grit and large stains for drawn surfaces. Glass and other smooth parts stay clean. */
  weather(seed, { grit = 0.05, stain = 0.12 } = {}) {
    const { w, h } = this;
    const unit = Math.max(1, Math.round(w / h));
    const fine = noise(w, h, 96 * unit, 96, 3, seed, 0.7);
    const broad = noise(w, h, 3 * unit, 3, 5, seed + 1);
    for (let i = 0; i < fine.length; i++) {
      const dull = step(0.25, 0.6, this.rough[i]);
      this.height[i] += fine[i] * grit * dull;
      this.rough[i] = clamp01(this.rough[i] + (fine[i] * 0.08 + broad[i] * 0.12) * dull);
      const v = 1 + (fine[i] * 0.1 + broad[i] * stain * 1.6) * (0.25 + 0.75 * dull);
      for (let k = 0; k < 3; k++) this.color[i * 3 + k] *= v;
    }
    return this;
  }

  /**
   * depth: how far the height range stands out, in texels. reach: occlusion radius in texels.
   * dirt: how much of the occlusion is also burnt into the colour.
   */
  bake({ depth = 6, reach = 10, occlusion = 2.2, dirt = 0.5 } = {}) {
    const { w, h, height: H } = this;
    const near = blur(H, w, h, Math.max(1, Math.round(reach / 4)));
    const far = blur(H, w, h, reach);
    const color = new ImageData(w, h);
    const normal = new ImageData(w, h);
    const orm = new ImageData(w, h);
    for (let y = 0, i = 0; y < h; y++) {
      const up = ((y + h - 1) % h) * w;
      const down = ((y + 1) % h) * w;
      for (let x = 0; x < w; x++, i++) {
        const j = i * 4;
        const buried = Math.max(0, near[i] - H[i]) + Math.max(0, far[i] - H[i]);
        const ao = 1 / (1 + buried * occlusion * 1.6);
        // Raised edges catch wear and light.
        const worn = Math.min(0.12, Math.max(0, H[i] - near[i]) * 0.6);
        const shade = (1 - dirt + dirt * ao) * (1 + worn);
        const nx = (H[y * w + ((x + w - 1) % w)] - H[y * w + ((x + 1) % w)]) * depth * 0.5;
        const ny = (H[down + x] - H[up + x]) * depth * 0.5;
        const len = Math.hypot(nx, ny, 1);
        for (let k = 0; k < 3; k++) color.data[j + k] = this.color[i * 3 + k] * shade;
        normal.data[j] = (nx / len) * 127.5 + 127.5;
        normal.data[j + 1] = (ny / len) * 127.5 + 127.5;
        normal.data[j + 2] = (1 / len) * 127.5 + 127.5;
        orm.data[j] = ao * 255;
        orm.data[j + 1] = clamp01(this.rough[i]) * 255;
        orm.data[j + 2] = clamp01(this.metal[i]) * 255;
        color.data[j + 3] = normal.data[j + 3] = orm.data[j + 3] = 255;
      }
    }
    return { color, normal, orm };
  }
}
