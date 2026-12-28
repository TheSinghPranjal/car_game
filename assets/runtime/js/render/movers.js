import * as THREE from "three";
import { buildCarMesh } from "./vehicles.js";
import { MeshBatch, separateInstanced } from "./geo.js";

const _m = new THREE.Matrix4();
const _w = new THREE.Matrix4();
const _spin = new THREE.Matrix4();
const _c = new THREE.Color();
const _q = new THREE.Quaternion();
const _e = new THREE.Euler();
const _p = new THREE.Vector3();
const _s = new THREE.Vector3();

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
      const paint = mesh.material.clearcoat > 0 && !mesh.material.transparent;
      if (paint) {
        cars.forEach((car, i) => spots.forEach((_, k) => im.setColorAt(i * spots.length + k, _c.setHSL(car.tint, car.tint > 0.5 ? 0.12 : 0.62, 0.32 + ((car.tint * 7) % 1) * 0.4))));
      }
      scene.add(separateInstanced(im));
      return { im, spots };
    });
  }

  sync(groundAt) {
    this.cars.forEach((car, i) => {
      const hx = Math.sin(car.yaw);
      const hz = Math.cos(car.yaw);
      const f = groundAt(car.x + hx * 1.3, car.z + hz * 1.3);
      const r = groundAt(car.x - hx * 1.3, car.z - hz * 1.3);
      _w.compose(_p.set(car.x, (f + r) / 2, car.z), _q.setFromEuler(_e.set(-Math.atan2(f - r, 2.6), car.yaw, 0, "YXZ")), _s.set(1, 1, 1));
      _spin.makeRotationX(car.spin);
      for (const { im, spots } of this.parts) {
        spots.forEach((spot, k) => {
          _m.multiplyMatrices(_w, spot.local);
          if (spot.spin) _m.multiply(_spin);
          im.setMatrixAt(i * spots.length + k, _m);
        });
        im.instanceMatrix.needsUpdate = true;
      }
    });
  }
}

export class TrafficView {
  constructor(scene, traffic, defs) {
    this.fleets = defs
      .map((def, i) => ({ def, cars: traffic.cars.filter((c) => c.model % defs.length === i) }))
      .filter((f) => f.cars.length)
      .map((f) => new Fleet(scene, f.def, f.cars));
  }

  sync(groundAt) {
    for (const f of this.fleets) f.sync(groundAt);
  }
}

const SHIRTS = ["#c8372d", "#2f6fb0", "#e6b32e", "#3d8a55", "#e9e6df", "#2c2f38", "#8a4fa0", "#e07a35"];

export class CrowdView {
  constructor(scene, crowd) {
    this.crowd = crowd;
    const cloth = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9 });
    const draw = (fn) => {
      const batch = new MeshBatch();
      fn(batch);
      return batch.build().children[0].geometry;
    };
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
    this.body = make(draw((b) => {
      b.box(cloth, 0, 0.82, 0, 0.42, 0.6, 0.24);
      b.box(cloth, 0, 1.36, 0, 0.3, 0.07, 0.2);
    }));
    this.head = make(draw((b) => {
      b.box(cloth, 0, 1.45, 0, 0.2, 0.25, 0.22, 0xd9a47c);
      b.box(cloth, 0, 1.64, -0.02, 0.23, 0.1, 0.25, 0x2a211c);
    }));
    this.leg = make(draw((b) => b.box(cloth, 0, -0.82, 0, 0.16, 0.84, 0.18, 0x2e3a4c)));
    this.legR = make(this.leg.geometry);
    this.arm = make(draw((b) => {
      b.box(cloth, 0, -0.42, 0, 0.11, 0.44, 0.13);
      b.box(cloth, 0, -0.54, 0, 0.1, 0.13, 0.11, 0xd9a47c);
    }));
    this.armR = make(this.arm.geometry);
    crowd.agents.forEach((a, i) => {
      _c.set(SHIRTS[Math.floor(a.tint * SHIRTS.length)]);
      for (const m of [this.body, this.arm, this.armR]) m.setColorAt(i, _c);
      _c.setScalar(0.45 + ((a.tint * 13) % 1) * 0.6);
      this.head.setColorAt(i, _c);
    });
    _c.setScalar(1);
    for (const m of [this.leg, this.legR]) for (let i = 0; i < n; i++) m.setColorAt(i, _c);
    this.all = [this.body, this.head, this.leg, this.legR, this.arm, this.armR];
    for (const m of this.all) separateInstanced(m);
  }

  sync(active, groundAt) {
    active.forEach((a, i) => {
      const swing = Math.sin(a.phase);
      const hop = a.cheer * Math.max(0, Math.sin(a.phase)) * 0.14;
      _w.compose(_p.set(a.x, groundAt(a.x, a.z) + hop, a.z), _q.setFromEuler(_e.set(0, a.yaw, 0)), _s.setScalar(a.size));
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
      limb(this.arm, -0.27, 1.4, -stride - raise, -0.12 - a.cheer * 0.25);
      limb(this.armR, 0.27, 1.4, stride - raise, 0.12 + a.cheer * 0.25);
      const c = SHIRTS[Math.floor(a.tint * SHIRTS.length)];
      _c.set(c);
      this.body.setColorAt(i, _c);
      this.arm.setColorAt(i, _c);
      this.armR.setColorAt(i, _c);
    });
    for (const m of this.all) {
      m.count = active.length;
      m.instanceMatrix.needsUpdate = true;
      if (m.instanceColor) m.instanceColor.needsUpdate = true;
    }
  }
}
