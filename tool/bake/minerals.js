// Natural and laid surfaces built from noise: ground, roads, paving, bark, rock, leaves and water.
import { hashString, mulberry32 } from "/assets/runtime/js/math.js";
import { cells, clamp01, noise, speckle, step, Surface } from "./fields.js";

const mix = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const N = 1024;

/** Thin wandering cracks, 0 to 1, kept to patches so they never cover the whole tile. */
function cracks(n, count, seed, { width = 0.03, spread = 0.1 } = {}) {
  const warp = noise(n, n, count * 2, count * 2, 4, seed, 0.6);
  const web = cells(n, n, count, count, seed + 1, { warp, bend: 0.35 }).edge;
  const patch = noise(n, n, 3, 3, 3, seed + 2);
  return web.map((e, i) => (1 - step(width * 0.3, width, e)) * step(-spread, spread + 0.15, patch[i]));
}

const GROUND = {
  grass() {
    const s = new Surface(N);
    const rng = mulberry32(41);
    const c = document.createElement("canvas");
    c.width = c.height = N;
    const ctx = c.getContext("2d", { willReadFrequently: true });
    ctx.fillStyle = "rgb(70,0,0)";
    ctx.fillRect(0, 0, N, N);
    // Red holds the blade's height, green picks its tone.
    ctx.lineWidth = 2;
    for (let k = 0; k < 70000; k++) {
      const x = rng() * N;
      const y = rng() * N;
      const a = rng() * Math.PI * 2;
      const len = 6 + rng() * 14;
      const lift = 60 + (k / 70000) * 130 + rng() * 60;
      ctx.strokeStyle = `rgb(${lift},${rng() * 255},0)`;
      for (const dx of x < 24 ? [0, N] : x > N - 24 ? [0, -N] : [0]) {
        for (const dy of y < 24 ? [0, N] : y > N - 24 ? [0, -N] : [0]) {
          ctx.beginPath();
          ctx.moveTo(x + dx, y + dy);
          ctx.quadraticCurveTo(x + dx + Math.cos(a) * len * 0.6, y + dy + Math.sin(a) * len * 0.6, x + dx + Math.cos(a + 0.5) * len, y + dy + Math.sin(a + 0.5) * len);
          ctx.stroke();
        }
      }
    }
    const d = ctx.getImageData(0, 0, N, N).data;
    const broad = noise(N, N, 4, 4, 4, 42);
    const dry = noise(N, N, 7, 7, 4, 43);
    s.fill((i) => {
      const lift = d[i * 4] / 255;
      const tone = d[i * 4 + 1] / 255;
      let c = mix([68, 84, 46], [122, 138, 78], clamp01(lift * 0.75 + tone * 0.3 + broad[i] * 0.35));
      c = mix(c, [158, 148, 86], step(0.12, 0.7, dry[i]) * 0.55 * (0.5 + tone * 0.5));
      return [...c, 0.2 + lift * 0.7 + broad[i] * 0.15, 0.95];
    });
    return s.bake({ depth: 3, reach: 6, occlusion: 1.6, dirt: 0.6 });
  },

  sand() {
    const s = new Surface(N);
    const bend = noise(N, N, 3, 3, 4, 51);
    const broad = noise(N, N, 2, 2, 5, 52);
    const grit = speckle(N * N, 53);
    const pebbles = cells(N, N, 60, 60, 54);
    s.fill((i, x, y) => {
      // Wind ripples, a whole number of them so they wrap.
      const wave = Math.sin(((y / N) * 34 + (x / N) * 5) * Math.PI * 2 + bend[i] * 9);
      const ripple = Math.pow(wave * 0.5 + 0.5, 1.6) * step(-0.35, 0.25, broad[i]);
      const stone = pebbles.id[i] > 0.965 ? 1 - step(0.12, 0.26, pebbles.near[i]) : 0;
      let c = mix([184, 150, 102], [218, 188, 138], clamp01(0.45 + ripple * 0.35 + broad[i] * 0.6));
      c = c.map((v) => v + grit[i] * 9);
      return [...mix(c, [128, 104, 80], stone * 0.8), 0.4 + ripple * 0.3 + broad[i] * 0.1 + stone * 0.3 + grit[i] * 0.015, 0.95];
    });
    return s.bake({ depth: 9, reach: 10, occlusion: 1.2, dirt: 0.35 });
  },

  concrete() {
    const s = new Surface(N);
    const broad = noise(N, N, 3, 3, 6, 61);
    const stain = noise(N, N, 5, 5, 5, 62, 0.6);
    const fine = noise(N, N, 128, 128, 2, 63);
    const grit = speckle(N * N, 64);
    const crack = cracks(N, 7, 65, { width: 0.03, spread: -0.02 });
    const slabs = Array.from({ length: 16 }, ((r) => () => r() * 2 - 1)(mulberry32(66)));
    s.fill((i, x, y) => {
      const cell = N / 4;
      const jx = Math.min(x % cell, cell - (x % cell));
      const jy = Math.min(y % cell, cell - (y % cell));
      const joint = 1 - step(1.5, 4, Math.min(jx, jy));
      const slab = slabs[Math.floor(y / cell) * 4 + Math.floor(x / cell)];
      const v = 134 + slab * 7 + broad[i] * 30 + fine[i] * 9 + grit[i] * 7;
      let c = mix([v, v * 0.985, v * 0.95], [84, 78, 70], step(0.1, 0.6, stain[i]) * 0.5);
      c = mix(c, [52, 50, 47], Math.max(joint * 0.75, crack[i] * 0.7));
      return [...c, 0.6 + slab * 0.015 + fine[i] * 0.04 + grit[i] * 0.02 - joint * 0.45 - crack[i] * 0.35, 0.86 + stain[i] * 0.1];
    });
    return s.bake({ depth: 6, reach: 8, occlusion: 1.6 });
  },

  gravel() {
    const s = new Surface(N);
    const big = cells(N, N, 64, 64, 71);
    const small = cells(N, N, 150, 150, 72);
    const broad = noise(N, N, 3, 3, 5, 73);
    const oil = noise(N, N, 4, 4, 4, 74);
    s.fill((i) => {
      const chunk = big.id[i] > 0.55 ? step(0, 0.35, big.edge[i]) : 0;
      const chip = step(0, 0.4, small.edge[i]);
      const tone = chunk > 0.3 ? big.id[i] * 1.8 - 0.8 : small.id[i];
      const v = 84 + tone * 62 + broad[i] * 34;
      const c = mix([v, v * 0.97, v * 0.9], [46, 42, 38], step(0.05, 0.55, oil[i]) * 0.55);
      return [...c, 0.2 + chip * 0.3 + chunk * 0.45, 0.9];
    });
    return s.bake({ depth: 5, reach: 6, occlusion: 1.8, dirt: 0.7 });
  },

  cobble() {
    const s = new Surface(N);
    const sett = cells(N, N, 56, 56, 81);
    const broad = noise(N, N, 3, 3, 5, 82);
    const fine = noise(N, N, 100, 100, 3, 83);
    const moss = noise(N, N, 5, 5, 5, 84, 0.6);
    s.fill((i) => {
      const dome = step(0.02, 0.4, sett.edge[i]);
      const v = 104 + sett.id[i] * 52 + broad[i] * 26 + fine[i] * 12;
      let c = mix([74, 66, 55], [v * 1.02, v * 0.96, v * 0.87], step(0.05, 0.22, sett.edge[i]));
      c = mix(c, [84, 92, 54], (1 - dome) * step(0, 0.4, moss[i]) * 0.7);
      return [...c, 0.2 + dome * 0.55 + sett.id[i] * 0.1 + fine[i] * 0.05, 0.92 - dome * 0.16];
    });
    return s.bake({ depth: 7, reach: 8, occlusion: 1.6, dirt: 0.6 });
  },

  redrock() {
    const s = new Surface(N);
    const warp = noise(N, N, 3, 3, 5, 91);
    const broad = noise(N, N, 4, 4, 6, 92, 0.55);
    const fine = noise(N, N, 64, 64, 4, 93, 0.6);
    const stones = cells(N, N, 80, 80, 94);
    const crack = cracks(N, 9, 95, { width: 0.05, spread: 0.02 });
    s.fill((i, x, y) => {
      const band = Math.sin(((y / N) * 5 + (x / N) * 2) * Math.PI * 2 + warp[i] * 10) * 0.5 + 0.5;
      const stone = stones.id[i] > 0.8 ? step(0.05, 0.35, stones.edge[i]) : 0;
      let c = mix([146, 82, 52], [190, 122, 82], clamp01(band * 0.6 + broad[i] * 0.6 + 0.2));
      c = mix(c, [120, 70, 50], stone * (stones.id[i] - 0.6) * 1.6);
      c = mix(c, [80, 44, 32], crack[i] * 0.7).map((v) => v * (1 + fine[i] * 0.16));
      return [...c, 0.45 + broad[i] * 0.3 + fine[i] * 0.12 + stone * 0.3 - crack[i] * 0.3, 0.93];
    });
    return s.bake({ depth: 9, reach: 10, occlusion: 1.6, dirt: 0.55 });
  },

  snow() {
    const s = new Surface(N);
    const drift = noise(N, N, 3, 4, 5, 101);
    const wind = noise(N, N, 6, 40, 4, 102);
    const grit = speckle(N * N, 103);
    s.fill((i) => {
      const lift = clamp01(0.5 + drift[i] * 0.7 + wind[i] * 0.25);
      const spark = grit[i] > 0.985 ? 10 : 0;
      return [...mix([196, 210, 226], [240, 244, 248], lift).map((v) => v + spark + grit[i] * 3), lift * 0.7 + grit[i] * 0.01, 0.82 - lift * 0.1];
    });
    return s.bake({ depth: 16, reach: 14, occlusion: 0.8, dirt: 0.3 });
  },
};

