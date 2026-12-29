import * as THREE from "three";
import { buildCarMesh } from "./vehicles.js";
import { mergeStatic, separateInstanced } from "./geo.js";

const _m = new THREE.Matrix4();
const _w = new THREE.Matrix4();
const _spin = new THREE.Matrix4();
const _c = new THREE.Color();
const _q = new THREE.Quaternion();
const _e = new THREE.Euler();
const _p = new THREE.Vector3();
const _s = new THREE.Vector3();

/** Further off than this, number plates and brake calipers are smaller than a pixel. */
const TINY_RANGE = 40;
/** Things this close behind the camera can still throw a shadow into view. */
const BEHIND = 28;

/** True when the camera needs a car. */
export const seesCar = (view, car, y) => Math.hypot(car.x - view.x, car.z - view.z) < BEHIND || view.spot(car.x, car.z, 2.6, y + 1.9);

/** Draws all traffic of one model with a handful of instanced parts. */
class Fleet {
  constructor(scene, def, cars) {
    this.cars = cars;
    const source = buildCarMesh(def, { paint: "#ffffff" });
    source.updateMatrixWorld(true);
    const wheels = new Set();
    for (const hub of source.userData.wheels) hub.userData.spin.traverse((o) => wheels.add(o));
    const groups = new Map();
    source.traverse((o) => {
      if (!o.isMesh) return;
      // Nitro jets and brake lamps hide by their group, not by the mesh itself.
      for (let p = o; p; p = p.parent) if (!p.visible) return;
      const key = `${o.geometry.uuid}:${o.material.uuid}`;
      if (!groups.has(key)) groups.set(key, { mesh: o, spots: [] });
      groups.get(key).spots.push({ local: o.matrixWorld.clone(), spin: wheels.has(o) });
    });
    this.parts = [...groups.values()].map(({ mesh, spots }) => {
      const im = new THREE.InstancedMesh(mesh.geometry, mesh.material, spots.length * cars.length);
      im.castShadow = mesh.castShadow;
      im.receiveShadow = mesh.receiveShadow;
      im.renderOrder = mesh.renderOrder;
      im.onBeforeRender = mesh.onBeforeRender;
      im.frustumCulled = false;
      im.userData.sharedGeometry = true;
      if (!mesh.geometry.boundingSphere) mesh.geometry.computeBoundingSphere();
      const tiny = mesh.geometry.boundingSphere.radius < 0.3;
      const paint = mesh.material.clearcoat > 0 && !mesh.material.transparent;
      if (paint) for (let i = 0; i < im.count; i++) im.setColorAt(i, _c.set("#fff"));
      scene.add(separateInstanced(im));
      return { im, spots, tiny, paint };
    });
  }

  /** Writes only the cars the camera needs, packed together. */
  sync(groundAt, view) {
    for (const p of this.parts) p.n = 0;
    for (const car of this.cars) {
      const away = Math.hypot(car.x - view.x, car.z - view.z);
      if (away > BEHIND && !view.spot(car.x, car.z, 2.6, Infinity)) continue;
      const hx = Math.sin(car.yaw);
      const hz = Math.cos(car.yaw);
      const f = groundAt(car.x + hx * 1.3, car.z + hz * 1.3);
      const r = groundAt(car.x - hx * 1.3, car.z - hz * 1.3);
      if (!seesCar(view, car, Math.max(f, r))) continue;
      _w.compose(_p.set(car.x, (f + r) / 2, car.z), _q.setFromEuler(_e.set(-Math.atan2(f - r, 2.6), car.yaw, 0, "YXZ")), _s.set(1, 1, 1));
      _spin.makeRotationX(car.spin);
      for (const p of this.parts) {
        if (p.tiny && away > TINY_RANGE) continue;
        for (const spot of p.spots) {
          _m.multiplyMatrices(_w, spot.local);
          if (spot.spin) _m.multiply(_spin);
          if (p.paint) p.im.setColorAt(p.n, _c.setHSL(car.tint, car.tint > 0.5 ? 0.12 : 0.62, 0.32 + ((car.tint * 7) % 1) * 0.4));
          p.im.setMatrixAt(p.n++, _m);
        }
      }
    }
    for (const { im, n, paint } of this.parts) {
      im.count = n;
      im.visible = n > 0;
      if (!n) continue;
      im.instanceMatrix.needsUpdate = true;
      if (paint) im.instanceColor.needsUpdate = true;
    }
  }
}

