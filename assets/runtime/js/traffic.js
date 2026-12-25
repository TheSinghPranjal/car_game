import { Spline, clamp } from "./math.js";

/** Closed out-and-back lane loop around a street run, driving on the right. */
export function laneLoop(points, laneOffset) {
  const out = [];
  const side = (list) => {
    for (let i = 0; i < list.length; i++) {
      const a = list[Math.max(0, i - 1)];
      const b = list[Math.min(list.length - 1, i + 1)];
      const len = Math.hypot(b.x - a.x, b.z - a.z) || 1;
      const tx = (b.x - a.x) / len;
      const tz = (b.z - a.z) / len;
      out.push({ x: list[i].x - tz * laneOffset, z: list[i].z + tx * laneOffset });
      if (i === list.length - 1) {
        for (let k = 1; k < 5; k++) {
          const t = (k / 5) * Math.PI;
          out.push({
            x: list[i].x + (-tz * Math.cos(t) + tx * Math.sin(t)) * laneOffset,
            z: list[i].z + (tx * Math.cos(t) + tz * Math.sin(t)) * laneOffset,
          });
        }
      }
    }
  };
  side(points);
  side([...points].reverse());
  return new Spline(out, true);
}

/** Intelligent-driver acceleration: free-road pull towards `v0`, braking for the gap ahead. */
export function followAccel(speed, v0, gap, leadSpeed) {
  const free = 1 - (speed / v0) ** 4;
  const wanted = 3.5 + Math.max(0, speed * 1.3 + (speed * (speed - leadSpeed)) / (2 * Math.sqrt(2 * 3.5)));
  return clamp(2 * (free - (wanted / Math.max(0.5, gap)) ** 2), -9, 2);
}

/**
 * Traffic that rides lane splines. Each car keeps its place on its own lane and
 * brakes for the car in front and for racers that wander into its path.
 */
export class Traffic {
  constructor(lanes, count, rng) {
    this.cars = [];
    if (!lanes.length) return;
    const total = lanes.reduce((s, l) => s + l.length, 0);
    lanes.forEach((lane) => {
      const n = Math.min(Math.floor(lane.length / 28), Math.max(1, Math.round((count * lane.length) / total)));
      for (let i = 0; i < n && this.cars.length < count; i++) {
        const car = {
          lane,
          along: ((i + rng() * 0.5) / n) * lane.length,
          cruise: 8 + rng() * 5,
          speed: 6,
          yaw: 0,
          x: 0,
          z: 0,
          vx: 0,
          vz: 0,
          spin: 0,
          model: this.cars.length,
          tint: rng(),
          braking: false,
          kinematic: true,
        };
        this._place(car, 1);
        this.cars.push(car);
      }
    });
  }

  _place(car, blend) {
    const p = car.lane.sample(car.along);
    const ahead = car.lane.sample(car.along + 3);
    const yaw = Math.atan2(ahead.x - p.x, ahead.z - p.z);
    car.x = p.x;
    car.z = p.z;
    car.yaw += Math.atan2(Math.sin(yaw - car.yaw), Math.cos(yaw - car.yaw)) * blend;
  }

  update(dt, racers) {
    for (const car of this.cars) {
      let gap = 60;
      let lead = car.cruise;
      for (const o of this.cars) {
        if (o === car || o.lane !== car.lane) continue;
        const d = (o.along - car.along + car.lane.length) % car.lane.length;
        if (d - 4.6 < gap) {
          gap = d - 4.6;
          lead = o.speed;
        }
      }
      const hx = Math.sin(car.yaw);
      const hz = Math.cos(car.yaw);
      for (const r of racers) {
        const dx = r.x - car.x;
        const dz = r.z - car.z;
        const ahead = dx * hx + dz * hz;
        if (ahead < 0 || ahead > 45 || Math.abs(dx * hz - dz * hx) > 2) continue;
        if (ahead - 4.6 < gap) {
          gap = ahead - 4.6;
          lead = Math.max(0, (r.vx || 0) * hx + (r.vz || 0) * hz);
        }
      }
      const bend = car.lane.curvature(car.along + 4, 8);
      const target = Math.min(car.cruise, bend > 0.04 ? 4.5 : Infinity);
      const accel = followAccel(car.speed, target, gap, lead);
      car.braking = accel < -1.2;
      car.speed = Math.max(0, car.speed + accel * dt);
      car.along = (car.along + car.speed * dt) % car.lane.length;
      const x = car.x;
      const z = car.z;
      this._place(car, 1 - Math.exp(-9 * dt));
      car.vx = (car.x - x) / dt;
      car.vz = (car.z - z) / dt;
      car.spin += (car.speed / 0.33) * dt;
    }
  }
}

/** Free-drive lanes on the race track itself: one each way on loops, out-and-back on open roads. */
export function trackLanes(spline, roadWidth) {
  const pts = [];
  const n = Math.floor(spline.length / 6);
  for (let i = 0; i < (spline.closed ? n : n + 1); i++) pts.push(spline.sample((i / n) * spline.length));
  const offset = roadWidth * 0.25;
  if (!spline.closed) return [laneLoop(pts.slice(2, -2), offset)];
  const shift = (o) => pts.map((p) => ({ x: p.x - p.tz * o, z: p.z + p.tx * o }));
  return [new Spline(shift(offset), true), new Spline(shift(-offset).reverse(), true)];
}