/** One tile is the full carriageway wide and 18 m long: two centre dashes. Returns the maps plus a mask of the paint. */
function road(kind) {
  const s = new Surface(N);
  const seed = hashString(`road:${kind}`) % 1000;
  const broad = noise(N, N, 3, 4, 5, seed);
  const mid = noise(N, N, 12, 18, 4, seed + 1);
  const wear = noise(N, N, 40, 60, 4, seed + 2, 0.7);
  const grit = speckle(N * N, seed + 3);
  const loose = kind === "sand" || kind === "snow" || kind === "ice";
  const stones = cells(N, N, 220, 330, seed + 4);
  const crack = cracks(N, kind === "ice" ? 6 : 5, seed + 5, { width: 0.018, spread: 0 });
  const sealed = cracks(N, 3, seed + 6, { width: 0.02, spread: 0 });
  const glow = new ImageData(N, N);
  const base = { asphalt: [98, 100, 104], wet: [62, 66, 72], sand: [176, 146, 102], snow: [212, 221, 231], ice: [158, 190, 210] }[kind];
  // Squares cut out and relaid, as [x, y, width, height] shares of the tile.
  const patches = loose ? [] : [[0.55, 0.62, 0.3, 0.13], [0.1, 0.28, 0.2, 0.09]];
  s.fill((i, x, y) => {
    const u = (x + 0.5) / N;
    const v = (y + 0.5) / N;
    // Two lanes, two wheel tracks each.
    let track = 0;
    for (const t of [0.17, 0.35, 0.65, 0.83]) track = Math.max(track, 1 - step(0.015, 0.06, Math.abs(u - t + broad[i] * 0.012)));
    const verge = 1 - step(0, 0.07, Math.min(u, 1 - u) + mid[i] * 0.02);
    let tone = 1 + broad[i] * 0.16 + mid[i] * 0.12;
    let height = 0.5;
    let rough;
    let c;
    if (loose) {
      const rut = track * (kind === "ice" ? 0.3 : 1);
      c = mix(base, kind === "sand" ? [128, 104, 76] : [150, 164, 180], rut * 0.45);
      height += mid[i] * 0.22 + wear[i] * 0.08 - rut * 0.18 + grit[i] * 0.02;
      rough = kind === "ice" ? 0.14 + clamp01(mid[i] + 0.1) * 0.4 : 0.9 - rut * 0.15;
      if (kind === "ice") {
        c = mix(c, [226, 238, 246], Math.max(crack[i], clamp01(mid[i]) * 0.6));
        height -= crack[i] * 0.1 + mid[i] * 0.16;
      }
      c = c.map((k) => k * tone + grit[i] * 6);
    } else {
      const chip = step(0.05, 0.5, stones.edge[i]);
      let patch = 0;
      let seam = 0;
      for (const [px, py, pw, ph] of patches) {
        const inside = Math.min(u - px, px + pw - u, (v - py) * 1.5, (py + ph - v) * 1.5);
        if (inside > 0) patch = 1;
        seam = Math.max(seam, 1 - step(0.002, 0.005, Math.abs(inside)));
      }
      tone *= 1 - track * 0.15 - patch * 0.1;
      c = base.map((k) => k * tone * (0.86 + stones.id[i] * 0.28) + grit[i] * 5);
      c = mix(c, [120, 112, 98], verge * 0.4);
      const tar = Math.max(sealed[i], seam);
      c = mix(c, [30, 31, 34], Math.max(tar * 0.45, crack[i] * 0.45 * (1 - patch)));
      height += chip * 0.16 * (1 - track * 0.5) + stones.id[i] * 0.06 - crack[i] * 0.25 * (1 - patch) + tar * 0.05 + patch * 0.03;
      rough = 0.92 - track * 0.12 - tar * 0.3;
      if (kind === "wet") {
        // Standing water collects in the wheel tracks and low spots.
        const pool = step(-0.05, 0.25, broad[i] + track * 0.22 + mid[i] * 0.3);
        rough = 0.5 - pool * 0.42;
        height = 0.5 + (height - 0.5) * (1 - pool * 0.9);
        c = c.map((k) => k * (1 - pool * 0.25));
      }
    }
    const inLine = (a, b) => step(a - 0.001, a + 0.001, u) * (1 - step(b - 0.001, b + 0.001, u));
    const edge = Math.max(inLine(0.024, 0.036), inLine(0.964, 0.976));
    const dash = inLine(0.494, 0.506) * (v < 0.2 || (v >= 0.5 && v < 0.7) ? 1 : 0);
    const line = Math.max(edge, dash);
    if (line > 0) {
      const kept = line * (loose ? 0.35 + clamp01(wear[i] + 0.2) * 0.4 : step(-0.62, -0.18, wear[i]) * 0.92) * (1 - crack[i] * 0.7);
      const paint = dash > 0 ? [226, 178, 62] : [226, 224, 214];
      c = mix(c, paint, kept);
      rough += (0.62 - rough) * kept * (kind === "wet" ? 0.3 : 1);
      height += kept * 0.05;
      for (let k = 0; k < 3; k++) glow.data[i * 4 + k] = paint[k] * kept;
    }
    glow.data[i * 4 + 3] = 255;
    return [...c, height, rough];
  });
  return { ...s.bake({ depth: kind === "ice" ? 3 : 4, reach: 5, occlusion: 1.2, dirt: 0.45 }), glow };
}

