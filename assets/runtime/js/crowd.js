/**
 * Spectators driven by steering behaviours (Reynolds): wander and arrive inside a
 * pavement band, separation from neighbours, and flee from fast cars. Positions are
 * stored in track space (along, lateral) so nobody can walk through the barrier.
 */
const CELL = 1.6;
const cellKey = (ix, iz) => (ix + 32768) * 65536 + iz + 32768;
const NOBODY = [];

export class Crowd {
  /** zones: [{along, side, spread}], band: [min, max] metres from the centreline. */
  constructor(spline, zones, count, band, rng) {
    this.spline = spline;
    this.band = band;
    this.rng = rng;
    this.agents = [];
    zones = zones.filter((zone) => this._clear(zone));
    for (let i = 0; i < count && zones.length; i++) {
      const zone = zones[i % zones.length];
      const along = zone.along + (rng() - 0.5) * zone.spread;
      const lateral = band[0] + rng() * (band[1] - band[0]);
      const agent = {
        zone, along, lateral, va: 0, vl: 0, goalA: along, goalL: lateral, wait: rng() * 4,
        x: 0, z: 0, yaw: rng() * 6.28, phase: rng() * 6.28, cheer: 0, pace: 0.8 + rng() * 0.6, tint: rng(), size: 0.92 + rng() * 0.16,
      };
      this._project(agent);
      this.agents.push(agent);
    }
  }

  /** False where the band runs back over the road, as it can inside a tight or doubled-back bend. */
  _clear(zone) {
    for (let d = -zone.spread / 2 - 4; d <= zone.spread / 2 + 4; d += 3) {
      const p = this.spline.sample(zone.along + d);
      for (const lateral of [this.band[0], this.band[1], this.band[1] + 2.5]) {
        const o = lateral * zone.side;
        if (this.spline.closest(p.x - p.tz * o, p.z + p.tx * o).distance < this.band[0] - 0.7) return false;
      }
    }
    return true;
  }

  _project(a) {
    const p = this.spline.sample(a.along);
    const o = a.lateral * a.zone.side;
    a.x = p.x - p.tz * o;
    a.z = p.z + p.tx * o;
    a.frame = p;
  }

