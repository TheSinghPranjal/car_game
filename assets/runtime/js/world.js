import * as THREE from "three";
import { heightAt, mulberry32, hashString, Spline } from "./math.js";
import { buildBuilding, buildCarMesh } from "./meshes.js";
import { TIME_PRESETS } from "./render/lighting.js";
import { StreetLighting } from "./render/lighting.js";
import { buildCactus, buildFractalTree, buildPalm, buildRock } from "./render/foliage.js";
import { makeAsphaltMaps, makeGroundMaps, makeSidewalkMaps } from "./render/textures.js";
import { buildFlowWater, updateWater } from "./render/water.js";
import { districtColor, layoutFor, lotsInChunk, onCityStreet, secondarySegments } from "./city_layout.js";
import {
  buildBarrierRun,
  buildBench,
  buildBollard,
  buildCheckpointGate,
  buildDumpster,
  buildHydrant,
  buildParkedCar,
  buildPlanter,
  buildRoadSign,
  buildStartGantry,
} from "./render/props.js";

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
    this.sidewalkMap = makeSidewalkMaps();
    this.groundMaps = makeGroundMaps(city.ground);
    this._buildSky();
    this._buildRoad();
    this._buildCityStreets();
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
    if (onCityStreet(this.city, x, z)) return this.city.defaultSurface || "asphalt";
    if (this.city.id === "frost_peak" && Math.hypot(x, z) < 55) return "ice";
    if (this.city.id === "green_hills" && Math.hypot(x + 20, z - 10) < 42) return "wet";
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
    this.lighting.follow(x, z, dt);
    updateWater(this.water, dt);
  }

  _roadMaterial(surface) {
    const color = surface === "ice" ? 0xd5e7f4 : surface === "sand" ? 0xb08958 : 0xffffff;
    return new THREE.MeshStandardMaterial({
      color,
      map: surface === "ice" || surface === "sand" ? null : this.asphalt.color,
      displacementMap: this.asphalt.displacement,
      displacementScale: 0.04,
      roughness: 0.82,
      metalness: 0.04,
      envMapIntensity: 0.28,
      side: THREE.DoubleSide,
    });
  }

  _ribbon(points, half, yLift, material) {
    const positions = [];
    const indices = [];
    for (let i = 0; i < points.length; i++) {
      const p = points[i];
      const nx = -p.tz;
      const nz = p.tx;
      const y = this.height(p.x, p.z) + yLift;
      positions.push(p.x + nx * half, y, p.z + nz * half);
      positions.push(p.x - nx * half, y, p.z - nz * half);
      if (i < points.length - 1) {
        const a = i * 2;
        indices.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
    geo.setIndex(indices);
    geo.computeVertexNormals();
    const mesh = new THREE.Mesh(geo, material);
    mesh.receiveShadow = true;
    mesh.renderOrder = 1;
    return mesh;
  }

  _sampleSpline(spline, step = 4) {
    const pts = [];
    const samples = Math.max(40, Math.floor(spline.length / step));
    for (let i = 0; i <= samples; i++) {
      pts.push(spline.sample((i / samples) * spline.length));
    }
    return pts;
  }

  _buildRoad() {
    const pts = this._sampleSpline(this.spline, 4);
    const half = this.roadWidth / 2;
    const sidewalk = new THREE.MeshStandardMaterial({ color: 0xffffff, map: this.sidewalkMap, roughness: 0.92, envMapIntensity: 0.18 });
    this.root.add(this._ribbon(pts, half + 2.3, 0.16, sidewalk));
    this.root.add(this._ribbon(pts, half, 0.22, this._roadMaterial(this.track.surface)));
    this._buildCurbs(pts, half);
    this._buildCrosswalk(this.spline.sample(0), half);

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

    this._buildBarriers(pts, half);
    this._buildRoadSigns(pts, half);
    this._buildStreetLife(pts, half);
    this._buildStartFrontage(pts, half);
  }

  _buildStartFrontage(pts, half) {
    const urban = ["coastal_metro", "old_quarter", "industrial", "port", "crown", "palm"].includes(this.city.theme);
    if (!urban || pts.length < 12) return;
    const paints = ["#d9dee7", "#c44536", "#1f6b4a", "#3d7ea6"];
    const cats = ["starter", "sport", "super"];
    for (let n = 0; n < 4; n++) {
      const p = pts[Math.min(pts.length - 2, 6 + n * 5)];
      const nx = -p.tz;
      const nz = p.tx;
      const side = n % 2 === 0 ? 1 : -1;
      const x = p.x + nx * side * (half + 3.6);
      const z = p.z + nz * side * (half + 3.6);
      const car = buildCarMesh(
        { id: `front_${n}`, category: cats[n % cats.length], paints: [paints[n]] },
        { paint: paints[n] },
      );
      if (car.userData.flame) car.userData.flame.visible = false;
      car.position.set(x, this.height(x, z), z);
      car.rotation.y = p.heading + (side > 0 ? 0 : Math.PI);
      this.root.add(car);
    }
    if (this.city.theme === "palm") {
      for (let i = 4; i < Math.min(pts.length, 40); i += 6) {
        const p = pts[i];
        const nx = -p.tz;
        const nz = p.tx;
        for (const side of [-1, 1]) {
          const x = p.x + nx * side * (half + 4.4);
          const z = p.z + nz * side * (half + 4.4);
          const palm = buildPalm();
          palm.position.set(x, this.height(x, z), z);
          this.root.add(palm);
        }
      }
    }
  }

  _buildCurbs(pts, half) {
    const curbMat = new THREE.MeshStandardMaterial({ color: 0xc5c1b8, roughness: 0.78 });
    for (let i = 0; i < pts.length; i += 2) {
      const p = pts[i];
      const nx = -p.tz;
      const nz = p.tx;
      for (const side of [-1, 1]) {
        const curb = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.16, 3.6), curbMat);
        curb.position.set(p.x + nx * side * (half + 0.18), this.height(p.x, p.z) + 0.24, p.z + nz * side * (half + 0.18));
        curb.rotation.y = p.heading;
        curb.castShadow = true;
        curb.receiveShadow = true;
        this.root.add(curb);
      }
    }
  }

  _buildCrosswalk(sample, half) {
    const mat = new THREE.MeshBasicMaterial({ color: 0xf4f1e8 });
    const nx = -sample.tz;
    const nz = sample.tx;
    for (let i = -4; i <= 4; i++) {
      const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.03, 2.4), mat);
      stripe.position.set(
        sample.x + nx * i * 0.7,
        this.height(sample.x, sample.z) + 0.27,
        sample.z + nz * i * 0.7,
      );
      stripe.rotation.y = sample.heading;
      this.root.add(stripe);
    }
  }

  _buildStreetLife(pts, half) {
    const urban = ["coastal_metro", "old_quarter", "industrial", "port", "crown", "palm"].includes(this.city.theme);
    if (!urban) return;
    const options = { time: TIME_PRESETS[this.timeOfDay] || TIME_PRESETS.day };
    const paints = ["#d9dee7", "#2b3340", "#c44536", "#3d7ea6", "#e8e2d4", "#1f6b4a"];
    const cats = ["starter", "sport", "sport", "super", "drift"];
    for (let i = 8; i < pts.length - 8; i += 10) {
      const p = pts[i];
      const nx = -p.tz;
      const nz = p.tx;
      const side = i % 22 < 11 ? 1 : -1;
      const x = p.x + nx * side * (half + 3.4);
      const z = p.z + nz * side * (half + 3.4);
      if (this.spline.closest(x, z).distance < half + 2.2) continue;
      const y = this.height(x, z);
      const roll = this.rand();
      if (roll < 0.42) {
        const paint = paints[i % paints.length];
        const car = buildCarMesh(
          { id: `parked_${i}`, category: cats[i % cats.length], paints: [paint] },
          { paint },
        );
        if (car.userData.flame) car.userData.flame.visible = false;
        car.position.set(x, y, z);
        car.rotation.y = p.heading + (side > 0 ? 0 : Math.PI);
        this.root.add(car);
      } else if (roll < 0.58) {
        const hydrant = buildHydrant(options);
        hydrant.position.set(x, y, z);
        this.root.add(hydrant);
      } else if (roll < 0.74) {
        const planter = buildPlanter(options);
        planter.position.set(x, y, z);
        planter.rotation.y = p.heading;
        this.root.add(planter);
      } else if (roll < 0.88) {
        const bench = buildBench(options);
        bench.position.set(x, y, z);
        bench.rotation.y = p.heading + Math.PI / 2;
        this.root.add(bench);
      } else {
        const dumpster = buildDumpster(options);
        dumpster.position.set(x, y, z);
        dumpster.rotation.y = p.heading;
        this.root.add(dumpster);
      }
    }
  }

  _buildBarriers(pts, half) {
    const options = { time: TIME_PRESETS[this.timeOfDay] || TIME_PRESETS.day };
    for (const side of [-1, 1]) {
      const run = [];
      for (let i = 0; i < pts.length; i += 2) {
        const p = pts[i];
        const nx = -p.tz;
        const nz = p.tx;
        const x = p.x + nx * side * (half + 1.55);
        const z = p.z + nz * side * (half + 1.55);
        run.push({ x, y: this.height(x, z), z });
      }
      if (run.length >= 2) this.root.add(buildBarrierRun(run, this.city.theme, options));
    }
  }

  _buildRoadSigns(pts, half) {
    const options = { time: TIME_PRESETS[this.timeOfDay] || TIME_PRESETS.day };
    for (let i = 6; i < pts.length - 6; i += 14) {
      const prev = pts[i - 4];
      const next = pts[i + 4];
      const turn = Math.abs(Math.atan2(next.tx, next.tz) - Math.atan2(prev.tx, prev.tz));
      const p = pts[i];
      const nx = -p.tz;
      const nz = p.tx;
      const side = 1;
      const x = p.x + nx * side * (half + 2.5);
      const z = p.z + nz * side * (half + 2.5);
      if (turn > 0.35) {
        const sign = buildRoadSign("bend", options);
        sign.position.set(x, this.height(x, z), z);
        sign.rotation.y = p.heading;
        this.root.add(sign);
      } else if (i % 28 === 0) {
        const bollard = buildBollard(options);
        bollard.position.set(x, this.height(x, z), z);
        this.root.add(bollard);
      }
    }
  }

  _buildCityStreets() {
    const layout = layoutFor(this.city);
    const segs = secondarySegments(this.city);
    if (!segs.length) return;
    const mat = this._roadMaterial(this.city.defaultSurface);
    const walk = new THREE.MeshStandardMaterial({ color: 0xffffff, map: this.sidewalkMap, roughness: 0.92, envMapIntensity: 0.18 });
    for (const seg of segs) {
      const dx = seg.bx - seg.ax;
      const dz = seg.bz - seg.az;
      const len = Math.hypot(dx, dz) || 1;
      const tx = dx / len;
      const tz = dz / len;
      const samples = Math.max(8, Math.floor(len / 8));
      const runs = [];
      let run = [];
      for (let i = 0; i <= samples; i++) {
        const t = i / samples;
        const x = seg.ax + dx * t;
        const z = seg.az + dz * t;
        const road = this.spline.closest(x, z);
        if (road.distance < this.roadWidth * 0.7) {
          if (run.length >= 2) runs.push(run);
          run = [];
          continue;
        }
        run.push({ x, z, tx, tz, heading: Math.atan2(tx, tz) });
      }
      if (run.length >= 2) runs.push(run);
      for (const pts of runs) {
        this.root.add(this._ribbon(pts, seg.width * 0.5 + layout.sidewalk, 0.14, walk));
        this.root.add(this._ribbon(pts, seg.width * 0.5, 0.2, mat));
      }
    }
  }

  _buildGates() {
    const count = this.track.spline.closed ? 8 : 5;
    const options = { time: TIME_PRESETS[this.timeOfDay] || TIME_PRESETS.day };
    for (let i = 0; i < count; i++) {
      const s = this.spline.sample((i / count) * this.spline.length);
      const gate = buildCheckpointGate(this.roadWidth, options);
      gate.position.set(s.x, this.height(s.x, s.z), s.z);
      gate.rotation.y = s.heading;
      this.root.add(gate);
      this.gates.push({ along: (i / count) * this.spline.length, x: s.x, z: s.z });
    }
    const start = this.spline.sample(0);
    const gantry = buildStartGantry(this.roadWidth, options);
    gantry.position.set(start.x, this.height(start.x, start.z), start.z);
    gantry.rotation.y = start.heading;
    this.root.add(gantry);
  }

  _place(mesh, x, z, yOff = 0) {
    mesh.position.x = x;
    mesh.position.z = z;
    mesh.position.y = this.height(x, z) + yOff;
    this.root.add(mesh);
    return mesh;
  }

  _buildLandmarks() {
    const start = this.spline.sample(0);
    const garage = buildBuilding(10, 6, 8, 0x243044, 0x3da9fc, {
      theme: this.city.theme,
      kind: "garage",
      time: TIME_PRESETS[this.timeOfDay] || TIME_PRESETS.day,
      rng: this.rand,
    });
    this._place(garage, start.x + 18, start.z + 10, 0);

    if (this.city.id === "neon_bay" || this.city.id === "midnight_port") {
      const craneMat = new THREE.MeshStandardMaterial({ color: 0xc45a28, metalness: 0.35, roughness: 0.5 });
      for (const [x, z] of [
        [-150, -168],
        [-70, -168],
        [40, -172],
        [130, -166],
      ]) {
        const mast = new THREE.Mesh(new THREE.BoxGeometry(1.2, 22, 1.2), craneMat);
        mast.position.set(x, this.height(x, z) + 11, z);
        const arm = new THREE.Mesh(new THREE.BoxGeometry(18, 0.7, 0.7), craneMat);
        arm.position.set(x + 7, this.height(x, z) + 21, z);
        this.root.add(mast, arm);
      }
    }

    if (this.city.theme === "industrial" || this.city.theme === "port") {
      const boxMat = [
        new THREE.MeshStandardMaterial({ color: 0x8a3b2a, roughness: 0.7 }),
        new THREE.MeshStandardMaterial({ color: 0x2f5f86, roughness: 0.7 }),
        new THREE.MeshStandardMaterial({ color: 0x3f6b3a, roughness: 0.7 }),
      ];
      for (let i = 0; i < 10; i++) {
        const x = -90 + (i % 5) * 8;
        const z = 118 + Math.floor(i / 5) * 6;
        if (this.spline.closest(x, z).distance < this.roadWidth) continue;
        const box = new THREE.Mesh(new THREE.BoxGeometry(6.2, 2.6, 2.5), boxMat[i % 3]);
        box.position.set(x, this.height(x, z) + 1.3, z);
        box.castShadow = true;
        this.root.add(box);
      }
    }

    if (this.city.id === "old_quarter") {
      const tower = buildBuilding(7, 22, 7, 0x5a4638, 0xffd7a0, {
        theme: this.city.theme,
        time: TIME_PRESETS[this.timeOfDay] || TIME_PRESETS.day,
        rng: this.rand,
      });
      this._place(tower, 0, 0, 0);
    }
  }

  _buildWater() {
    const sun = this.lighting.sun.position.clone();
    this.water = buildFlowWater(this.scene, this.city, sun);
  }

  _nearRoad(x, z, pad = 8) {
    if (this.spline.closest(x, z).distance < this.roadWidth * 0.9 + pad) return true;
    return onCityStreet(this.city, x, z);
  }

  _lotBlocked(lot) {
    const radius = Math.hypot(lot.w, lot.d) * 0.55 + 3.5;
    if (this.spline.closest(lot.x, lot.z).distance < this.roadWidth * 0.5 + radius) return true;
    const layoutStreet = onCityStreet(this.city, lot.x, lot.z);
    if (layoutStreet) return true;
    const corners = [
      [lot.w * 0.5, lot.d * 0.5],
      [lot.w * 0.5, -lot.d * 0.5],
      [-lot.w * 0.5, lot.d * 0.5],
      [-lot.w * 0.5, -lot.d * 0.5],
    ];
    for (const [dx, dz] of corners) {
      if (this.spline.closest(lot.x + dx, lot.z + dz).distance < this.roadWidth * 0.55 + 2.2) return true;
    }
    return false;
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
      new THREE.MeshStandardMaterial({ color: 0xffffff, map: this.groundMaps.color, roughness: 1, envMapIntensity: 0.08 }),
    );
    ground.position.set(ox, 0, oz);
    ground.receiveShadow = true;
    group.add(ground);

    const rng = mulberry32(hashString(`${this.city.id}:${ix}:${iz}`));
    const theme = this.city.theme;
    const urban = theme === "coastal_metro" || theme === "industrial" || theme === "old_quarter" || theme === "port" || theme === "crown" || theme === "palm";
    const lots = lotsInChunk(this.city, ox, oz, size, rng);
    for (const lot of lots) {
      if (this._lotBlocked(lot)) continue;
      const color = districtColor(this.city, lot);
      const emissive = urban ? 0x88c0ff : 0x000000;
      const b = buildBuilding(lot.w, lot.h, lot.d, color, emissive, {
        theme: this.city.theme,
        rng,
        time: TIME_PRESETS[this.timeOfDay] || TIME_PRESETS.day,
        nightWindows: this.timeOfDay === "night" || this.timeOfDay === "evening",
      });
      b.position.x = lot.x;
      b.position.z = lot.z;
      b.position.y = this.height(lot.x, lot.z);
      b.rotation.y = lot.yaw || 0;
      group.add(b);
    }

    if (!urban) {
      const count = theme === "canyon" ? 6 : 5;
      for (let i = 0; i < count; i++) {
        const x = ox + (rng() - 0.5) * size * 0.9;
        const z = oz + (rng() - 0.5) * size * 0.9;
        if (this._nearRoad(x, z, 6)) continue;
        const kind = theme === "desert" || theme === "canyon" ? "cactus" : theme === "alpine" || theme === "countryside" ? "pine" : "oak";
        if (theme !== "canyon" || rng() > 0.45) {
          const tree = kind === "cactus" ? buildCactus() : buildFractalTree(kind, rng);
          tree.position.set(x, this.height(x, z), z);
          group.add(tree);
        }
        if (rng() > 0.5) {
          const rock = buildRock(0.6 + rng() * 0.8);
          rock.position.set(x + 2.5, this.height(x + 2.5, z + 1.5), z + 1.5);
          group.add(rock);
        }
      }
    } else {
      for (let i = 0; i < 3; i++) {
        const x = ox + (rng() - 0.5) * size * 0.8;
        const z = oz + (rng() - 0.5) * size * 0.8;
        if (this._nearRoad(x, z, 5)) continue;
        if (rng() > 0.55) {
          const tree = buildFractalTree("oak", rng);
          tree.position.set(x, this.height(x, z), z);
          group.add(tree);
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
