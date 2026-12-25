import * as THREE from "three";
import { MeshBatch } from "./geo.js";
import { getMaterial, signUv, surfaceEnv } from "./surfaces.js";

function envOf(options = {}) {
  return surfaceEnv(options);
}

function finish(batch) {
  const group = batch.build();
  group.traverse((o) => {
    if (o.isMesh) {
      o.castShadow = true;
      o.receiveShadow = true;
    }
  });
  return group;
}

export function buildCheckpointGate(roadWidth, options = {}) {
  const env = envOf(options);
  const batch = new MeshBatch();
  const metal = getMaterial("metal", env);
  const trim = getMaterial("trim", env);
  const sign = getMaterial("sign", env);
  const glow = getMaterial("glow", env);
  const half = roadWidth * 0.5 + 1.15;
  for (const side of [-1, 1]) {
    batch.box(trim, side * half, 0, 0, 0.28, 5.4, 0.28, 0x2c333a);
    batch.box(metal, side * half, 5.15, 0, 0.42, 0.18, 0.42, 0x8d949c);
    batch.box(glow, side * half, 4.55, 0.16, 0.16, 0.16, 0.08, 0x3da9fc);
  }
  batch.box(metal, 0, 5.25, 0, half * 2 + 0.4, 0.22, 0.28, 0x6d757e);
  batch.box(trim, 0, 4.55, 0.02, Math.min(4.6, roadWidth * 0.55), 0.7, 0.08, 0x1b222b);
  const sw = Math.min(4.2, roadWidth * 0.5);
  batch.quad(sign, [-sw / 2, 4.62, 0.08], [sw / 2, 4.62, 0.08], [sw / 2, 5.18, 0.08], [-sw / 2, 5.18, 0.08], signUv("checkpoint"));
  batch.quad(sign, [sw / 2, 4.62, -0.08], [-sw / 2, 4.62, -0.08], [-sw / 2, 5.18, -0.08], [sw / 2, 5.18, -0.08], signUv("checkpoint"));
  return finish(batch);
}

export function buildStartGantry(roadWidth, options = {}) {
  const env = envOf(options);
  const batch = new MeshBatch();
  const metal = getMaterial("metal", env);
  const trim = getMaterial("trim", env);
  const sign = getMaterial("sign", env);
  const glow = getMaterial("glow", env);
  const half = roadWidth * 0.5 + 1.35;
  for (const side of [-1, 1]) {
    batch.box(trim, side * half, 0, 0, 0.55, 6.6, 0.55, 0x3a4148);
    batch.box(metal, side * half, 0, 0, 0.9, 0.28, 0.9, 0x6a7178);
    batch.box(glow, side * half, 6.15, 0.3, 0.22, 0.22, 0.1, 0xff3b4a);
  }
  batch.box(metal, 0, 6.35, 0, half * 2 + 0.7, 0.28, 0.4, 0x5c646c);
  batch.box(trim, 0, 5.55, 0.04, roadWidth * 0.92, 0.95, 0.1, 0x151a20);
  const sw = roadWidth * 0.82;
  batch.quad(sign, [-sw / 2, 5.62, 0.12], [sw / 2, 5.62, 0.12], [sw / 2, 6.38, 0.12], [-sw / 2, 6.38, 0.12], signUv("start"));
  batch.quad(sign, [sw / 2, 5.62, -0.12], [-sw / 2, 5.62, -0.12], [-sw / 2, 6.38, -0.12], [sw / 2, 6.38, -0.12], signUv("finish"));
  for (let i = -2; i <= 2; i++) {
    batch.box(glow, i * 1.15, 6.42, 0.22, 0.28, 0.12, 0.12, i === 0 ? 0x3dff7a : 0xffd27a);
  }
  return finish(batch);
}

