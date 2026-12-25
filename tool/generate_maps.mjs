import { writeFileSync } from "node:fs";

function lerp(a, b, t) {
  return a + (b - a) * t;
}

function hypot(ax, az, bx, bz) {
  return Math.hypot(bx - ax, bz - az);
}

function roundCorners(points, radius, closed) {
  const n = points.length;
  if (n < 3) return points.map((p) => ({ ...p }));
  const out = [];
  const start = closed ? 0 : 1;
  const end = closed ? n : n - 1;
  if (!closed) out.push({ ...points[0] });
  for (let i = start; i < end; i++) {
    const prev = points[(i - 1 + n) % n];
    const curr = points[i];
    const next = points[(i + 1) % n];
    const inLen = hypot(prev.x, prev.z, curr.x, curr.z);
    const outLen = hypot(curr.x, curr.z, next.x, next.z);
    const r = Math.min(radius, inLen * 0.42, outLen * 0.42);
    if (r < 4) {
      out.push({ ...curr });
      continue;
    }
    const ix = (curr.x - prev.x) / inLen;
    const iz = (curr.z - prev.z) / inLen;
    const ox = (next.x - curr.x) / outLen;
    const oz = (next.z - curr.z) / outLen;
    const cross = ix * oz - iz * ox;
    if (Math.abs(cross) < 0.08) {
      out.push({ ...curr });
      continue;
    }
    const p1 = { x: curr.x - ix * r, y: lerp(curr.y, prev.y, r / inLen), z: curr.z - iz * r };
    const p2 = { x: curr.x + ox * r, y: lerp(curr.y, next.y, r / outLen), z: curr.z + oz * r };
    const nx = -iz;
    const nz = ix;
    const sign = cross > 0 ? 1 : -1;
    const cx = p1.x + nx * sign * r;
    const cz = p1.z + nz * sign * r;
    const a0 = Math.atan2(p1.z - cz, p1.x - cx);
    let a1 = Math.atan2(p2.z - cz, p2.x - cx);
    let delta = a1 - a0;
    if (sign > 0 && delta < 0) delta += Math.PI * 2;
    if (sign < 0 && delta > 0) delta -= Math.PI * 2;
    const steps = Math.max(5, Math.ceil(Math.abs(delta) / 0.18));
    for (let s = 0; s <= steps; s++) {
      const t = s / steps;
      const a = a0 + delta * t;
      out.push({
        x: cx + Math.cos(a) * r,
        y: lerp(p1.y, p2.y, t),
        z: cz + Math.sin(a) * r,
      });
    }
  }
  if (!closed) out.push({ ...points[n - 1] });
  return out;
}

function densify(points, closed, spacing = 7) {
  const n = points.length;
  const last = closed ? n : n - 1;
  const out = [];
  for (let i = 0; i < last; i++) {
    const a = points[i];
    const b = points[(i + 1) % n];
    const len = hypot(a.x, a.z, b.x, b.z) || 0.0001;
    const steps = Math.max(1, Math.round(len / spacing));
    for (let s = 0; s < steps; s++) {
      const t = s / steps;
      out.push({ x: lerp(a.x, b.x, t), y: lerp(a.y, b.y, t), z: lerp(a.z, b.z, t) });
    }
  }
  if (!closed) out.push({ ...points[n - 1] });
  return out;
}

function track(id, cityId, name, kind, surface, closed, radius, waypoints) {
  const raw = waypoints.map(([x, y, z]) => ({ x, y, z }));
  const rounded = roundCorners(raw, radius, closed);
  const points = densify(rounded, closed, 12).map((p) => [
    Number(p.x.toFixed(1)),
    Number(p.y.toFixed(1)),
    Number(p.z.toFixed(1)),
  ]);
  return { id, cityId, name, kind, surface, spline: { closed, points } };
}

