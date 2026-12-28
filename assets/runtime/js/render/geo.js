import * as THREE from "three";

const WHITE = new THREE.Color(1, 1, 1);
const _p = new THREE.Vector3();
const _n = new THREE.Vector3();
const _e1 = new THREE.Vector3();
const _e2 = new THREE.Vector3();
const _colors = new Map();

export function hex(value) {
  if (value && value.isColor) return value;
  let c = _colors.get(value);
  if (!c) {
    c = new THREE.Color(value);
    _colors.set(value, c);
  }
  return c;
}

/**
 * Accumulates primitives into one buffer per material, so an object made of
 * dozens of parts costs a handful of draw calls. Every built geometry is owned
 * by its caller and may be disposed freely; only materials are shared.
 */
export class MeshBatch {
  constructor() {
    this.buckets = new Map();
    this.stack = [];
    this.matrix = null;
  }

  push(x = 0, y = 0, z = 0, ry = 0) {
    const m = new THREE.Matrix4().makeRotationY(ry).setPosition(x, y, z);
    this.stack.push(this.matrix);
    this.matrix = this.matrix ? this.matrix.clone().multiply(m) : m;
    return this;
  }

  pop() {
    this.matrix = this.stack.pop() || null;
    return this;
  }

  _bucket(material) {
    let b = this.buckets.get(material);
    if (!b) {
      b = { position: [], normal: [], uv: [], color: [], index: [] };
      this.buckets.set(material, b);
    }
    return b;
  }

  _vertex(b, p, n, u, v, c) {
    _p.set(p[0], p[1], p[2]);
    _n.copy(n);
    if (this.matrix) {
      _p.applyMatrix4(this.matrix);
      _n.transformDirection(this.matrix);
    }
    b.position.push(_p.x, _p.y, _p.z);
    b.normal.push(_n.x, _n.y, _n.z);
    b.uv.push(u, v);
    b.color.push(c.r, c.g, c.b);
    return b.position.length / 3 - 1;
  }

  /** Corners run bottom-left, bottom-right, top-right, top-left as seen from outside. */
  quad(material, a, b, c, d, uv = [0, 0, 1, 1], color = WHITE) {
    const bucket = this._bucket(material);
    const col = hex(color);
    _e1.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
    _e2.set(d[0] - a[0], d[1] - a[1], d[2] - a[2]);
    const n = _e1.cross(_e2).normalize().clone();
    const i = this._vertex(bucket, a, n, uv[0], uv[1], col);
    this._vertex(bucket, b, n, uv[2], uv[1], col);
    this._vertex(bucket, c, n, uv[2], uv[3], col);
    this._vertex(bucket, d, n, uv[0], uv[3], col);
    bucket.index.push(i, i + 1, i + 2, i, i + 2, i + 3);
  }

  tri(material, a, b, c, uvs, color = WHITE) {
    const bucket = this._bucket(material);
    const col = hex(color);
    _e1.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
    _e2.set(c[0] - a[0], c[1] - a[1], c[2] - a[2]);
    const n = _e1.cross(_e2).normalize().clone();
    const i = this._vertex(bucket, a, n, uvs[0], uvs[1], col);
    this._vertex(bucket, b, n, uvs[2], uvs[3], col);
    this._vertex(bucket, c, n, uvs[4], uvs[5], col);
    bucket.index.push(i, i + 1, i + 2);
  }

  /** Box standing on y0. UVs are in metres / uvScale so grime keeps one density. */
  box(material, cx, y0, cz, w, h, d, color = WHITE, { uvScale = 4, bottom = false } = {}) {
    const x0 = cx - w / 2;
    const x1 = cx + w / 2;
    const z0 = cz - d / 2;
    const z1 = cz + d / 2;
    const y1 = y0 + h;
    const s = 1 / uvScale;
    const ou = (cx + cz) * 0.37;
    const uw = [ou, y0 * s, ou + w * s, y1 * s];
    const ud = [ou, y0 * s, ou + d * s, y1 * s];
    this.quad(material, [x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1], uw, color);
    this.quad(material, [x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0], uw, color);
    this.quad(material, [x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1], ud, color);
    this.quad(material, [x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0], ud, color);
    const ut = [ou, 0, ou + w * s, d * s];
    this.quad(material, [x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0], ut, color);
    if (bottom) this.quad(material, [x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1], ut, color);
  }

