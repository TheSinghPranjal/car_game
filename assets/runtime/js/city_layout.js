const LAYOUTS = {
  neon_bay: { kind: "metro", spacing: 48, extent: 216, street: 13, sidewalk: 2.4, downtown: 70 },
  old_quarter: { kind: "quarter", spacing: 36, extent: 180, street: 10, sidewalk: 2.1, downtown: 50 },
  industrial_district: { kind: "yard", spacing: 40, extent: 200, street: 11, sidewalk: 1.6, downtown: 40 },
  midnight_port: { kind: "yard", spacing: 40, extent: 210, street: 11, sidewalk: 1.6, downtown: 36 },
  dust_valley: { kind: "town", spacing: 42, extent: 90, street: 12, sidewalk: 1.8, downtown: 40 },
  green_hills: { kind: "village", spacing: 34, extent: 78, street: 9, sidewalk: 1.6, downtown: 28 },
  frost_peak: { kind: "village", spacing: 32, extent: 74, street: 9, sidewalk: 1.5, downtown: 26 },
  redstone_canyon: { kind: "canyon", spacing: 50, extent: 60, street: 10, sidewalk: 1.2, downtown: 20 },
  crown_heights: { kind: "metro", spacing: 44, extent: 190, street: 12, sidewalk: 2.2, downtown: 60 },
  palm_coast: { kind: "metro", spacing: 46, extent: 200, street: 12, sidewalk: 2.3, downtown: 64 },
};

export function layoutFor(city) {
  return LAYOUTS[city.id] || { kind: "town", spacing: 44, extent: 80, street: city.roadWidth || 12, sidewalk: 1.8, downtown: 30 };
}

export function streetDistance(city, x, z) {
  const layout = layoutFor(city);
  if (layout.kind === "canyon") return Infinity;
  if (Math.abs(x) > layout.extent + 8 || Math.abs(z) > layout.extent + 8) return Infinity;
  const sx = Math.abs(x - Math.round(x / layout.spacing) * layout.spacing);
  const sz = Math.abs(z - Math.round(z / layout.spacing) * layout.spacing);
  return Math.min(sx, sz);
}

export function onCityStreet(city, x, z) {
  const layout = layoutFor(city);
  return streetDistance(city, x, z) <= layout.street * 0.55;
}

export function secondarySegments(city) {
  const layout = layoutFor(city);
  if (layout.kind === "canyon") return [];
  const segs = [];
  const min = -layout.extent;
  const max = layout.extent;
  for (let x = min; x <= max + 0.1; x += layout.spacing) {
    segs.push({ ax: x, az: min, bx: x, bz: max, width: layout.street });
  }
  for (let z = min; z <= max + 0.1; z += layout.spacing) {
    segs.push({ ax: min, az: z, bx: max, bz: z, width: layout.street });
  }
  return segs;
}

export function lotsInChunk(city, ox, oz, size, rng) {
  const layout = layoutFor(city);
  const lots = [];
  if (layout.kind === "canyon") {
    const count = 3;
    for (let i = 0; i < count; i++) {
      lots.push({
        x: ox + (rng() - 0.5) * size * 0.7,
        z: oz + (rng() - 0.5) * size * 0.7,
        w: 7 + rng() * 4,
        d: 6 + rng() * 4,
        h: 4 + rng() * 3,
        yaw: rng() * Math.PI,
        kind: "adobe",
      });
    }
    return lots;
  }

  const half = size / 2;
  const minX = ox - half;
  const maxX = ox + half;
  const minZ = oz - half;
  const maxZ = oz + half;
  const inset = layout.street * 0.5 + layout.sidewalk + 3.2;
  const startX = Math.floor((minX - layout.spacing) / layout.spacing) * layout.spacing;
  const startZ = Math.floor((minZ - layout.spacing) / layout.spacing) * layout.spacing;

  for (let bx = startX; bx < maxX + layout.spacing; bx += layout.spacing) {
    for (let bz = startZ; bz < maxZ + layout.spacing; bz += layout.spacing) {
      const cx = bx + layout.spacing * 0.5;
      const cz = bz + layout.spacing * 0.5;
      if (cx < minX || cx >= maxX || cz < minZ || cz >= maxZ) continue;
      if (Math.abs(cx) > layout.extent - 8 || Math.abs(cz) > layout.extent - 8) continue;
  if (city.id === "neon_bay" && cz < -150) continue;
  if (city.id === "midnight_port" && cz < -150) continue;
  if (city.id === "palm_coast" && cz < -145) continue;
      if (city.id === "frost_peak" && Math.hypot(cx, cz) < 62) continue;
      if (city.id === "green_hills" && Math.hypot(cx + 20, cz - 10) < 48) continue;

      const inner = layout.spacing - inset * 2;
      if (inner < 10) continue;
      const split = layout.kind === "village" || layout.kind === "town" ? 1 : rng() > 0.45 ? 2 : 1;
      for (let i = 0; i < split; i++) {
        const w = split === 1 ? inner * (0.72 + rng() * 0.2) : inner * 0.42;
        const d = inner * (0.62 + rng() * 0.28);
        const x = split === 1 ? cx : cx + (i === 0 ? -inner * 0.24 : inner * 0.24);
        const z = cz + (rng() - 0.5) * 1.4;
        const downtown = Math.hypot(cx, cz) < layout.downtown;
        let h;
        if (layout.kind === "metro") h = downtown ? 18 + rng() * 34 : 10 + rng() * 16;
        else if (layout.kind === "quarter") h = 9 + rng() * 10;
        else if (layout.kind === "yard") h = 6 + rng() * 8;
        else if (layout.kind === "village") h = 5 + rng() * 4;
        else h = 5 + rng() * 5;
        lots.push({
          x,
          z,
          w,
          d,
          h,
          yaw: 0,
          kind: layout.kind,
        });
      }
    }
  }
  return lots;
}

export function districtColor(city, lot) {
  if (city.theme === "coastal_metro" || city.theme === "palm" || city.theme === "crown") return lot.h > 24 ? 0x2b3b55 : 0x3a4a63;
  if (city.theme === "old_quarter") return 0x6b5344;
  if (city.theme === "industrial" || city.theme === "port") return 0x4a433c;
  if (city.theme === "desert" || city.theme === "canyon") return 0x8a6238;
  if (city.theme === "alpine") return 0x6d6258;
  if (city.theme === "countryside") return 0x6a5a48;
  return 0x3a4558;
}
