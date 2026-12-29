/**
 * Decides what the camera can see, for whole buildings, trees, cars and people.
 *
 * Frustum culling is a wedge on the ground plan. Occlusion culling keeps a skyline: for every
 * direction round the eye, how steeply you must look up to clear the buildings nearer than some
 * distance. Anything wholly below that line is hidden. Both only ever err towards "visible".
 * Plain arithmetic, so it runs in tests without a GPU.
 */
const COLUMNS = 720;
const STEP = (Math.PI * 2) / COLUMNS;
/** The skyline is kept once per distance, so a building is only ever hidden by nearer ones. */
const BANDS = [14, 22, 32, 44, 58, 76, 98, 126, 160, 210, 280];
/** Looking up or down more steeply than this, the wedge no longer describes the view. */
const STEEP = 0.5;

const wrap = (a) => a - Math.PI * 2 * Math.round(a / (Math.PI * 2));

export class Visibility {
  /** occluders: solid upright boxes [{x, z, w, d, yaw, top}], standing on the ground or on one another. */
  constructor(occluders = []) {
    this.occluders = occluders;
    this.sky = new Float32Array(COLUMNS * BANDS.length);
    this.x = this.y = this.z = this.yaw = 0;
    this.half = Math.PI;
    this._a = [0, 0, 0, 0];
  }

  /** (fx, fy, fz): unit view direction. tanV: tangent of half the vertical field of view. */
  look(x, y, z, fx, fy, fz, tanV, aspect) {
    Object.assign(this, { x, y, z, yaw: Math.atan2(fx, fz) });
    const pitch = Math.abs(fy);
    const reach = Math.sqrt(1 - pitch * pitch) - tanV * pitch;
    this.half = pitch > STEEP || reach < 0.05 ? Math.PI : Math.atan2(tanV * aspect, reach);
    const { sky } = this;
    sky.fill(-Infinity);
    const far = BANDS[BANDS.length - 1];
    for (const o of this.occluders) {
      const size = (Math.abs(o.w) + Math.abs(o.d)) / 2;
      if (Math.abs(o.x - x) > far + size || Math.abs(o.z - z) > far + size) continue;
      if (!this._span(o)) continue;
      const [a0, a1, near, dist] = this._a;
      if (dist > far) continue;
      if (this.half < Math.PI && !this._inWedge(a0, a1, 0.35)) continue;
      let band = 0;
      while (BANDS[band] < dist) band += 1;
      const rise = o.top - y;
      const slope = rise / (rise > 0 ? dist : near);
      // Only columns it fills from edge to edge.
      const c1 = Math.floor(a1 / STEP);
      for (let c = Math.ceil(a0 / STEP); c < c1; c++) {
        const i = band * COLUMNS + (((c % COLUMNS) + COLUMNS) % COLUMNS);
        if (slope > sky[i]) sky[i] = slope;
      }
    }
    for (let i = COLUMNS; i < sky.length; i++) if (sky[i - COLUMNS] > sky[i]) sky[i] = sky[i - COLUMNS];
  }

  /** Fills `_a` with [from, to, nearest, furthest] of a box as seen from the eye; false when the eye is in or against it. */
  _span(b) {
    const c = Math.cos(b.yaw || 0);
    const s = Math.sin(b.yaw || 0);
    const dx = this.x - b.x;
    const dz = this.z - b.z;
    const u = c * dx - s * dz;
    const v = s * dx + c * dz;
    const hw = b.w / 2;
    const hd = b.d / 2;
    const near = Math.hypot(Math.max(0, Math.abs(u) - hw), Math.max(0, Math.abs(v) - hd));
    if (near < 0.3) return false;
    const mid = Math.atan2(-dx, -dz);
    let lo = 0;
    let hi = 0;
    let far = 0;
    for (let k = 0; k < 4; k++) {
      const px = k & 1 ? hw : -hw;
      const pz = k & 2 ? hd : -hd;
      const ex = c * px + s * pz - dx;
      const ez = -s * px + c * pz - dz;
      const a = wrap(Math.atan2(ex, ez) - mid);
      if (a < lo) lo = a;
      if (a > hi) hi = a;
      far = Math.max(far, ex * ex + ez * ez);
    }
    this._a[0] = mid + lo;
    this._a[1] = mid + hi;
    this._a[2] = near;
    this._a[3] = Math.sqrt(far);
    return true;
  }

  _inWedge(a0, a1, margin) {
    return Math.abs(wrap((a0 + a1) / 2 - this.yaw)) - (a1 - a0) / 2 < this.half + margin;
  }

  _hidden(a0, a1, near, far, top) {
    let band = -1;
    while (band + 1 < BANDS.length && BANDS[band + 1] <= near) band += 1;
    if (band < 0) return false;
    const rise = top - this.y;
    const slope = rise / (rise > 0 ? near : far);
    const c1 = Math.floor(a1 / STEP);
    for (let c = Math.floor(a0 / STEP); c <= c1; c++) {
      if (this.sky[band * COLUMNS + (((c % COLUMNS) + COLUMNS) % COLUMNS)] <= slope) return false;
    }
    return true;
  }

  /** b: {x, z, w, d, yaw, top}. margin widens the wedge, in radians. */
  box(b, margin = 0) {
    if (!this._span(b)) return true;
    const [a0, a1, near, far] = this._a;
    return (this.half >= Math.PI || this._inWedge(a0, a1, margin)) && !this._hidden(a0, a1, near, far, b.top);
  }

  /** An upright cylinder: a tree, a car, a person. */
  spot(x, z, radius, top, margin = 0) {
    const dx = x - this.x;
    const dz = z - this.z;
    const d = Math.hypot(dx, dz);
    if (d < radius + 0.3) return true;
    const a = Math.atan2(dx, dz);
    const r = Math.asin(radius / d);
    return (this.half >= Math.PI || this._inWedge(a - r, a + r, margin)) && !this._hidden(a - r, a + r, d - radius, d + radius, top);
  }
}