  /** Square-section member between two points: struts, cables, rails, ducts. */
  beam(material, from, to, thickness, color = WHITE, depth = thickness) {
    const a = new THREE.Vector3(...from);
    const b = new THREE.Vector3(...to);
    const dir = b.clone().sub(a);
    const len = dir.length();
    if (len < 1e-4) return;
    dir.divideScalar(len);
    const ref = Math.abs(dir.y) > 0.98 ? new THREE.Vector3(0, 0, 1) : new THREE.Vector3(0, 1, 0);
    const side = dir.clone().cross(ref).normalize().multiplyScalar(thickness / 2);
    const up = side.clone().cross(dir).normalize().multiplyScalar(depth / 2);
    const corner = (base, s, u) => [
      base.x + side.x * s + up.x * u,
      base.y + side.y * s + up.y * u,
      base.z + side.z * s + up.z * u,
    ];
    const ring = [
      [-1, -1],
      [1, -1],
      [1, 1],
      [-1, 1],
    ];
    const uv = [0, 0, len / 4, thickness / 4];
    for (let i = 0; i < 4; i++) {
      const [s0, u0] = ring[i];
      const [s1, u1] = ring[(i + 1) % 4];
      this.quad(material, corner(b, s0, u0), corner(a, s0, u0), corner(a, s1, u1), corner(b, s1, u1), uv, color);
    }
    this.quad(material, corner(a, 1, -1), corner(a, -1, -1), corner(a, -1, 1), corner(a, 1, 1), [0, 0, 0.1, 0.1], color);
    this.quad(material, corner(b, -1, -1), corner(b, 1, -1), corner(b, 1, 1), corner(b, -1, 1), [0, 0, 0.1, 0.1], color);
  }

  cylinder(material, cx, y0, cz, r0, r1, h, segments = 8, color = WHITE, { cap = true } = {}) {
    const bucket = this._bucket(material);
    const col = hex(color);
    const y1 = y0 + h;
    const slope = (r0 - r1) / (h || 1);
    const start = bucket.position.length / 3;
    const n = new THREE.Vector3();
    for (let i = 0; i <= segments; i++) {
      const a = (i / segments) * Math.PI * 2;
      const s = Math.sin(a);
      const c = Math.cos(a);
      n.set(s, slope, c).normalize();
      const u = (i / segments) * Math.max(1, Math.round((r0 * 6.28) / 4));
      this._vertex(bucket, [cx + s * r0, y0, cz + c * r0], n, u, y0 / 4, col);
      this._vertex(bucket, [cx + s * r1, y1, cz + c * r1], n, u, y1 / 4, col);
    }
    for (let i = 0; i < segments; i++) {
      const k = start + i * 2;
      bucket.index.push(k, k + 2, k + 3, k, k + 3, k + 1);
    }
    if (cap && r1 > 0.001) {
      n.set(0, 1, 0);
      const mid = this._vertex(bucket, [cx, y1, cz], n, 0.5, 0.5, col);
      for (let i = 0; i <= segments; i++) {
        const a = (i / segments) * Math.PI * 2;
        this._vertex(bucket, [cx + Math.sin(a) * r1, y1, cz + Math.cos(a) * r1], n, 0.5 + Math.sin(a) * 0.4, 0.5 + Math.cos(a) * 0.4, col);
      }
      for (let i = 0; i < segments; i++) bucket.index.push(mid, mid + 1 + i, mid + 2 + i);
    }
  }

  build({ castShadow = true, receiveShadow = true } = {}) {
    const group = new THREE.Group();
    for (const [material, b] of this.buckets) {
      if (!b.index.length) continue;
      const geometry = new THREE.BufferGeometry();
      geometry.setAttribute("position", new THREE.Float32BufferAttribute(b.position, 3));
      geometry.setAttribute("normal", new THREE.Float32BufferAttribute(b.normal, 3));
      geometry.setAttribute("uv", new THREE.Float32BufferAttribute(b.uv, 2));
      geometry.setAttribute("color", new THREE.Float32BufferAttribute(b.color, 3));
      geometry.setIndex(b.index);
      const mesh = new THREE.Mesh(geometry, material);
      mesh.castShadow = castShadow && !material.userData.noShadow;
      mesh.receiveShadow = receiveShadow;
      group.add(mesh);
    }
    return group;
  }
}

/**
 * Bakes several batch-built groups into one mesh per material and disposes the
 * sources. Streamed chunks use this so building count does not drive draw calls.
 */
