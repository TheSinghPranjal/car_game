import * as THREE from "three";
import { mulberry32 } from "../math.js";
import { partsOf } from "./geo.js";
import { makeBarkMaps, makeLeafAlpha, makeRockMaps } from "./textures.js";

const bark = makeBarkMaps();
const barkMat = new THREE.MeshStandardMaterial({ map: bark.color, bumpMap: bark.displacement, bumpScale: 2, roughness: 0.9, vertexColors: true });
const leafMat = new THREE.MeshStandardMaterial({ alphaMap: makeLeafAlpha(), alphaTest: 0.4, side: THREE.DoubleSide, roughness: 0.85, vertexColors: true });
const needleMat = new THREE.MeshStandardMaterial({ roughness: 0.9, vertexColors: true });
const cactusMat = new THREE.MeshStandardMaterial({ roughness: 0.85, vertexColors: true });
const rockMat = new THREE.MeshStandardMaterial({ map: makeRockMaps().color, roughness: 0.95, vertexColors: true, flatShading: true });

const VARIANTS = 4;
const cache = new Map();

function template(name, draw) {
  if (!cache.has(name)) cache.set(name, partsOf(draw));
  return cache.get(name);
}

function branch(b, from, dir, length, radius, depth, rng) {
  const tip = from.clone().addScaledVector(dir, length);
  b.beam(barkMat, from.toArray(), tip.toArray(), radius * 2, 0xffffff);
  if (depth === 0) {
    const tone = [0x4a8a40, 0x3d7a3a, 0x5a9446][Math.floor(rng() * 3)];
    for (let i = 0; i < 4; i++) {
      const a = rng() * Math.PI;
      const r = 1 + rng() * 0.5;
      const x = Math.cos(a) * r;
      const z = Math.sin(a) * r;
      const lean = (rng() - 0.5) * 1.2;
      const c = tip.clone().add(new THREE.Vector3((rng() - 0.5) * 0.8, (rng() - 0.3) * 0.7, (rng() - 0.5) * 0.8));
      b.quad(leafMat, [c.x - x, c.y - r, c.z - z - lean], [c.x + x, c.y - r, c.z + z - lean], [c.x + x, c.y + r, c.z + z + lean], [c.x - x, c.y + r, c.z - z + lean], [0, 0, 1, 1], tone);
    }
    return;
  }
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2 + rng();
    const next = new THREE.Vector3(dir.x + Math.cos(a) * 0.75, Math.max(0.3, dir.y * 0.8), dir.z + Math.sin(a) * 0.75).normalize();
    branch(b, tip, next, length * (0.6 + rng() * 0.12), radius * 0.6, depth - 1, rng);
  }
}

/** Reusable tree, cactus and rock parts for an Instancer. kind: oak, pine, cactus, rock. */
export function foliageParts(kind, pick) {
  const v = Math.floor(pick * VARIANTS) % VARIANTS;
  return template(`${kind}:${v}`, (b) => {
    const rng = mulberry32(v * 97 + kind.length * 13);
    if (kind === "oak") branch(b, new THREE.Vector3(), new THREE.Vector3(0, 1, 0), 2.2, 0.17, 2, rng);
    else if (kind === "pine") {
      const h = 6 + rng() * 3;
      b.cylinder(barkMat, 0, 0, 0, 0.2, 0.08, h * 0.9, 6);
      for (let i = 0; i < 5; i++) {
        const t = i / 5;
        b.cylinder(needleMat, 0, h * (0.16 + t * 0.66), 0, (1 - t * 0.75) * 1.75, 0.06, h * 0.3, 8, i % 2 ? 0x2b5c3c : 0x234f33, { cap: false });
      }
    } else if (kind === "cactus") {
      b.cylinder(cactusMat, 0, 0, 0, 0.3, 0.24, 2.6 + rng(), 8, 0x4a8544);
      for (const s of v % 2 ? [-1, 1] : [1]) {
        const y = 0.9 + rng() * 0.6;
        b.beam(cactusMat, [0, y, 0], [s * 0.75, y + 0.1, 0], 0.26, 0x4a8544);
        b.cylinder(cactusMat, s * 0.75, y, 0, 0.16, 0.13, 1.1, 7, 0x4a8544);
      }
    } else {
      const geo = new THREE.IcosahedronGeometry(1, 1);
      const p = geo.attributes.position;
      const dent = new Map();
      const at = (i) => {
        const key = [p.getX(i), p.getY(i), p.getZ(i)].map((n) => n.toFixed(3)).join();
        if (!dent.has(key)) dent.set(key, 0.75 + rng() * 0.45);
        const k = dent.get(key);
        return [p.getX(i) * k, p.getY(i) * k * 0.75 + 0.35, p.getZ(i) * k];
      };
      for (let i = 0; i < p.count; i += 3) b.tri(rockMat, at(i), at(i + 1), at(i + 2), [0, 0, 1, 0, 0.5, 1]);
    }
  });
}