/** Four metres of pavement: staggered slabs, a metre by half a metre. */
function paving() {
  const s = new Surface(N);
  const broad = noise(N, N, 3, 3, 5, 111);
  const fine = noise(N, N, 90, 90, 3, 112, 0.6);
  const grit = speckle(N * N, 113);
  const rng = mulberry32(114);
  const slab = Array.from({ length: 32 }, () => [rng() * 2 - 1, rng()]);
  const crack = cracks(N, 4, 115, { width: 0.02, spread: 0.12 });
  s.fill((i, x, y) => {
    const row = Math.floor(y / 128);
    const px = (x + (row % 2) * 128) % N;
    const [tone, lift] = slab[row * 4 + Math.floor(px / 256)];
    const dx = px % 256;
    const dy = y % 128;
    const joint = 1 - step(2, 6, Math.min(dx, 256 - dx, dy, 128 - dy));
    const v = 172 + tone * 13 + broad[i] * 26 + fine[i] * 12 + grit[i] * 7;
    const c = mix([v, v * 0.985, v * 0.94], [72, 68, 60], Math.max(joint * 0.8, crack[i] * 0.55));
    return [...c, 0.6 + lift * 0.08 + fine[i] * 0.05 - joint * 0.45 - crack[i] * 0.25, 0.88];
  });
  return s.bake({ depth: 7, reach: 9, occlusion: 1.6 });
}