export function buildBarrierRun(points, theme, options = {}) {
  const env = envOf(options);
  const batch = new MeshBatch();
  const barrier = getMaterial("barrier", env);
  const trim = getMaterial("trim", env);
  const metal = getMaterial("metal", env);
  const kind = theme === "desert" || theme === "canyon" ? "post" : theme === "alpine" || theme === "countryside" ? "rail" : theme === "industrial" || theme === "port" ? "wall" : "jersey";

  for (let i = 0; i < points.length - 1; i++) {
    const a = points[i];
    const b = points[i + 1];
    if (kind === "post") {
      batch.cylinder(trim, a.x, a.y, a.z, 0.09, 0.08, 1.05, 6, 0x6b4a30);
      if (i % 2 === 0) batch.beam(trim, [a.x, a.y + 0.72, a.z], [b.x, b.y + 0.72, b.z], 0.08, 0x8a6238);
    } else if (kind === "rail") {
      batch.cylinder(metal, a.x, a.y, a.z, 0.06, 0.06, 0.95, 6, 0x8d949c);
      batch.beam(metal, [a.x, a.y + 0.78, a.z], [b.x, b.y + 0.78, b.z], 0.07, 0xb7c0c8);
      batch.beam(metal, [a.x, a.y + 0.42, a.z], [b.x, b.y + 0.42, b.z], 0.05, 0x9aa3ab);
    } else if (kind === "wall") {
      const mx = (a.x + b.x) * 0.5;
      const mz = (a.z + b.z) * 0.5;
      const my = (a.y + b.y) * 0.5;
      const len = Math.hypot(b.x - a.x, b.z - a.z) || 0.4;
      const yaw = Math.atan2(b.x - a.x, b.z - a.z);
      batch.push(mx, my, mz, yaw);
      batch.box(barrier, 0, 0, 0, 0.38, 1.35, len + 0.04, 0x8a8478);
      batch.pop();
    } else {
      const mx = (a.x + b.x) * 0.5;
      const mz = (a.z + b.z) * 0.5;
      const my = (a.y + b.y) * 0.5;
      const len = Math.hypot(b.x - a.x, b.z - a.z) || 0.4;
      const yaw = Math.atan2(b.x - a.x, b.z - a.z);
      batch.push(mx, my, mz, yaw);
      batch.box(barrier, 0, 0, 0, 0.46, 0.82, len + 0.05, 0xb7b1a6);
      batch.box(trim, 0, 0.82, 0, 0.28, 0.1, len + 0.05, 0x8d8880);
      if (i % 3 === 0) batch.box(getMaterial("glow", env), 0, 0.58, 0.24, 0.12, 0.08, 0.04, 0xffcc66);
      batch.pop();
    }
  }
  return finish(batch);
}

export function buildRoadSign(kind, options = {}) {
  const env = envOf(options);
  const batch = new MeshBatch();
  const metal = getMaterial("metal", env);
  const sign = getMaterial("sign", env);
  batch.cylinder(metal, 0, 0, 0, 0.05, 0.045, 2.5, 6, 0x6d757e);
  const name = kind === "bend" ? "bend" : kind === "hazard" ? "hazard" : "chevron";
  batch.quad(sign, [-0.38, 2.05, 0.04], [0.38, 2.05, 0.04], [0.38, 2.81, 0.04], [-0.38, 2.81, 0.04], signUv(name));
  return finish(batch);
}

export function buildBollard(options = {}) {
  const env = envOf(options);
  const batch = new MeshBatch();
  const trim = getMaterial("trim", env);
  const glow = getMaterial("glow", env);
  batch.cylinder(trim, 0, 0, 0, 0.11, 0.09, 0.95, 8, 0x2f353b);
  batch.cylinder(glow, 0, 0.72, 0, 0.1, 0.1, 0.08, 8, 0xffd27a);
  return finish(batch);
}

export function buildHydrant(options = {}) {
  const env = envOf(options);
  const batch = new MeshBatch();
  const metal = getMaterial("metal", env);
  batch.cylinder(metal, 0, 0, 0, 0.2, 0.18, 0.12, 8, 0x6d1a14);
  batch.cylinder(metal, 0, 0.12, 0, 0.15, 0.13, 0.62, 10, 0xb42318);
  batch.cylinder(metal, 0, 0.74, 0, 0.17, 0.1, 0.16, 10, 0x8f1d14);
  batch.cylinder(metal, 0, 0.9, 0, 0.05, 0.05, 0.08, 8, 0xd9a520);
  batch.box(metal, 0.22, 0.4, 0, 0.18, 0.1, 0.1, 0xb42318);
  batch.box(metal, -0.22, 0.4, 0, 0.18, 0.1, 0.1, 0xb42318);
  batch.cylinder(metal, 0.32, 0.36, 0, 0.045, 0.045, 0.08, 8, 0xd9a520);
  batch.cylinder(metal, -0.32, 0.36, 0, 0.045, 0.045, 0.08, 8, 0xd9a520);
  return finish(batch);
}