  update(dt, cars, focus, range = 150) {
    const grid = new Map();
    const active = [];
    for (const a of this.agents) {
      if ((a.x - focus.x) ** 2 + (a.z - focus.z) ** 2 > range * range) continue;
      active.push(a);
      const key = cellKey(Math.floor(a.x / CELL), Math.floor(a.z / CELL));
      if (!grid.has(key)) grid.set(key, []);
      grid.get(key).push(a);
    }
    for (const a of active) {
      const { tx, tz } = a.frame;
      const side = a.zone.side;
      // World axes to track space: along = (tx, tz), outward = side * (-tz, tx).
      const toAlong = (x, z) => x * tx + z * tz;
      const toOut = (x, z) => side * (-x * tz + z * tx);

      a.wait -= dt;
      if (a.wait <= 0) {
        a.wait = 3 + this.rng() * 6;
        a.goalA = a.zone.along + (this.rng() - 0.5) * a.zone.spread;
        a.goalL = this.band[0] + this.rng() ** 1.6 * (this.band[1] - this.band[0]);
      }
      // Arrive: full pace when far away, easing to a stop at the goal.
      const ga = a.goalA - a.along;
      const gl = a.goalL - a.lateral;
      const gd = Math.hypot(ga, gl) || 1;
      const pace = a.cheer > 0.4 ? 0 : a.pace * Math.min(1, gd / 1.5);
      let fa = ((ga / gd) * pace - a.va) * 3;
      let fl = ((gl / gd) * pace - a.vl) * 3;

      const cx = Math.floor(a.x / CELL);
      const cz = Math.floor(a.z / CELL);
      for (let ix = cx - 1; ix <= cx + 1; ix++) {
        for (let iz = cz - 1; iz <= cz + 1; iz++) {
          for (const o of grid.get(cellKey(ix, iz)) || NOBODY) {
            if (o === a) continue;
            const dx = a.x - o.x;
            const dz = a.z - o.z;
            const d = Math.hypot(dx, dz);
            if (d > 1.1) continue;
            const push = ((1.1 - d) * 9) / Math.max(0.15, d);
            fa += toAlong(dx, dz) * push || (this.rng() - 0.5) * 4;
            fl += toOut(dx, dz) * push || (this.rng() - 0.5) * 4;
          }
        }
      }

      let excite = 0;
      let watch = null;
      let limit = 1.5;
      for (const c of cars) {
        const dx = a.x - c.x;
        const dz = a.z - c.z;
        const d = Math.hypot(dx, dz);
        if (d < 34 && Math.abs(c.speed) > 6) {
          excite = 1;
          if (!watch || d < watch.d) watch = { d, x: c.x, z: c.z };
        }
        if (d < 7) {
          const flee = (7 - d) * (4 + Math.abs(c.speed) * 0.5);
          fa += (toAlong(dx, dz) / (d || 1)) * flee;
          fl += Math.max(0.6, toOut(dx, dz) / (d || 1)) * flee;
          limit = 6;
        }
      }
      a.cheer += (excite - a.cheer) * Math.min(1, dt * 4);

      a.va += fa * dt;
      a.vl += fl * dt;
      const v = Math.hypot(a.va, a.vl);
      if (v > limit) {
        a.va *= limit / v;
        a.vl *= limit / v;
      }
      a.along += a.va * dt;
      a.lateral += a.vl * dt;
      const reach = a.zone.spread / 2 + 4;
      a.along = Math.max(a.zone.along - reach, Math.min(a.zone.along + reach, a.along));
      if (a.lateral < this.band[0] || a.lateral > this.band[1] + 2.5) {
        a.lateral = Math.max(this.band[0], Math.min(this.band[1] + 2.5, a.lateral));
        a.vl = 0;
      }
      this._project(a);
      // Never let a car overlap a person, however fast it arrives.
      for (const c of cars) {
        const dx = a.x - c.x;
        const dz = a.z - c.z;
        if (dx * dx + dz * dz < 5.3) {
          a.lateral = Math.min(this.band[1] + 2.5, a.lateral + 2.3);
          this._project(a);
        }
      }

      a.speed = Math.hypot(a.va, a.vl);
      a.phase += dt * (a.cheer > 0.4 ? 9 : 2 + a.speed * 5);
      let yaw = a.yaw;
      if (watch) yaw = Math.atan2(watch.x - a.x, watch.z - a.z);
      else if (a.speed > 0.2) yaw = Math.atan2(tx * a.va - tz * side * a.vl, tz * a.va + tx * side * a.vl);
      a.yaw += Math.atan2(Math.sin(yaw - a.yaw), Math.cos(yaw - a.yaw)) * Math.min(1, dt * 6);
    }
    return active;
  }
}

/** Gather people where the action is: the line, plus the tightest bends. */
export function crowdZones(spline, course, limit = 6) {
  const zones = [];
  const finish = course.closed ? course.lapLength : course.start + course.distance;
  for (const along of course.closed ? [12] : [course.start + 6, finish]) {
    for (const side of [-1, 1]) zones.push({ along, side, spread: 34 });
  }
  const bends = [];
  for (let d = 60; d < finish - 40; d += 10) bends.push({ d, k: spline.curvature(d, 18) });
  bends.sort((a, b) => b.k - a.k);
  const taken = [];
  for (const b of bends) {
    if (taken.length >= limit || b.k < 0.015) break;
    if (taken.some((t) => Math.abs(t - b.d) < 90)) continue;
    taken.push(b.d);
    // Stand on the outside, where the band never folds back over the road.
    const turn = Math.sin(spline.sample(b.d + 18).heading - spline.sample(b.d).heading);
    zones.push({ along: b.d + 30, side: turn > 0 ? 1 : -1, spread: 22 });
  }
  return zones;
}