/** Near-white grime that tints whatever colour the geometry carries. */
function grime() {
  const n = 512;
  const s = new Surface(n);
  const broad = noise(n, n, 3, 3, 6, 121, 0.6);
  const run = noise(n, n, 24, 2, 4, 122);
  const fine = noise(n, n, 80, 80, 2, 123);
  s.fill((i) => {
    const v = 226 + broad[i] * 44 + run[i] * 26 + fine[i] * 10;
    return [v, v * 0.99, v * 0.97, 0.5 + broad[i] * 0.1 + fine[i] * 0.06, 0.85 - broad[i] * 0.2];
  });
  return s.bake({ depth: 3, reach: 6, occlusion: 1 });
}

function bark() {
  const n = 512;
  const s = new Surface(n);
  const warp = noise(n, n, 6, 3, 4, 131);
  const plates = cells(n, n, 14, 4, 132, { warp, bend: 0.5 });
  const fine = noise(n, n, 60, 16, 3, 133, 0.6);
  s.fill((i) => {
    const plate = step(0.02, 0.35, plates.edge[i]);
    const c = mix([48, 34, 24], [126, 98, 72], clamp01(plate * (0.7 + plates.id[i] * 0.3) + fine[i] * 0.3));
    return [...c, plate * 0.7 + fine[i] * 0.2, 0.95];
  });
  return s.bake({ depth: 9, reach: 8, occlusion: 1.6, dirt: 0.6 });
}