export class TrafficView {
  constructor(scene, traffic, defs) {
    this.fleets = defs
      .map((def, i) => ({ def, cars: traffic.cars.filter((c) => c.model % defs.length === i) }))
      .filter((f) => f.cars.length)
      .map((f) => new Fleet(scene, f.def, f.cars));
  }

  sync(groundAt, view) {
    for (const f of this.fleets) f.sync(groundAt, view);
  }
}

const SKINS = ["#e8b793", "#d9a07a", "#b87850", "#8d5a3a", "#5f3c28", "#c98e68"];
const PANTS = ["#26324a", "#1d1f24", "#5b4a38", "#6d7580", "#39424f", "#8a7a62"];

/** One smooth body part from a few rounded solids: [geometry, position, scale, colour]. */
function sculpt(material, solids) {
  const group = new THREE.Group();
  for (const [geometry, at, scale, color] of solids) {
    const n = geometry.attributes.position.count;
    const colors = new Float32Array(n * 3);
    _c.set(color);
    for (let i = 0; i < n; i++) colors.set([_c.r, _c.g, _c.b], i * 3);
    geometry.setAttribute("color", new THREE.BufferAttribute(colors, 3));
    const mesh = new THREE.Mesh(geometry, material);
    mesh.position.set(...at);
    mesh.scale.set(...scale);
    group.add(mesh);
  }
  return mergeStatic([group]).children[0].geometry;
}
const ball = (r, top = Math.PI) => new THREE.SphereGeometry(r, 9, 6, 0, Math.PI * 2, 0, top);
const tube = (r0, r1, h) => new THREE.CylinderGeometry(r1, r0, h, 8, 1, true);

/** Kept for the life of the page, so restarting a race adds nothing to GPU memory. */
let person = null;
const cloth = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9 });
function buildPerson(material) {
  const flat = [1, 1, 0.62];
  return {
    body: sculpt(material, [
      [tube(0.17, 0.22, 0.46), [0, 1.08, 0], flat, "#fff"],
      [ball(0.22, Math.PI / 2), [0, 1.31, 0], [1, 0.55, 0.62], "#fff"],
      [tube(0.185, 0.175, 0.12), [0, 0.84, 0], flat, "#444"],
    ]),
    head: sculpt(material, [
      [tube(0.06, 0.055, 0.14), [0, 1.45, 0], [1, 1, 1], "#ddd"],
      [ball(0.115), [0, 1.6, 0], [0.9, 1.15, 1], "#fff"],
      [ball(0.128, Math.PI * 0.52), [0, 1.625, -0.014], [0.94, 1.08, 1.02], "#2c211b"],
    ]),
    leg: sculpt(material, [
      [tube(0.055, 0.092, 0.78), [0, -0.39, 0], [1, 1, 1], "#fff"],
      [ball(0.075), [0, -0.78, 0.045], [0.85, 0.6, 1.65], "#333"],
    ]),
    arm: sculpt(material, [
      [ball(0.075), [0, -0.02, 0], [1, 1, 1], "#fff"],
      [tube(0.052, 0.068, 0.27), [0, -0.15, 0], [1, 1, 1], "#fff"],
    ]),
    hand: sculpt(material, [
      [tube(0.036, 0.045, 0.27), [0, -0.4, 0], [1, 1, 1], "#fff"],
      [ball(0.052), [0, -0.56, 0], [0.8, 1.15, 0.8], "#fff"],
    ]),
  };
}

/** A person in the distance: the same outline from a tenth of the triangles, arms down, in one piece. */
let bystander = null;
function buildBystander(material) {
  const rod = (r0, r1, h) => new THREE.CylinderGeometry(r1, r0, h, 5, 1, false);
  return sculpt(material, [
    [rod(0.17, 0.2, 0.56), [0, 1.1, 0], [1.35, 1, 0.7], "#fff"],
    [new THREE.SphereGeometry(0.128, 6, 4), [0, 1.6, 0], [0.9, 1.15, 1], "#8d6a52"],
    [rod(0.06, 0.09, 0.84), [-0.11, 0.42, 0], [1, 1, 1], "#2b2f3a"],
    [rod(0.06, 0.09, 0.84), [0.11, 0.42, 0], [1, 1, 1], "#2b2f3a"],
  ]);
}
/** Where a full person, with walking legs and waving arms, gives way to a bystander. */
const PERSON_RANGE = 42;

