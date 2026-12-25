import * as THREE from "three";
import { heightAt, mulberry32, hashString, Spline } from "./math.js";
import { buildBuilding } from "./meshes.js";
import { StreetLighting } from "./render/lighting.js";
import { buildCactus, buildFractalTree, buildRock } from "./render/foliage.js";
import { makeAsphaltMaps, makeGroundMaps } from "./render/textures.js";
import { buildFlowWater, updateWater } from "./render/water.js";

const PRESET = {
  low: { chunk: 2, segs: 10, shadows: false, traffic: 4, particles: 40 },
  medium: { chunk: 3, segs: 14, shadows: false, traffic: 8, particles: 80 },
  high: { chunk: 4, segs: 18, shadows: true, traffic: 12, particles: 140 },
  ultra: { chunk: 5, segs: 22, shadows: true, traffic: 16, particles: 200 },
};

export function presetConfig(name) {
  return PRESET[name] || PRESET.high;
}

export class World {
  constructor(scene, city, track, graphicsPreset, renderer, timeOfDay = "day") {
    this.scene = scene;
    this.city = city;
    this.track = track;
    this.preset = presetConfig(graphicsPreset);
    this.renderer = renderer;
    this.timeOfDay = timeOfDay;
    this.spline = new Spline(track.spline.points, track.spline.closed);
    this.chunks = new Map();
    this.root = new THREE.Group();
    scene.add(this.root);
    this.roadWidth = city.roadWidth || 12;
    this.rand = mulberry32(hashString(city.id + track.id));
    this.gates = [];
    this.asphalt = makeAsphaltMaps();
    this.groundMaps = makeGroundMaps(city.ground);
    this._buildSky();
    this._buildRoad();
    this._buildGates();
    this._buildLandmarks();
    if (city.water) this._buildWater();
  }

  height(x, z) {
    return heightAt(this.city.height, x, z);
  }

  surfaceAt(x, z) {
    const c = this.spline.closest(x, z);
    if (c.distance <= this.roadWidth * 0.55) {
      return this.track.surface || this.city.defaultSurface || "asphalt";
    }
    if (this.city.id === "frost_peak" && Math.hypot(x, z) < 55) return "ice";
    return this.city.offroadSurface || "dirt";
  }

  updateStreaming(x, z) {
    const size = 128;
    const cx = Math.floor(x / size);
    const cz = Math.floor(z / size);
    const r = this.preset.chunk;
    const keep = new Set();
    for (let ix = cx - r; ix <= cx + r; ix++) {
      for (let iz = cz - r; iz <= cz + r; iz++) {
        const key = `${ix}:${iz}`;
        keep.add(key);
        if (!this.chunks.has(key)) this.chunks.set(key, this._buildChunk(ix, iz, size));
      }
    }
    for (const [key, group] of this.chunks) {
      if (!keep.has(key)) {
        this.root.remove(group);
        group.traverse((o) => {
          if (o.geometry) o.geometry.dispose();
        });
        this.chunks.delete(key);
      }
    }
  }

  _buildSky() {
    this.lighting = new StreetLighting(this.scene, this.renderer, this.preset, this.timeOfDay);
  }

  update(dt, x, z) {
    this.lighting.follow(x, z);
    updateWater(this.water, dt);
  }

