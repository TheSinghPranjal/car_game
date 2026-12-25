import * as THREE from "three";
import { makeBarkMaps, makeLeafAlpha, makeRockMaps } from "./textures.js";

const bark = makeBarkMaps();
const leafAlpha = makeLeafAlpha();
const rockMaps = makeRockMaps();

const barkMat = new THREE.MeshStandardMaterial({
  map: bark.color,
  displacementMap: bark.displacement,
  displacementScale: 0.08,
  roughness: 0.9,
});

function leafMat(color) {
  return new THREE.MeshStandardMaterial({
    color,
    alphaMap: leafAlpha,
    transparent: true,
    alphaTest: 0.35,
    side: THREE.DoubleSide,
    roughness: 0.8,
    displacementMap: bark.displacement,
    displacementScale: 0.04,
  });
}

export function buildFractalTree(kind = "oak", rng = Math.random) {
  const group = new THREE.Group();
  const depth = kind === "pine" ? 4 : 5;
  grow(group, new THREE.Vector3(0, 0, 0), new THREE.Vector3(0, 1, 0), kind === "pine" ? 2.4 : 2.1, 0.16, depth, kind, rng);
  group.traverse((o) => {
    if (o.isMesh) {
      o.castShadow = true;
      o.receiveShadow = true;
    }
  });
  return group;
}

function grow(parent, origin, dir, length, radius, depth, kind, rng) {
  if (depth <= 0 || length < 0.25) {
    addLeaves(parent, origin, kind, rng);
    return;
  }
  const geom = new THREE.CylinderGeometry(radius * 0.65, radius, length, 6, 3);
  const mesh = new THREE.Mesh(geom, barkMat);
  const mid = origin.clone().add(dir.clone().multiplyScalar(length * 0.5));
  mesh.position.copy(mid);
  mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.clone().normalize());
  parent.add(mesh);
  const tip = origin.clone().add(dir.clone().multiplyScalar(length));
  const branches = kind === "pine" ? 3 : 2;
  for (let i = 0; i < branches; i++) {
    const next = dir.clone();
    next.x += (rng() - 0.5) * 0.9;
    next.z += (rng() - 0.5) * 0.9;
    next.y = Math.max(0.25, next.y * (0.75 + rng() * 0.2));
    next.normalize();
    grow(parent, tip, next, length * (0.62 + rng() * 0.1), radius * 0.62, depth - 1, kind, rng);
  }
}

function addLeaves(parent, origin, kind, rng) {
  const mat = leafMat(kind === "pine" ? 0x1f4d32 : 0x3d7a3a);
  for (let i = 0; i < 3; i++) {
    const card = new THREE.Mesh(new THREE.PlaneGeometry(1.3, 1.3, 4, 4), mat);
    card.position.copy(origin);
    card.position.x += (rng() - 0.5) * 0.4;
    card.position.z += (rng() - 0.5) * 0.4;
    card.rotation.y = rng() * Math.PI;
    card.rotation.x = (rng() - 0.5) * 0.4;
    parent.add(card);
  }
}

export function buildPalm() {
  const g = new THREE.Group();
  const trunkMat = new THREE.MeshStandardMaterial({ color: 0x8a6a3a, roughness: 0.92 });
  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.2, 4.2, 8), trunkMat);
  trunk.position.y = 2.1;
  trunk.rotation.z = 0.06;
  g.add(trunk);
  const leafMat = new THREE.MeshStandardMaterial({ color: 0x2f7a3a, roughness: 0.72, side: THREE.DoubleSide });
  for (let i = 0; i < 8; i++) {
    const leaf = new THREE.Mesh(new THREE.PlaneGeometry(0.9, 3.1), leafMat);
    const yaw = (i / 8) * Math.PI * 2;
    leaf.position.set(Math.sin(yaw) * 1.05, 4.15, Math.cos(yaw) * 1.05);
    leaf.rotation.y = yaw;
    leaf.rotation.x = 0.85;
    g.add(leaf);
  }
  g.traverse((o) => {
    if (o.isMesh) o.castShadow = true;
  });
  return g;
}

export function buildCactus() {
  const g = new THREE.Group();
  const mat = new THREE.MeshStandardMaterial({ color: 0x3f7a3a, roughness: 0.85, displacementMap: bark.displacement, displacementScale: 0.05 });
  const body = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.32, 2.2, 8, 4), mat);
  body.position.y = 1.3;
  body.castShadow = true;
  g.add(body);
  return g;
}

export function buildRock(scale = 1) {
  const geo = new THREE.IcosahedronGeometry(1.1 * scale, 2);
  const mat = new THREE.MeshStandardMaterial({
    map: rockMaps.color,
    displacementMap: rockMaps.displacement,
    displacementScale: 0.28 * scale,
    alphaMap: rockMaps.alpha,
    transparent: true,
    alphaTest: 0.2,
    roughness: 0.95,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  mesh.position.y = 0.4 * scale;
  return mesh;
}
