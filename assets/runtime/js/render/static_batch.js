import * as THREE from "three";
import { hex } from "./geo.js";

/** Awnings, balconies and rooftop plant are a few pixels across beyond this. */
const DETAIL_RANGE = 150;
/** How much more than the camera needs is kept ready, so turning the wheel does not rebuild the list every frame. */
const SPARE_ANGLE = 0.2;
const SPARE_RANGE = 25;

/** Meshes that exist only to cast shadows. They are shown for exactly as long as the shadow map is being drawn. */
const casters = new Set();
const hooked = new WeakSet();
export function installShadowCasters(renderer) {
  if (hooked.has(renderer)) return;
  hooked.add(renderer);
  const map = renderer.shadowMap;
  const draw = map.render;
  map.render = function renderWithCasters(lights, scene, camera) {
    for (const c of casters) c.visible = c.geometry.drawRange.count > 0;
    draw.call(this, lights, scene, camera);
    for (const c of casters) c.visible = false;
  };
}

const CUBE = new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0);
const CASTER = new THREE.MeshBasicMaterial();

/**
 * Everything in the city that never moves, in one mesh per material.
 *
 * Each building or prop is an item that owns a run of every mesh's triangles. When the set of items
 * the camera can see changes, the runs still needed are copied into the index buffer, nearest first. So a
 * whole city costs one draw call per material, and only what is in view reaches the GPU.
 * Shadows come from one more mesh holding plain boxes for walls.
 */
export class StaticBatch {
  constructor({ shadows = true } = {}) {
    this.shadows = shadows;
    this.items = [];
    this.occluders = [];
    this.places = new Map();
    this.shade = [];
    this.count = 0;
    this.buckets = [];
    this.caster = null;
    this.group = new THREE.Group();
  }

  /** Starts a thing that is seen or hidden as a whole. range: how far away it is still worth drawing. */
  item(x, z, yaw = 0, range = Infinity) {
    this.items.push({ x, z, yaw, range, w: 0, d: 0, top: -Infinity, shown: 0, cast: false, dist: 0 });
    return this.items.length - 1;
  }

  /** small: only drawn close up. */
  add(item, parts, x, y, z, yaw = 0, sx = 1, sy = 1, sz = 1, color = 0xffffff, small = false) {
    const place = { item, small, x, y, z, c: Math.cos(yaw), s: Math.sin(yaw), sx, sy, sz, color: hex(color) };
    for (const { geometry, material, castShadow } of parts) {
      if (!this.places.has(material)) this.places.set(material, []);
      this.places.get(material).push({ ...place, geometry });
      if (this.shadows && castShadow !== false && !material.userData.noShadow) this.shade.push({ ...place, geometry });
    }
    this.count += 1;
  }

  /** One free-standing prop. */
  prop(parts, x, y, z, yaw = 0, size = 1, { range = Infinity, color = 0xffffff } = {}) {
    this.add(this.item(x, z, yaw, range), parts, x, y, z, yaw, size, size, size, color);
  }

  /** The solid block behind a wall: it casts the wall's shadow and hides what stands behind it. */
  solid(item, x, y, z, w, h, d, yaw) {
    if (this.shadows) this.shade.push({ item, small: false, geometry: CUBE, x, y, z, c: Math.cos(yaw), s: Math.sin(yaw), sx: w, sy: h, sz: d });
    // A little smaller than the wall, because ground floors are set back under the storeys above.
    if (w > 2 && d > 2) this.occluders.push({ x, z, w: w - 0.6, d: d - 0.6, yaw, top: y + h - 0.1 });
  }