export function mergeStatic(groups) {
  const byMaterial = new Map();
  for (const group of groups) {
    group.updateMatrixWorld(true);
    group.traverse((o) => {
      if (!o.isMesh) return;
      if (!byMaterial.has(o.material)) byMaterial.set(o.material, []);
      byMaterial.get(o.material).push(o);
    });
  }
  const out = new THREE.Group();
  for (const [material, meshes] of byMaterial) {
    let vertices = 0;
    let indices = 0;
    for (const m of meshes) {
      m.geometry.applyMatrix4(m.matrixWorld);
      vertices += m.geometry.attributes.position.count;
      indices += m.geometry.index.count;
    }
    const geometry = new THREE.BufferGeometry();
    for (const [name, size] of [["position", 3], ["normal", 3], ["uv", 2], ["color", 3]]) {
      const array = new Float32Array(vertices * size);
      let at = 0;
      for (const m of meshes) {
        array.set(m.geometry.attributes[name].array, at);
        at += m.geometry.attributes[name].array.length;
      }
      geometry.setAttribute(name, new THREE.BufferAttribute(array, size));
    }
    const index = vertices > 65535 ? new Uint32Array(indices) : new Uint16Array(indices);
    let at = 0;
    let base = 0;
    for (const m of meshes) {
      const src = m.geometry.index.array;
      for (let i = 0; i < src.length; i++) index[at++] = src[i] + base;
      base += m.geometry.attributes.position.count;
      m.geometry.dispose();
    }
    geometry.setIndex(new THREE.BufferAttribute(index, 1));
    const mesh = new THREE.Mesh(geometry, material);
    mesh.castShadow = meshes[0].castShadow;
    mesh.receiveShadow = meshes[0].receiveShadow;
    out.add(mesh);
  }
  return out;
}

const _m = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _s = new THREE.Vector3();
const _up = new THREE.Vector3(0, 1, 0);

const twins = new WeakMap();
const depthTwins = new Map();

/**
 * The copy of a material that instanced meshes draw with. One material shared by plain and
 * instanced meshes makes three.js look its shader up again on every switch between them.
 */
export function instancedTwin(material) {
  let twin = twins.get(material);
  if (!twin) twins.set(material, (twin = material.clone()));
  return twin;
}

/** Points an InstancedMesh at materials nothing else draws with, for the picture and for its shadow. */
export function separateInstanced(mesh) {
  const source = mesh.material;
  mesh.material = instancedTwin(source);
  const key = `${mesh.instanceColor ? 1 : 0}:${source.alphaTest > 0 ? source.uuid : ""}`;
  if (!depthTwins.has(key)) {
    depthTwins.set(key, new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, alphaTest: source.alphaTest, map: source.alphaTest > 0 ? source.map : null }));
  }
  mesh.customDepthMaterial = depthTwins.get(key);
  // A geometry object of its own, sharing the same buffers, keeps the GPU from rebinding every attribute on each draw.
  const shell = new THREE.BufferGeometry();
  Object.assign(shell.attributes, mesh.geometry.attributes);
  shell.setIndex(mesh.geometry.index);
  shell.boundingSphere = mesh.geometry.boundingSphere;
  mesh.geometry = shell;
  return mesh;
}

/** Frees an InstancedMesh made by `separateInstanced` but keeps the buffers other copies still use. */
export function disposeInstanced(mesh) {
  mesh.dispose();
  mesh.geometry.attributes = {};
  mesh.geometry.index = null;
  mesh.geometry.dispose();
}

/**
 * Places many copies of a few parts. A part is a list of {geometry, material}
 * (what `partsOf` returns); each becomes one InstancedMesh, so thousands of
 * modules cost only as many draw calls as there are distinct parts.
 */
export class Instancer {
  constructor() {
    this.items = new Map();
    this.count = 0;
  }

  add(parts, x, y, z, yaw = 0, sx = 1, sy = 1, sz = 1, color = null) {
    let bucket = this.items.get(parts);
    if (!bucket) {
      bucket = { matrices: [], colors: [] };
      this.items.set(parts, bucket);
    }
    _m.compose(_p.set(x, y, z), _q.setFromAxisAngle(_up, yaw), _s.set(sx, sy, sz));
    for (let i = 0; i < 16; i++) bucket.matrices.push(_m.elements[i]);
    const c = color === null ? WHITE : hex(color);
    bucket.colors.push(c.r, c.g, c.b);
    this.count += 1;
  }

  build() {
    const group = new THREE.Group();
    for (const [parts, bucket] of this.items) {
      const matrices = new Float32Array(bucket.matrices);
      const colors = new Float32Array(bucket.colors);
      for (const part of parts) {
        const mesh = new THREE.InstancedMesh(part.geometry, part.material, 0);
        mesh.count = colors.length / 3;
        mesh.instanceMatrix = new THREE.InstancedBufferAttribute(matrices, 16);
        mesh.instanceColor = new THREE.InstancedBufferAttribute(colors, 3);
        mesh.castShadow = part.castShadow !== false && !part.material.userData.noShadow;
        mesh.receiveShadow = true;
        mesh.userData.sharedGeometry = true;
        mesh.computeBoundingSphere();
        group.add(separateInstanced(mesh));
      }
    }
    return group;
  }
}

/** Runs `draw(batch)` once and returns its geometry as reusable parts. */
export function partsOf(draw, { castShadow = true } = {}) {
  const batch = new MeshBatch();
  draw(batch);
  return batch.build().children.map((m) => ({ geometry: m.geometry, material: m.material, castShadow }));
}