  _buildRoad() {
    const pts = [];
    const samples = Math.max(40, Math.floor(this.spline.length / 4));
    for (let i = 0; i <= samples; i++) {
      const s = this.spline.sample((i / samples) * this.spline.length);
      pts.push(s);
    }
    const half = this.roadWidth / 2;
    const positions = [];
    const indices = [];
    for (let i = 0; i < pts.length; i++) {
      const p = pts[i];
      const nx = -p.tz;
      const nz = p.tx;
      const y = this.height(p.x, p.z) + 0.22;
      positions.push(p.x + nx * half, y, p.z + nz * half);
      positions.push(p.x - nx * half, y, p.z - nz * half);
      if (i < pts.length - 1) {
        const a = i * 2;
        indices.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
    geo.setIndex(indices);
    geo.computeVertexNormals();
    const color = this.track.surface === "ice" ? 0xd5e7f4 : this.track.surface === "sand" ? 0xb08958 : 0xffffff;
    const mesh = new THREE.Mesh(
      geo,
      new THREE.MeshStandardMaterial({
        color,
        map: this.track.surface === "ice" || this.track.surface === "sand" ? null : this.asphalt.color,
        displacementMap: this.asphalt.displacement,
        displacementScale: 0.04,
        roughness: 0.78,
        metalness: 0.08,
        side: THREE.DoubleSide,
      }),
    );
    mesh.receiveShadow = true;
    mesh.renderOrder = 1;
    this.root.add(mesh);

    const edgeMat = new THREE.MeshBasicMaterial({ color: 0xf4f1e8 });
    for (let i = 0; i < pts.length; i += 2) {
      const p = pts[i];
      const nx = -p.tz;
      const nz = p.tx;
      for (const side of [-1, 1]) {
        const edge = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.04, 2.2), edgeMat);
        edge.position.set(p.x + nx * side * (half - 0.2), this.height(p.x, p.z) + 0.26, p.z + nz * side * (half - 0.2));
        edge.rotation.y = p.heading;
        this.root.add(edge);
      }
    }

    const lineMat = new THREE.MeshBasicMaterial({ color: 0xf0d060 });
    for (let i = 0; i < pts.length; i += 3) {
      const p = pts[i];
      const dash = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.03, 1.6), lineMat);
      dash.position.set(p.x, this.height(p.x, p.z) + 0.28, p.z);
      dash.rotation.y = p.heading;
      this.root.add(dash);
    }

    const lampEvery = 8;
    for (let i = 0; i < pts.length; i += lampEvery) {
      const p = pts[i];
      const nx = -p.tz;
      const nz = p.tx;
      this.lighting.addLantern(p.x + nx * (half + 1.4), this.height(p.x, p.z), p.z + nz * (half + 1.4));
    }
  }

  _buildGates() {
    const count = this.track.spline.closed ? 8 : 5;
    for (let i = 0; i < count; i++) {
      const s = this.spline.sample((i / count) * this.spline.length);
      const gate = new THREE.Mesh(
        new THREE.TorusGeometry(5.5, 0.18, 8, 20),
        new THREE.MeshStandardMaterial({ color: 0x3da9fc, emissive: 0x3da9fc, emissiveIntensity: 0.8 }),
      );
      gate.position.set(s.x, this.height(s.x, s.z) + 3.2, s.z);
      gate.rotation.y = s.heading;
      this.root.add(gate);
      this.gates.push({ along: (i / count) * this.spline.length, x: s.x, z: s.z });
    }
    const start = this.spline.sample(0);
    const gantry = new THREE.Mesh(
      new THREE.BoxGeometry(this.roadWidth + 2, 0.4, 0.4),
      new THREE.MeshStandardMaterial({ color: 0xff3b4a, emissive: 0xff3b4a, emissiveIntensity: 0.5 }),
    );
    gantry.position.set(start.x, this.height(start.x, start.z) + 5, start.z);
    gantry.rotation.y = start.heading;
    this.root.add(gantry);
  }

  _buildLandmarks() {
    const start = this.spline.sample(0);
    const garage = buildBuilding(10, 6, 8, 0x243044, 0x3da9fc);
    garage.position.set(start.x + 18, this.height(start.x + 18, start.z + 10), start.z + 10);
    this.root.add(garage);
  }

  _buildWater() {
    const sun = this.lighting.sun.position.clone();
    this.water = buildFlowWater(this.scene, this.city, sun);
  }

  _buildChunk(ix, iz, size) {
    const group = new THREE.Group();
    const segs = this.preset.segs;
    const geo = new THREE.PlaneGeometry(size, size, segs, segs);
    geo.rotateX(-Math.PI / 2);
    const pos = geo.attributes.position;
    const ox = ix * size + size / 2;
    const oz = iz * size + size / 2;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i) + ox;
      const z = pos.getZ(i) + oz;
      pos.setY(i, this.height(x, z));
    }
    geo.computeVertexNormals();
    const ground = new THREE.Mesh(
      geo,
      new THREE.MeshStandardMaterial({ color: 0xffffff, map: this.groundMaps.color, roughness: 1 }),
    );
    ground.position.set(ox, 0, oz);
    ground.receiveShadow = true;
    group.add(ground);

    const rng = mulberry32(hashString(`${this.city.id}:${ix}:${iz}`));
    const theme = this.city.theme;
    const count = theme === "industrial" || theme === "coastal_metro" ? 7 : 5;
    for (let i = 0; i < count; i++) {
      const x = ox + (rng() - 0.5) * size * 0.9;
      const z = oz + (rng() - 0.5) * size * 0.9;
      const road = this.spline.closest(x, z);
      if (road.distance < this.roadWidth * 0.9 + 6) continue;
      if (theme === "coastal_metro" || theme === "industrial") {
        const h = theme === "coastal_metro" ? 12 + rng() * 38 : 6 + rng() * 10;
        const b = buildBuilding(6 + rng() * 8, h, 6 + rng() * 8, theme === "industrial" ? 0x4a433c : 0x2b3b55, 0x88c0ff);
        b.position.x = x;
        b.position.z = z;
        b.position.y = this.height(x, z) + h / 2;
        group.add(b);
      } else {
        const kind = theme === "desert" ? "cactus" : theme === "alpine" || theme === "countryside" ? "pine" : "oak";
        const tree = kind === "cactus" ? buildCactus() : buildFractalTree(kind, rng);
        tree.position.set(x, this.height(x, z), z);
        group.add(tree);
        if (rng() > 0.55) {
          const rock = buildRock(0.6 + rng() * 0.8);
          rock.position.set(x + 2.5, this.height(x + 2.5, z + 1.5), z + 1.5);
          group.add(rock);
        }
      }
    }
    this.root.add(group);
    return group;
  }
}

export function gridPose(spline, index, total) {
  const row = Math.floor(index / 2);
  const side = index % 2 === 0 ? -1 : 1;
  const along = spline.length - 10 - row * 9;
  const s = spline.sample(along);
  const nx = -s.tz;
  const nz = s.tx;
  return {
    x: s.x + nx * side * 2.4,
    y: s.y + 0.5,
    z: s.z + nz * side * 2.4,
    yaw: s.heading,
  };
}