function rock() {
  const n = 512;
  const s = new Surface(n);
  const broad = noise(n, n, 3, 3, 7, 141, 0.6);
  const fine = noise(n, n, 40, 40, 3, 142, 0.6);
  const crack = cracks(n, 4, 143, { width: 0.05, spread: 0.02 });
  s.fill((i) => {
    const v = 138 + broad[i] * 60 + fine[i] * 24;
    return [...mix([v, v * 0.96, v * 0.9], [60, 56, 52], crack[i] * 0.6), 0.5 + broad[i] * 0.5 + fine[i] * 0.12 - crack[i] * 0.3, 0.94];
  });
  return s.bake({ depth: 11, reach: 10, occlusion: 1.6 });
}

/** A spray of leaves on a clear background. Near-white, so each tree keeps its own green. */
function leaves() {
  const n = 512;
  const c = document.createElement("canvas");
  c.width = c.height = n;
  const ctx = c.getContext("2d");
  const rng = mulberry32(151);
  for (let k = 0; k < 230; k++) {
    // Lower layers go down first and darker, so the clump reads as having depth.
    const depth = k / 230;
    const a = rng() * Math.PI * 2;
    const r = Math.sqrt(rng()) * 205;
    const len = 26 + rng() * 22;
    ctx.save();
    ctx.translate(n / 2 + Math.cos(a) * r, n / 2 + Math.sin(a) * r);
    ctx.rotate(a + (rng() - 0.5) * 1.8);
    const v = 105 + depth * 110 + rng() * 40;
    const g = ctx.createLinearGradient(0, -len * 0.4, 0, len * 0.4);
    g.addColorStop(0, `rgb(${v},${v},${v * 0.86})`);
    g.addColorStop(0.5, `rgb(${v * 0.82},${v * 0.82},${v * 0.7})`);
    g.addColorStop(1, `rgb(${v * 0.92},${v * 0.92},${v * 0.76})`);
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(-len / 2, 0);
    ctx.quadraticCurveTo(0, -len * 0.55, len / 2, 0);
    ctx.quadraticCurveTo(0, len * 0.55, -len / 2, 0);
    ctx.fill();
    ctx.restore();
  }
  return { color: ctx.getImageData(0, 0, n, n) };
}

function water() {
  const n = 512;
  const s = new Surface(n);
  const swell = noise(n, n, 5, 7, 3, 161);
  const chop = noise(n, n, 18, 22, 3, 162);
  s.fill((i) => [0, 0, 0, 0.5 + swell[i] * 0.55 + chop[i] * 0.14, 0.1]);
  return { normal: s.bake({ depth: 26 }).normal };
}

export const MINERALS = {
  ...Object.fromEntries(Object.entries(GROUND).map(([k, make]) => [`ground_${k}`, make])),
  ...Object.fromEntries(["asphalt", "wet", "sand", "snow", "ice"].map((k) => [`road_${k}`, () => road(k)])),
  paving, grime, bark, rock, leaves, water,
};