const tracks = [
  track("nb_harbor_loop", "neon_bay", "Harbor Loop", "circuit", null, true, 26, [
    [-168, 0.5, -144],
    [168, 0.5, -144],
    [168, 0.5, 48],
    [72, 0.5, 48],
    [72, 0.5, 144],
    [-72, 0.5, 144],
    [-72, 0.5, 48],
    [-168, 0.5, 48],
  ]),
  track("nb_bridge_sprint", "neon_bay", "Bridge Sprint", "sprint", null, false, 34, [
    [-240, 0.4, -24],
    [-150, 0.6, -24],
    [-90, 4.8, -8],
    [0, 7.4, 4],
    [90, 4.6, 12],
    [160, 0.8, 24],
    [250, 0.4, 24],
  ]),
  track("nb_tunnel_tt", "neon_bay", "Tunnel Clock", "circuit", "wet", true, 22, [
    [-96, 0.45, -48],
    [96, 0.45, -48],
    [96, 0.2, 24],
    [96, -1.4, 72],
    [48, -1.6, 108],
    [-48, -1.6, 108],
    [-96, -1.4, 72],
    [-96, 0.45, 24],
  ]),
  track("nb_downtown_grid", "neon_bay", "Downtown Grid", "circuit", null, true, 22, [
    [-144, 0.5, -96],
    [144, 0.5, -96],
    [144, 0.5, 0],
    [48, 0.5, 0],
    [48, 0.5, 96],
    [-48, 0.5, 96],
    [-48, 0.5, 0],
    [-144, 0.5, 0],
  ]),
  track("dv_mesa_run", "dust_valley", "Mesa Run", "sprint", null, false, 36, [
    [-280, 2.2, -36],
    [-170, 4.4, 18],
    [-50, 8.6, -28],
    [70, 11.2, 36],
    [180, 6.1, -8],
    [290, 2.4, 28],
  ]),
  track("dv_bowl", "dust_valley", "Dust Bowl", "circuit", "sand", true, 30, [
    [180, 1.6, -80],
    [180, 1.6, 80],
    [60, 1.8, 140],
    [-140, 1.7, 100],
    [-180, 1.6, -20],
    [-80, 1.8, -120],
    [80, 1.7, -140],
  ]),
  track("dv_canyon_cut", "dust_valley", "Canyon Cut", "sprint", null, false, 28, [
    [-220, 3.2, 80],
    [-120, 6.4, 18],
    [-36, 9.4, 58],
    [44, 7.2, -18],
    [124, 4.4, 38],
    [220, 2.3, -36],
  ]),
  track("gh_ridge", "green_hills", "Ridge Circuit", "circuit", null, true, 28, [
    [160, 4.2, -40],
    [160, 6.1, 80],
    [40, 8.0, 140],
    [-120, 5.4, 100],
    [-170, 4.1, -20],
    [-80, 7.2, -120],
    [60, 5.3, -140],
  ]),
  track("gh_village", "green_hills", "Village Drop", "sprint", null, false, 30, [
    [-220, 13.5, 60],
    [-110, 10.2, 8],
    [-24, 6.4, 38],
    [78, 3.2, -18],
    [200, 1.4, 22],
  ]),
  track("gh_lakeside", "green_hills", "Lakeside Lane", "circuit", null, true, 26, [
    [-40, 3.1, -150],
    [80, 3.2, -120],
    [140, 4.0, -20],
    [100, 4.8, 90],
    [-20, 4.2, 140],
    [-130, 4.6, 60],
    [-150, 3.6, -60],
  ]),
  track("fp_lake", "frost_peak", "Mirror Lake", "circuit", "ice", true, 26, [
    [150, 0.4, -30],
    [150, 0.45, 70],
    [40, 0.5, 140],
    [-90, 0.5, 110],
    [-150, 0.4, 20],
    [-110, 0.5, -90],
    [20, 0.4, -140],
    [120, 0.4, -100],
  ]),
  track("fp_pass", "frost_peak", "White Pass", "sprint", null, false, 32, [
    [-200, 6.2, -48],
    [-80, 12.4, 12],
    [0, 16.1, -18],
    [90, 11.2, 28],
    [210, 5.1, -8],
  ]),
  track("fp_hairpins", "frost_peak", "Village Hairpins", "sprint", "snow", false, 18, [
    [-60, 4.2, -140],
    [40, 6.1, -100],
    [-20, 8.0, -40],
    [50, 10.2, 20],
    [-30, 12.0, 80],
    [40, 9.1, 140],
  ]),
  track("id_yard", "industrial_district", "Yard Circuit", "circuit", null, true, 18, [
    [-120, 0.35, -80],
    [120, 0.35, -80],
    [120, 0.35, 80],
    [40, 0.35, 80],
    [40, 0.35, 20],
    [-40, 0.35, 20],
    [-40, 0.35, 80],
    [-120, 0.35, 80],
  ]),
  track("id_canal", "industrial_district", "Canal Sprint", "sprint", null, false, 20, [
    [-200, 0.4, 40],
    [-80, 0.4, 40],
    [-80, 0.4, -40],
    [60, 0.4, -40],
    [60, 0.4, 30],
    [200, 0.4, 30],
  ]),
  track("id_dockside", "industrial_district", "Dockside Night", "circuit", null, true, 18, [
    [-140, 0.35, -100],
    [140, 0.35, -100],
    [140, 0.35, -20],
    [60, 0.35, -20],
    [60, 0.35, 100],
    [-140, 0.35, 100],
  ]),
  track("oq_circuit", "old_quarter", "Old Town Circuit", "circuit", null, true, 18, [
    [-100, 0.55, -80],
    [100, 0.55, -80],
    [100, 0.55, 0],
    [40, 0.55, 0],
    [40, 0.55, 80],
    [-40, 0.55, 80],
    [-40, 0.55, 0],
    [-100, 0.55, 0],
  ]),
  track("oq_market", "old_quarter", "Market Sprint", "sprint", null, false, 18, [
    [-160, 0.55, -60],
    [-40, 0.55, -60],
    [-40, 0.55, 20],
    [80, 0.55, 20],
    [80, 0.55, 70],
    [170, 0.55, 70],
  ]),
  track("rc_switchback", "redstone_canyon", "Switchback Run", "sprint", null, false, 22, [
    [-180, 4.2, -120],
    [-80, 8.1, -80],
    [-140, 12.0, -20],
    [-40, 16.2, 20],
    [-100, 20.0, 80],
    [20, 18.1, 120],
    [120, 12.2, 60],
    [180, 6.4, -20],
  ]),
  track("rc_rim", "redstone_canyon", "Rim Circuit", "circuit", null, true, 26, [
    [160, 8.2, 0],
    [120, 10.1, 100],
    [0, 12.0, 150],
    [-130, 10.2, 90],
    [-160, 8.1, -20],
    [-80, 9.0, -120],
    [60, 8.3, -140],
  ]),
  track("mp_pier", "midnight_port", "Pier Circuit", "circuit", "wet", true, 18, [
    [-160, 0.35, -120],
    [80, 0.35, -120],
    [80, 0.35, -40],
    [160, 0.35, -40],
    [160, 0.35, 80],
    [-40, 0.35, 80],
    [-40, 0.35, 0],
    [-160, 0.35, 0],
  ]),
  track("mp_crane", "midnight_port", "Crane Sprint", "sprint", null, false, 18, [
    [-220, 0.4, -20],
    [-80, 0.4, -20],
    [-80, 0.4, 50],
    [40, 0.4, 50],
    [40, 0.4, -30],
    [220, 0.4, -30],
  ]),
  track("oq_lantern", "old_quarter", "Lantern Circuit", "circuit", null, true, 16, [
    [-120, 0.55, -90],
    [40, 0.55, -90],
    [40, 0.55, -20],
    [120, 0.55, -20],
    [120, 0.55, 90],
    [-40, 0.55, 90],
    [-40, 0.55, 20],
    [-120, 0.55, 20],
  ]),
  track("mp_warehouse", "midnight_port", "Warehouse Cut", "circuit", null, true, 16, [
    [-140, 0.35, -80],
    [60, 0.35, -80],
    [60, 0.35, 0],
    [140, 0.35, 0],
    [140, 0.35, 90],
    [-140, 0.35, 90],
  ]),
  track("rc_cut", "redstone_canyon", "Rim Cut", "sprint", null, false, 20, [
    [-200, 5.0, 40],
    [-90, 9.0, -10],
    [10, 13.0, 30],
    [90, 10.0, -20],
    [200, 6.0, 20],
  ]),
  track("ch_ridge", "crown_heights", "Crown Circuit", "circuit", null, true, 24, [
    [150, 6.0, -40],
    [150, 8.0, 70],
    [40, 10.0, 130],
    [-110, 8.0, 90],
    [-160, 6.0, -10],
    [-70, 9.0, -110],
    [70, 7.0, -130],
  ]),
  track("ch_drop", "crown_heights", "Terrace Drop", "sprint", null, false, 22, [
    [-210, 14.0, 50],
    [-90, 11.0, -10],
    [20, 7.0, 30],
    [120, 4.0, -20],
    [220, 2.0, 20],
  ]),
  track("pc_boulevard", "palm_coast", "Palm Boulevard", "circuit", null, true, 26, [
    [-170, 0.45, -130],
    [170, 0.45, -130],
    [170, 0.45, 20],
    [60, 0.45, 20],
    [60, 0.45, 120],
    [-90, 0.45, 120],
    [-90, 0.45, 10],
    [-170, 0.45, 10],
  ]),
  track("pc_pier", "palm_coast", "Pier Sprint", "sprint", "wet", false, 28, [
    [-230, 0.4, -30],
    [-80, 0.5, -10],
    [40, 0.6, 10],
    [140, 0.5, -10],
    [240, 0.4, 20],
  ]),
];

const json = `${JSON.stringify({ tracks })}\n`;
writeFileSync(new URL("../assets/data/tracks.json", import.meta.url), json);
writeFileSync(new URL("../assets/runtime/data/tracks.json", import.meta.url), json);
console.log(`wrote ${tracks.length} tracks`);
for (const t of tracks) {
  console.log(`${t.id}: ${t.spline.points.length} pts, closed=${t.spline.closed}`);
}