const SHIRTS = ["#c8372d", "#2f6fb0", "#e6b32e", "#3d8a55", "#e9e6df", "#2c2f38", "#8a4fa0", "#e07a35"];

export class CrowdView {
  constructor(scene, crowd) {
    this.crowd = crowd;
    const n = crowd.agents.length;
    const make = (geometry) => {
      const im = new THREE.InstancedMesh(geometry, cloth, n);
      im.castShadow = true;
      im.receiveShadow = true;
      im.frustumCulled = false;
      im.userData.noMirror = true;
      scene.add(im);
      return im;
    };
    const shape = (person ??= buildPerson(cloth));
    this.body = make(shape.body);
    this.head = make(shape.head);
    this.leg = make(shape.leg);
    this.legR = make(shape.leg);
    this.arm = make(shape.arm);
    this.armR = make(shape.arm);
    this.hand = make(shape.hand);
    this.handR = make(shape.hand);
    this.all = [this.body, this.head, this.leg, this.legR, this.arm, this.armR, this.hand, this.handR];
    this.far = make((bystander ??= buildBystander(cloth)));
    this.far.setColorAt(0, _c.set("#fff"));
    separateInstanced(this.far);
    // Allocates the colour buffers; `sync` fills them, because who is near the car keeps changing.
    for (const m of this.all) for (let i = 0; i < n; i++) m.setColorAt(i, _c.set("#fff"));
    for (const m of this.all) separateInstanced(m);
  }

  sync(active, groundAt, view) {
    const tone = (list, tint, k) => _c.set(list[Math.floor(((tint * k) % 1) * list.length)]);
    let i = 0;
    let far = 0;
    for (const a of active) {
      const away = Math.hypot(a.x - view.x, a.z - view.z);
      if (away > BEHIND && !view.spot(a.x, a.z, 0.6, Infinity)) continue;
      const y = groundAt(a.x, a.z);
      if (away > BEHIND && !view.spot(a.x, a.z, 0.6, y + 2.3)) continue;
      const swing = Math.sin(a.phase);
      const hop = a.cheer * Math.max(0, Math.sin(a.phase)) * 0.14;
      _w.compose(_p.set(a.x, y + hop, a.z), _q.setFromEuler(_e.set(0, a.yaw, 0)), _s.setScalar(a.size));
      if (away > PERSON_RANGE) {
        this.far.setMatrixAt(far, _w);
        this.far.setColorAt(far++, tone(SHIRTS, a.tint, 1));
        continue;
      }
      this.body.setMatrixAt(i, _w);
      this.head.setMatrixAt(i, _w);
      const stride = Math.min(1, a.speed || 0) * 0.6 * swing;
      const limb = (mesh, x, y, angle, roll) => {
        _m.makeRotationFromEuler(_e.set(angle, 0, roll)).setPosition(x, y, 0).premultiply(_w);
        mesh.setMatrixAt(i, _m);
      };
      limb(this.leg, -0.11, 0.84, stride, 0);
      limb(this.legR, 0.11, 0.84, -stride, 0);
      const raise = a.cheer * (2.5 + swing * 0.35);
      for (const m of [this.arm, this.hand]) limb(m, -0.25, 1.33, -stride - raise, -0.12 - a.cheer * 0.25);
      for (const m of [this.armR, this.handR]) limb(m, 0.25, 1.33, stride - raise, 0.12 + a.cheer * 0.25);
      tone(SHIRTS, a.tint, 1);
      for (const m of [this.body, this.arm, this.armR]) m.setColorAt(i, _c);
      tone(SKINS, a.tint, 13);
      for (const m of [this.head, this.hand, this.handR]) m.setColorAt(i, _c);
      tone(PANTS, a.tint, 29);
      for (const m of [this.leg, this.legR]) m.setColorAt(i, _c);
      i += 1;
    }
    for (const m of [...this.all, this.far]) {
      m.count = m === this.far ? far : i;
      m.visible = m.count > 0;
      if (!m.count) continue;
      m.instanceMatrix.needsUpdate = true;
      if (m.instanceColor) m.instanceColor.needsUpdate = true;
    }
  }
}
