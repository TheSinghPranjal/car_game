import { heightAt, lerp, smoothstep, LAKES } from "./math.js";

/**
 * Road elevation along a track, sampled every ~4 m: natural land, smoothed, lifted
 * clear of lakes, and levelled through tight bends. Levelling matters because the
 * inside of a bend is close to two stretches of road at once, and any height
 * difference between them would be a step under the tyres.
 */
export function roadProfile(spline, kind) {
  const n = Math.max(8, Math.round(spline.length / 4));
  const step = spline.length / n;
  const lake = LAKES[kind];
  const wrap = (i) => (spline.closed ? ((i % n) + n) % n : Math.max(0, Math.min(n, i)));
  const smooth = (list, reach) =>
    list.map((_, i) => {
      let sum = 0;
      for (let k = -reach; k <= reach; k++) sum += list[wrap(i + k)];
      return sum / (reach * 2 + 1);
    });

  let land = [];
  for (let i = 0; i <= n; i++) {
    const p = spline.sample(i * step);
    let h = heightAt(kind, p.x, p.z);
    if (lake) h = Math.max(h, lerp(lake.level + 0.7, -99, smoothstep(lake.radius, lake.radius + 12, Math.hypot(p.x - lake.x, p.z - lake.z))));
    land.push(h);
  }
  land = smooth(smooth(land, 5), 5);

  const flex = smooth(
    land.map((_, i) => 1 - smoothstep(0.015, 0.045, spline.curvature(i * step - 10, 20))),
    2,
  );
  const out = land.slice();
  let h = land[0];
  // Loops run twice so the seam settles.
  for (let i = 1; i <= (spline.closed ? n * 2 : n); i++) {
    const k = wrap(i);
    const f = flex[k];
    h += (land[k] - land[wrap(i - 1)]) * f + (land[k] - h) * 0.07 * f;
    out[k] = h;
  }
  if (spline.closed) out[n] = out[0];
  return { profile: smooth(out, 2), step };
}