  _bucket(list, material) {
    list.sort((a, b) => a.item - b.item || a.small - b.small);
    let vertices = 0;
    let indices = 0;
    for (const p of list) {
      vertices += p.geometry.attributes.position.count;
      indices += p.geometry.index.count;
    }
    const plain = material === CASTER;
    const position = new Float32Array(vertices * 3);
    const normal = plain ? null : new Float32Array(vertices * 3);
    const uv = plain ? null : new Float32Array(vertices * 2);
    const color = plain ? null : new Float32Array(vertices * 3);
    const source = vertices > 65535 ? new Uint32Array(indices) : new Uint16Array(indices);
    /** For each item: where its triangles start and how many, then the same for its small parts. */
    const runs = new Uint32Array(this.items.length * 4);
    let v = 0;
    let at = 0;
    for (const p of list) {
      const { position: P, normal: N, uv: T, color: C } = p.geometry.attributes;
      const item = this.items[p.item];
      const ic = Math.cos(item.yaw);
      const is = Math.sin(item.yaw);
      const base = v;
      for (let i = 0; i < P.count; i++, v++) {
        const px = P.getX(i) * p.sx;
        const pz = P.getZ(i) * p.sz;
        const x = p.x + p.c * px + p.s * pz;
        const y = p.y + P.getY(i) * p.sy;
        const z = p.z - p.s * px + p.c * pz;
        position[v * 3] = x;
        position[v * 3 + 1] = y;
        position[v * 3 + 2] = z;
        if (plain) continue;
        const dx = x - item.x;
        const dz = z - item.z;
        item.w = Math.max(item.w, Math.abs(ic * dx - is * dz) * 2);
        item.d = Math.max(item.d, Math.abs(is * dx + ic * dz) * 2);
        item.top = Math.max(item.top, y);
        const nx = N.getX(i) / p.sx;
        const ny = N.getY(i) / p.sy;
        const nz = N.getZ(i) / p.sz;
        const len = Math.hypot(nx, ny, nz) || 1;
        normal[v * 3] = (p.c * nx + p.s * nz) / len;
        normal[v * 3 + 1] = ny / len;
        normal[v * 3 + 2] = (p.c * nz - p.s * nx) / len;
        uv[v * 2] = T.getX(i);
        uv[v * 2 + 1] = T.getY(i);
        color[v * 3] = C.getX(i) * p.color.r;
        color[v * 3 + 1] = C.getY(i) * p.color.g;
        color[v * 3 + 2] = C.getZ(i) * p.color.b;
      }
      const run = p.item * 4 + (p.small && !plain ? 2 : 0);
      if (!runs[run + 1]) runs[run] = at;
      const index = p.geometry.index;
      for (let i = 0; i < index.count; i++) source[at++] = index.getX(i) + base;
      runs[run + 1] += index.count;
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute("position", new THREE.BufferAttribute(position, 3));
    if (!plain) {
      geometry.setAttribute("normal", new THREE.BufferAttribute(normal, 3));
      geometry.setAttribute("uv", new THREE.BufferAttribute(uv, 2));
      geometry.setAttribute("color", new THREE.BufferAttribute(color, 3));
    }
    geometry.setIndex(new THREE.BufferAttribute(source.slice(), 1).setUsage(THREE.DynamicDrawUsage));
    geometry.setDrawRange(0, indices);
    geometry.computeBoundingSphere();
    const mesh = new THREE.Mesh(geometry, material);
    mesh.frustumCulled = false;
    mesh.receiveShadow = !plain;
    this.group.add(mesh);
    return { mesh, source, runs };
  }

  build() {
    for (const [material, list] of this.places) this.buckets.push(this._bucket(list, material));
    if (this.shade.length) {
      this.caster = this._bucket(this.shade, CASTER);
      this.caster.mesh.castShadow = true;
      this.caster.mesh.visible = false;
      this.caster.mesh.userData.noMirror = true;
      casters.add(this.caster.mesh);
    }
    this.places.clear();
    this.shade = [];
    return this.group;
  }

  _fill({ mesh, source, runs }, order, detail) {
    const { index } = mesh.geometry;
    let at = 0;
    for (const id of order) {
      for (let k = id * 4; k <= id * 4 + 2; k += 2) {
        const n = runs[k + 1];
        if (!n || (k & 2 && detail && detail[id].shown < 2)) continue;
        index.array.set(source.subarray(runs[k], runs[k] + n), at);
        at += n;
      }
    }
    mesh.geometry.setDrawRange(0, at);
    if (at) {
      index.clearUpdateRanges();
      index.addUpdateRange(0, at);
      index.needsUpdate = true;
    }
    return at > 0;
  }

  /** all: draw every item, to get shaders and buffers ready. */
  update(view, sun, all = false) {
    const { items } = this;
    let stale = all || this.primed;
    for (const it of items) {
      it.dist = Math.max(0, Math.hypot(it.x - view.x, it.z - view.z) - Math.max(it.w, it.d) / 2);
      if (stale || it.dist > it.range || it.shown === 2) continue;
      const want = it.dist < DETAIL_RANGE ? 2 : 1;
      if (want > it.shown && view.box(it)) stale = true;
    }
    if (stale) {
      const order = [];
      items.forEach((it, id) => {
        it.shown = all || (it.dist < it.range + SPARE_RANGE && view.box(it, SPARE_ANGLE)) ? (all || it.dist < DETAIL_RANGE + SPARE_RANGE ? 2 : 1) : 0;
        if (it.shown) order.push(id);
      });
      order.sort((a, b) => items[a].dist - items[b].dist);
      for (const b of this.buckets) b.mesh.visible = this._fill(b, order, items);
      this.shownCount = order.length;
    }
    if (this.caster && sun) this._cast(sun, all);
    this.primed = all;
  }

  /** Refills the shadow mesh when a building comes within reach of the sun's shadow map. */
  _cast({ centre, right, up, reach }, all) {
    const inside = (it, spare) => {
      const r = Math.hypot(it.w, it.d) / 2 + spare;
      const dx = it.x - centre.x;
      const dz = it.z - centre.z;
      // Height moves a wall along the light's upward axis only.
      const tall = Math.max(0, it.top - centre.y) * Math.abs(up.y);
      const u = dx * up.x + dz * up.z;
      return Math.abs(dx * right.x + dz * right.z) < reach + r && u < reach + r + 8 && u + tall > -reach - r - 8;
    };
    if (!all && !this.primed && !this.items.some((it) => !it.cast && inside(it, 0))) return;
    const order = [];
    this.items.forEach((it, id) => {
      it.cast = all || inside(it, 15);
      if (it.cast) order.push(id);
    });
    this._fill(this.caster, order, null);
  }

  dispose() {
    if (this.caster) casters.delete(this.caster.mesh);
  }
}