export function buildPlanter(options = {}) {
  const env = envOf(options);
  const batch = new MeshBatch();
  const trim = getMaterial("trim", env);
  batch.box(trim, 0, 0, 0, 1.35, 0.46, 0.74, 0x6d6258);
  batch.box(trim, 0, 0.46, 0, 1.18, 0.16, 0.58, 0x4a3b30);
  batch.cylinder(trim, -0.28, 0.58, 0, 0.22, 0.16, 0.42, 7, 0x3f6b3a);
  batch.cylinder(trim, 0.26, 0.58, 0.04, 0.2, 0.14, 0.5, 7, 0x2f5a32);
  batch.cylinder(trim, 0.02, 0.58, -0.08, 0.18, 0.12, 0.36, 7, 0x4d7a40);
  return finish(batch);
}

export function buildDumpster(options = {}) {
  const env = envOf(options);
  const batch = new MeshBatch();
  const metal = getMaterial("metal", env);
  batch.box(metal, 0, 0.12, 0, 1.8, 1.15, 1.05, 0x2f5d45);
  batch.box(metal, 0, 1.27, 0, 1.86, 0.08, 1.1, 0x244a37);
  batch.cylinder(metal, -0.7, 0, 0.42, 0.1, 0.1, 0.12, 8, 0x1b1e22);
  batch.cylinder(metal, 0.7, 0, 0.42, 0.1, 0.1, 0.12, 8, 0x1b1e22);
  return finish(batch);
}

export function buildBench(options = {}) {
  const env = envOf(options);
  const batch = new MeshBatch();
  const trim = getMaterial("trim", env);
  for (let i = 0; i < 4; i++) batch.box(trim, 0, 0.42, -0.16 + i * 0.1, 1.62, 0.05, 0.08, 0x6b4a30);
  for (let i = 0; i < 3; i++) batch.box(trim, 0, 0.58 + i * 0.12, -0.22, 1.62, 0.08, 0.05, 0x6b4a30);
  batch.box(trim, -0.7, 0, 0, 0.08, 0.42, 0.42, 0x2c333a);
  batch.box(trim, 0.7, 0, 0, 0.08, 0.42, 0.42, 0x2c333a);
  batch.box(trim, -0.7, 0.42, -0.2, 0.08, 0.5, 0.08, 0x2c333a);
  batch.box(trim, 0.7, 0.42, -0.2, 0.08, 0.5, 0.08, 0x2c333a);
  return finish(batch);
}

export function buildParkedCar(paint = 0xcfd5de, options = {}) {
  const group = new THREE.Group();
  const body = new THREE.MeshStandardMaterial({ color: paint, metalness: 0.55, roughness: 0.32 });
  const glass = new THREE.MeshStandardMaterial({ color: 0x1c2833, metalness: 0.7, roughness: 0.12 });
  const rubber = new THREE.MeshStandardMaterial({ color: 0x17191c, roughness: 0.86 });
  const dark = new THREE.MeshStandardMaterial({ color: 0x20242a, roughness: 0.5 });
  const hull = new THREE.Mesh(new THREE.BoxGeometry(1.78, 0.52, 4.15), body);
  hull.position.y = 0.52;
  const cabin = new THREE.Mesh(new THREE.BoxGeometry(1.58, 0.46, 1.9), glass);
  cabin.position.set(0, 0.98, -0.15);
  const hood = new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.16, 1.15), body);
  hood.position.set(0, 0.78, 1.25);
  group.add(hull, cabin, hood);
  const wheelGeo = new THREE.CylinderGeometry(0.32, 0.32, 0.22, 12);
  wheelGeo.rotateZ(Math.PI / 2);
  for (const [x, z] of [
    [-0.82, 1.25],
    [0.82, 1.25],
    [-0.82, -1.25],
    [0.82, -1.25],
  ]) {
    const wheel = new THREE.Mesh(wheelGeo, rubber);
    wheel.position.set(x, 0.32, z);
    group.add(wheel);
  }
  const lamp = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.1, 0.06), new THREE.MeshStandardMaterial({ color: 0xfff2cc, emissive: 0xffe6a0, emissiveIntensity: 0.4 }));
  lamp.position.set(-0.55, 0.58, 2.08);
  const lampR = lamp.clone();
  lampR.position.x = 0.55;
  const tail = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.1, 0.06), new THREE.MeshStandardMaterial({ color: 0xff3344, emissive: 0xff2233, emissiveIntensity: 0.35 }));
  tail.position.set(-0.55, 0.6, -2.08);
  const tailR = tail.clone();
  tailR.position.x = 0.55;
  const plate = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.14, 0.04), dark);
  plate.position.set(0, 0.42, -2.1);
  group.add(lamp, lampR, tail, tailR, plate);
  group.traverse((o) => {
    if (o.isMesh) {
      o.castShadow = true;
      o.receiveShadow = true;
    }
  });
  return group;
}

