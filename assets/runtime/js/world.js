import * as THREE from "three";
import { heightAt, mulberry32, hashString, lerp, smoothstep, LAKES, Spline } from "./math.js";
import { roadProfile } from "./road_profile.js";
import { gateDistance, makeCourse } from "./race.js";
import { LAND, StreetLighting } from "./render/lighting.js";
import { buildFlowWater, updateWater } from "./render/water.js";
import { layoutFor, lotsInChunk, onCityStreet, secondarySegments } from "./city_layout.js";
import { buildBarrierRun, buildBollard, buildCheckpointGate, buildRoadSign, buildStartGantry } from "./render/props.js";
import { disposeInstanced, mergeStatic, partsOf } from "./render/geo.js";
import { installShadowCasters, StaticBatch } from "./render/static_batch.js";
import { TreeField } from "./render/trees.js";
import { Visibility } from "./render/visibility.js";
import { lampTexture } from "./render/lamplight.js";
import { getMaterial, updateSurfaces } from "./render/surfaces.js";
import { ModularDistrict } from "./render/modular.js";
import { Scenery, sceneryTrees } from "./render/scenery.js";
import { buildGarage } from "./render/architecture.js";
import { IrradianceVolume, installSurfaceShading, setLampMap } from "./render/gi.js";
import { setRoadWetness } from "./render/reflection.js";
import { laneLoop, trackLanes } from "./traffic.js";

const PRESET = {
  low: { chunk: 2, segs: 12, shadows: false, traffic: 4, crowd: 24, particles: 40, detail: false, cover: 0 },
  medium: { chunk: 3, segs: 16, shadows: true, traffic: 8, crowd: 60, particles: 80, detail: false, cover: 2 },
  high: { chunk: 4, segs: 20, shadows: true, traffic: 12, crowd: 140, particles: 140, detail: true, cover: 5 },
  ultra: { chunk: 5, segs: 24, shadows: true, traffic: 18, crowd: 220, particles: 200, detail: true, cover: 8 },
};

const CHUNK = 128;
const ROAD_LIFT = 0.22;
const WALK_LIFT = 0.16;
const STREET_LIFT = 0.2;
/** Barrier face, measured from the edge of the carriageway. */
const BARRIER = 1.55;

export function presetConfig(name) {
  return PRESET[name] || PRESET.high;
}

/** Baked ground for each kind of place. */
const GROUND = {
  coastal_metro: "concrete", port: "concrete", industrial: "gravel", desert: "sand",
  countryside: "grass", old_quarter: "cobble", canyon: "redrock", alpine: "snow",
};
const HORIZON = { desert: "mesa", canyon: "mesa", countryside: "hills", alpine: "peaks" };
/** Bare concrete is far brighter than the land around it, so it is laid darker. */
const LAND_SHADE = { concrete: 0.72 };
const GROUND_TILE = 12.8;
const ROAD_TILE = 18;
const PAVING_TILE = 4;

/** Trees and rocks scattered over open land. Repeats make a kind more common. */
const WILD = {
  desert: ["cactus", "rock"], canyon: ["cactus", "rock", "rock"], alpine: ["pine", "pine", "rock"], countryside: ["oak", "oak", "pine"],
};

/** Slow drift in brightness across the land, so the ground tile never reads as a pattern. */
const landTone = (x, z) => 0.95 + 0.07 * Math.sin(x * 0.031 + Math.sin(z * 0.017) * 2.1) + 0.06 * Math.sin(z * 0.043 + Math.sin(x * 0.023) * 1.7);

const partsFromGroup = (group) => group.children.map((m) => ({ geometry: m.geometry, material: m.material, castShadow: m.castShadow }));

export class World {
  constructor(scene, { city, track, graphics = "high", renderer, timeOfDay = "day", cycle = true, laps = 1, carCount = 1, open = false }) {
    installSurfaceShading();
    this.scene = scene;
    this.city = city;
    this.track = track;
    this.graphics = graphics in PRESET ? graphics : "high";
    this.preset = presetConfig(graphics);
    this.open = open;
    this.spline = new Spline(track.spline.points, track.spline.closed);
    this.course = makeCourse(this.spline, laps, carCount);
    this.chunks = new Map();
    this.root = new THREE.Group();
    scene.add(this.root);
    this.roadWidth = city.roadWidth || 12;
    this.half = this.roadWidth / 2;
    this.roadLift = ROAD_LIFT;
    /** Furthest a car's centre may sit from the centreline before its flank meets the barrier. */
    this.trackLimit = this.half + BARRIER - 0.3 - 0.95;
    this.surface = track.surface || city.defaultSurface || "asphalt";
    this.rand = mulberry32(hashString(city.id + track.id));
    this.boxes = [];
    this.lanes = [];
    this.tokens = [];
    this.lighting = new StreetLighting(scene, renderer, this.preset, this.graphics, timeOfDay, cycle);
    this.lighting.dome.material.uniforms.land.value = LAND[HORIZON[city.theme] || "city"];
    this.groundMat = getMaterial(`ground:${GROUND[city.theme] || "concrete"}`);

    /** Everything that never moves: buildings, lamp posts, street furniture. */
    this.batch = new StaticBatch({ shadows: this.preset.shadows });
    this.trees = new TreeField([...(WILD[city.theme] || ["oak"]), ...sceneryTrees(city.theme)]);
    installShadowCasters(renderer);

    this._buildProfile();
    this._buildRoad();
    this._buildCityStreets();
    this._buildGates();
    this._buildLandmarks();
    this._buildDistrict();
    this._buildScenery();
    if (city.water) this._buildWater();
    this.root.add(this.batch.build(), this.trees.group);
    this.visibility = new Visibility(this.batch.occluders);
    this.moduleCount = this.batch.count;
    const lampReach = this.lighting.lamps.reduce((far, l) => Math.max(far, Math.abs(l.x), Math.abs(l.z)), 100) + 26;
    this.lampMap = lampTexture(this.lighting.lamps, lampReach, (x, z) => this.height(x, z));
    setLampMap(this.lampMap, lampReach);
    if (open) this.lanes = trackLanes(this.spline, this.roadWidth);

    this.gi = new IrradianceVolume({
      quality: this.graphics,
      extent: 300,
      heightAt: (x, z) => this.height(x, z),
      boxes: this.boxes,
      lamps: this.lighting.lamps,
      groundColor: city.ground,
      roadAt: (x, z) => this.spline.closest(x, z).distance < this.half || onCityStreet(city, x, z),
    });
    /** How far the road gets wet after dark: soaked where it rains, damp in fog, never in the desert. */
    this.damp = city.weather?.includes("rain") ? 0.9 : city.weather?.includes("fog") ? 0.6 : 0;
    this.gi.bake(this.lighting.state);
    this.syncSurfaces();
  }

  /* ------------------------------------------------------------ ground */

  _buildProfile() {
    const { profile, step } = roadProfile(this.spline, this.city.height);
    this.profile = profile;
    this.profileStep = step;
  }

  roadHeight(along) {
    const t = along / this.profileStep;
    const i = Math.max(0, Math.min(this.profile.length - 2, Math.floor(t)));
    return lerp(this.profile[i], this.profile[i + 1], Math.max(0, Math.min(1, t - i)));
  }

  /** Terrain surface: cut or filled to meet the road, then easing back to the natural land. */
  height(x, z, hint = null) {
    const c = this.spline.closest(x, z, hint);
    return this._terrain(x, z, c);
  }

  _terrain(x, z, c) {
    const flat = this.half + 9;
    const land = heightAt(this.city.height, x, z);
    if (c.distance > flat + 18) return land;
    return lerp(this.roadHeight(c.along), land, smoothstep(flat, flat + 18, c.distance));
  }

  /** What a tyre or a shoe actually stands on. */
  groundAt(x, z, hint = null) {
    const c = this.spline.closest(x, z, hint);
    if (c.distance <= this.half) return this.roadHeight(c.along) + ROAD_LIFT;
    if (c.distance <= this.half + 2.3) return this.roadHeight(c.along) + WALK_LIFT;
    const land = this._terrain(x, z, c);
    const lake = LAKES[this.city.height];
    if (lake && this.city.id === "frost_peak" && Math.hypot(x - lake.x, z - lake.z) < lake.radius) return Math.max(land, lake.level);
    return onCityStreet(this.city, x, z) ? land + STREET_LIFT : land;
  }

  surfaceAt(x, z, hint = null) {
    const c = this.spline.closest(x, z, hint);
    if (c.distance <= this.roadWidth * 0.55) return this.surface;
    if (onCityStreet(this.city, x, z)) return this.city.defaultSurface || "asphalt";
    const lake = LAKES[this.city.height];
    if (lake && Math.hypot(x - lake.x, z - lake.z) < lake.radius - 4) return this.city.id === "frost_peak" ? "ice" : "wet";
    return this.city.offroadSurface || "dirt";
  }

  /* ------------------------------------------------------------ per frame */

  /** Finishes what needs loaded textures and the GPU. */
  prepare(renderer) {
    this.trees.prepare(renderer);
  }

  /** Works out what the camera can see, and hands the GPU only that. all: everything, to warm up. */
  cull(camera, all = false) {
    const e = camera.matrixWorld.elements;
    this.visibility.look(e[12], e[13], e[14], -e[8], -e[9], -e[10], Math.tan((camera.fov * Math.PI) / 360), camera.aspect);
    this.batch.update(this.visibility, this.preset.shadows ? this.lighting.cover : null, all);
    this.trees.update(this.visibility, all);
  }

  update(dt, focus, camera, all = false) {
    this.lighting.update(dt, focus, camera);
    this.cull(camera, all);
    updateWater(this.water, dt, this.lighting.state);
    this.scenery.update(focus.x, focus.z);
    if (this.lighting.cycle) {
      this.syncSurfaces();
      this.gi.update(this.lighting.state);
    }
    for (const t of this.tokens) if (t.mesh.visible) t.mesh.rotation.y += dt * 2.4;
  }

  syncSurfaces() {
    const s = this.lighting.state;
    const lum = 0.2126 * s.skyBottom.r + 0.7152 * s.skyBottom.g + 0.0722 * s.skyBottom.b;
    updateSurfaces(s.glow, Math.min(1, 0.1 + lum * 1.1));
    setRoadWetness(this.surface === "wet" ? 1 : this.surface === "ice" ? 0.75 : this.damp * smoothstep(0.15, 0.7, s.glow), 1 - s.glow);
  }

  /** Builds nearby terrain, at most `limit` tiles per call so driving never hitches. */
  updateStreaming(x, z, limit = 1) {
    const cx = Math.floor(x / CHUNK);
    const cz = Math.floor(z / CHUNK);
    const r = this.preset.chunk;
    const missing = [];
    for (let ix = cx - r; ix <= cx + r; ix++) {
      for (let iz = cz - r; iz <= cz + r; iz++) {
        if (!this.chunks.has(`${ix}:${iz}`)) missing.push([ix, iz, Math.max(Math.abs(ix - cx), Math.abs(iz - cz))]);
      }
    }
    missing.sort((a, b) => a[2] - b[2]);
    for (const [ix, iz] of missing.slice(0, limit)) this.chunks.set(`${ix}:${iz}`, this._buildChunk(ix, iz));
    for (const [key, group] of this.chunks) {
      const [ix, iz] = key.split(":").map(Number);
      if (Math.max(Math.abs(ix - cx), Math.abs(iz - cz)) <= r + 1) continue;
      this.root.remove(group);
      group.traverse((o) => {
        if (o.isInstancedMesh) disposeInstanced(o);
        else if (o.geometry) o.geometry.dispose();
      });
      this.trees.remove(key);
      this.chunks.delete(key);
    }
  }

  dispose() {
    setLampMap(null, 1);
    this.lampMap.dispose();
    this.batch.dispose();
    this.trees.dispose();
    this.gi.dispose();
    this.lighting.dispose();
    this.scene.remove(this.root);
    this.root.traverse((o) => {
      if (o.isInstancedMesh) disposeInstanced(o);
      else if (o.geometry && !o.userData.sharedGeometry) o.geometry.dispose();
    });
  }

  /* ------------------------------------------------------------ road */

  /** points: [{x, z, tx, tz, y, d}] where y is the finished surface height and d the distance run. A road spans its tile's width; paving keeps its slabs true to size. */
  _ribbon(points, half, material, paved = false) {
    const across = paved ? (half * 2) / PAVING_TILE : 1;
    const along = paved ? PAVING_TILE : ROAD_TILE;
    const positions = [];
    const uvs = [];
    const colors = [];
    const indices = [];
    points.forEach((p, i) => {
      for (const s of [1, -1]) {
        positions.push(p.x - p.tz * half * s, p.y, p.z + p.tx * half * s);
        uvs.push(s > 0 ? across : 0, p.d / along);
        colors.push(1, 1, 1);
      }
      if (i < points.length - 1) {
        const a = i * 2;
        indices.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
      }
    });
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
    geo.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
    geo.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
    geo.setIndex(indices);
    geo.computeVertexNormals();
    if (geo.attributes.normal.getY(0) < 0) {
      for (let i = 0; i < indices.length; i += 3) [indices[i + 1], indices[i + 2]] = [indices[i + 2], indices[i + 1]];
      geo.setIndex(indices);
      geo.computeVertexNormals();
    }
    const mesh = new THREE.Mesh(geo, material);
    mesh.receiveShadow = true;
    mesh.userData.noMirror = true;
    return mesh;
  }

  _roadPoints(step = 4) {
    const n = Math.max(40, Math.floor(this.spline.length / step));
    return Array.from({ length: n + 1 }, (_, i) => {
      const d = (i / n) * this.spline.length;
      const p = this.spline.sample(d);
      if (this.spline.closed && i === n) Object.assign(p, this.spline.sample(0));
      // Mitre: average the directions either side so bends have no gaps or folds.
      const a = this.spline.sample(d - 2);
      const b = this.spline.sample(d + 2);
      const len = Math.hypot(b.x - a.x, b.z - a.z) || 1;
      return { ...p, tx: (b.x - a.x) / len, tz: (b.z - a.z) / len, d, h: this.roadHeight(d) };
    });
  }

  _buildRoad() {
    const pts = this._roadPoints();
    this.roadPoints = pts;
    const half = this.half;
    this.root.add(this._ribbon(pts.map((p) => ({ ...p, y: p.h + WALK_LIFT })), half + 2.3, getMaterial("paving"), true));
    this.root.add(this._ribbon(pts.map((p) => ({ ...p, y: p.h + ROAD_LIFT })), half, getMaterial(`road:${this.surface}`)));

    const lamp = partsOf((b) => {
      b.cylinder(getMaterial("trim"), 0, 0, 0, 0.11, 0.07, 5.4, 8, 0x2a2e33);
      b.box(getMaterial("trim"), 0.7, 5.32, 0, 1.6, 0.08, 0.1, 0x2a2e33);
      b.box(getMaterial("trim"), 1.35, 5.2, 0, 0.7, 0.12, 0.28, 0x2a2e33);
      b.box(getMaterial("glow"), 1.35, 5.14, 0, 0.6, 0.06, 0.22, 0xffd19a, { bottom: true });
    });
    const o = half + 1.95;
    for (let i = 0; i < pts.length - 1; i += 7) {
      const p = pts[i];
      const side = (i / 7) % 2 ? 1 : -1;
      const x = p.x - p.tz * side * o;
      const z = p.z + p.tx * side * o;
      const yaw = Math.atan2(p.tx, p.tz) + (side < 0 ? Math.PI : 0);
      this.batch.prop(lamp, x, p.h, z, yaw);
      this.lighting.addLamp(x + p.tz * side * 1.35, p.h + 4.8, z - p.tx * side * 1.35);
    }

    if (!this.open) {
      for (const side of [-1, 1]) {
        const run = pts.filter((_, i) => i % 2 === 0 || i === pts.length - 1).map((p) => ({ x: p.x - p.tz * side * (half + BARRIER), y: p.h, z: p.z + p.tx * side * (half + BARRIER) }));
        this.root.add(buildBarrierRun(run, this.city.theme));
      }
    }

    const sign = partsFromGroup(buildRoadSign("bend"));
    const bollard = partsFromGroup(buildBollard());
    for (let i = 6; i < pts.length - 6; i += 14) {
      const turn = Math.abs(Math.sin(Math.atan2(pts[i + 4].tx, pts[i + 4].tz) - Math.atan2(pts[i - 4].tx, pts[i - 4].tz)));
      const p = pts[i];
      const x = p.x - p.tz * (half + 2.2);
      const z = p.z + p.tx * (half + 2.2);
      // The sign face looks along its local +z, so turn it back towards oncoming cars.
      if (turn > 0.35) this.batch.prop(sign, x, p.h, z, Math.atan2(p.tx, p.tz) + Math.PI);
      else if (i % 28 === 6) this.batch.prop(bollard, x, p.h, z, 0, 1, { range: 170 });
    }
  }

  _wet(x, z) {
    const lake = LAKES[this.city.height];
    if (lake && Math.hypot(x - lake.x, z - lake.z) < lake.radius + 8) return true;
    return !!this.city.water && !lake && z < -138;
  }

  _buildCityStreets() {
    const layout = layoutFor(this.city);
    const surface = this.city.defaultSurface || "asphalt";
    const road = getMaterial(`road:${surface}`);
    const walk = getMaterial("paving");
    const candidates = [];
    secondarySegments(this.city).forEach((seg, index) => {
      const len = Math.hypot(seg.bx - seg.ax, seg.bz - seg.az) || 1;
      const tx = (seg.bx - seg.ax) / len;
      const tz = (seg.bz - seg.az) / len;
      // Crossing streets sit a hair apart so their surfaces never fight.
      const lift = Math.abs(tx) > 0.5 ? 0.012 : 0;
      const n = Math.max(8, Math.floor(len / 4));
      let run = [];
      const flush = () => {
        if (run.length >= 3) {
          this.root.add(this._ribbon(run.map((p) => ({ ...p, y: p.h + 0.13 + lift })), seg.width * 0.5 + layout.sidewalk, walk, true));
          this.root.add(this._ribbon(run.map((p) => ({ ...p, y: p.h + STREET_LIFT + lift })), seg.width * 0.5, road));
          const clear = run.filter((p) => p.gap > this.half + 9);
          if (clear.length * 4 > 48 && clear.length === run.lastIndexOf(clear[clear.length - 1]) - run.indexOf(clear[0]) + 1) candidates.push({ index, pts: clear, across: Math.abs(tx) > 0.5 });
        }
        run = [];
      };
      for (let i = 0; i <= n; i++) {
        const x = lerp(seg.ax, seg.bx, i / n);
        const z = lerp(seg.az, seg.bz, i / n);
        const c = this.spline.closest(x, z);
        if (c.distance < this.half + 2.2 || this._wet(x, z)) flush();
        else run.push({ x, z, tx, tz, d: (i / n) * len, h: this._terrain(x, z, c), gap: c.distance });
      }
      flush();
    });
    // Traffic uses the longest streets that never cross one another, so nobody meets at a blind junction.
    candidates.sort((a, b) => b.pts.length - a.pts.length);
    const used = [];
    const bounds = (pts) => [Math.min(...pts.map((p) => p.x)) - 6, Math.max(...pts.map((p) => p.x)) + 6, Math.min(...pts.map((p) => p.z)) - 6, Math.max(...pts.map((p) => p.z)) + 6];
    for (const c of candidates) {
      const b = bounds(c.pts);
      if (used.some((u) => b[0] < u[1] && b[1] > u[0] && b[2] < u[3] && b[3] > u[2])) continue;
      used.push(b);
      this.lanes.push(laneLoop(c.pts.slice(1, -1), layout.street * 0.25));
      if (this.lanes.length >= 10) break;
    }
  }

  _buildGates() {
    const { course, spline } = this;
    const groups = [];
    const put = (group, along) => {
      const s = spline.sample(along);
      group.position.set(s.x, this.roadHeight(s.dist), s.z);
      group.rotation.y = s.heading;
      groups.push(group);
    };
    if (!this.open) for (let i = 0; i < course.perLap - 1; i++) put(buildCheckpointGate(this.roadWidth), course.start + gateDistance(course, i));
    if (course.closed) put(buildStartGantry(this.roadWidth), 0);
    else {
      put(buildStartGantry(this.roadWidth, "start", "start"), course.start);
      put(buildStartGantry(this.roadWidth, "finish", "finish"), course.start + course.distance);
    }
    this.root.add(mergeStatic(groups));
  }

  /* ------------------------------------------------------------ city */

  _blocked(x, z, radius) {
    if (this.spline.closest(x, z).distance < this.half + 7 + radius) return true;
    if (this._wet(x, z)) return true;
    return this.boxes.some((b) => Math.hypot(b.x - x, b.z - z) < radius + Math.hypot(b.w, b.d) * 0.5);
  }

  _lotBlocked(lot) {
    const clear = this.half + 8.5;
    for (const [sx, sz] of [[0, 0], [1, 1], [1, -1], [-1, 1], [-1, -1], [1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const x = lot.x + (sx * lot.w) / 2;
      const z = lot.z + (sz * lot.d) / 2;
      if (this.spline.closest(x, z).distance < clear || this._wet(x, z)) return true;
    }
    return this.boxes.some((b) => Math.abs(b.x - lot.x) < (b.w + lot.w) / 2 + 1 && Math.abs(b.z - lot.z) < (b.d + lot.d) / 2 + 1);
  }

  _buildLandmarks() {
    const along = this.course.start + 30;
    const s = this.spline.sample(along);
    for (const side of [1, -1]) {
      const o = this.half + 17;
      const x = s.x - s.tz * side * o;
      const z = s.z + s.tx * side * o;
      if (this.spline.closest(x, z).distance < this.half + 13 || this._wet(x, z)) continue;
      const garage = buildGarage(11, 6, 8, 0x3da9fc, this.rand);
      const yaw = Math.atan2(s.tz * side, -s.tx * side);
      garage.position.set(x, this.height(x, z), z);
      garage.rotation.y = yaw;
      this.root.add(garage);
      this.boxes.push({ x, z, w: 11, d: 8, h: 6, y: garage.position.y, yaw, color: 0x66717c });
      break;
    }

    if (this.city.id === "neon_bay" || this.city.id === "midnight_port") {
      const crane = partsOf((b) => {
        const m = getMaterial("metal");
        for (const x of [-3, 3]) for (const z of [-3, 3]) b.box(m, x, 0, z, 0.7, 18, 0.7, 0xc45a28);
        b.box(m, 0, 18, 0, 7.4, 1, 7.4, 0xc45a28, { bottom: true });
        b.box(m, 0, 19, -6, 1.4, 1.2, 34, 0xc45a28, { bottom: true });
        b.beam(m, [0, 20, 8], [0, 27, 0], 0.4, 0xc45a28);
        b.beam(m, [0, 27, 0], [0, 20, -20], 0.3, 0xc45a28);
        b.box(m, 0, 16.4, 3, 2.2, 1.6, 2.2, 0xe6e2d8, { bottom: true });
        b.box(getMaterial("glow"), 0, 27, 0, 0.35, 0.35, 0.35, 0xff3b30);
      });
      for (const x of [-140, -60, 40, 120]) {
        const z = -176;
        if (this.spline.closest(x, z).distance > this.half + 8) this.batch.prop(crane, x, this.height(x, z), z);
      }
    }

    if (this.city.theme === "industrial" || this.city.theme === "port") {
      const box = partsOf((b) => b.box(getMaterial("corrugated"), 0, 0, 0, 6.2, 2.6, 2.5));
      const colors = [0xb04a36, 0x3f7fb0, 0x4f8a4a, 0xc9922e];
      for (let i = 0; i < 24; i++) {
        const x = -90 + (i % 8) * 8;
        const z = 118 + Math.floor(i / 8) * 5;
        if (this._blocked(x, z, 4) || onCityStreet(this.city, x, z)) continue;
        const y = this.height(x, z);
        const tall = 1 + Math.floor(this.rand() * 3);
        const item = this.batch.item(x, z);
        for (let k = 0; k < tall; k++) this.batch.add(item, box, x, y + k * 2.6, z, 0, 1, 1, 1, colors[Math.floor(this.rand() * 4)]);
        this.boxes.push({ x, z, w: 6.2, d: 2.5, h: tall * 2.6, y, yaw: 0, color: 0x6a5a50 });
      }
    }
  }

  _buildDistrict() {
    const district = new ModularDistrict(this.city.theme, this.preset.detail, this.batch);
    const place = (lot, rng) => {
      if (this._lotBlocked(lot)) return;
      this.boxes.push(district.add(lot, this.height(lot.x, lot.z), rng));
    };
    if (this.city.id === "old_quarter") place({ x: 18, z: 18, w: 10, d: 10, h: 27 }, this.rand);
    for (let ix = -3; ix < 3; ix++) {
      for (let iz = -3; iz < 3; iz++) {
        const rng = mulberry32(hashString(`${this.city.id}:${ix}:${iz}`));
        for (const lot of lotsInChunk(this.city, (ix + 0.5) * CHUNK, (iz + 0.5) * CHUNK, CHUNK, rng)) place(lot, rng);
      }
    }
  }

  _buildScenery() {
    this.scenery = new Scenery({
      theme: this.city.theme,
      points: this.roadPoints,
      half: this.half,
      seed: hashString(`${this.city.id}:${this.track.id}:scenery`),
      density: this.preset.cover,
      batch: this.batch,
      trees: this.trees,
      heightAt: (x, z) => this.height(x, z),
      blocked: (x, z, r) => this.spline.closest(x, z).distance < this.half + 2.6 + r * 1.7 || this._wet(x, z)
        || [[0, 0], [2.6, 0], [-2.6, 0], [0, 2.6], [0, -2.6]].some(([dx, dz]) => onCityStreet(this.city, x + dx, z + dz))
        || this.boxes.some((b) => Math.hypot(b.x - x, b.z - z) < r + Math.hypot(b.w, b.d) * 0.5),
    });
    this.root.add(this.scenery.group);
  }

  _buildWater() {
    const lake = LAKES[this.city.height];
    const reflective = this.graphics === "high" || this.graphics === "ultra";
    const frozen = this.city.id === "frost_peak";
    const pos = this.city.waterPos || [0, -0.35, -200];
    const spot = lake ? { x: lake.x, y: lake.level, z: lake.z, size: lake.size } : { x: pos[0], y: pos[1], z: pos[2], size: this.city.waterSize || 180 };
    this.water = buildFlowWater(this.root, this.city, { ...spot, frozen, reflective });
  }

  /** Free-drive collectibles, spaced along the track. */
  addTokens(ids) {
    const geometry = new THREE.TorusGeometry(0.8, 0.2, 10, 24);
    const material = new THREE.MeshStandardMaterial({ color: 0xffb020, emissive: 0xffa010, emissiveIntensity: 1.6, metalness: 0.6, roughness: 0.3 });
    ids.forEach(({ id, slot }) => {
      const p = this.spline.sample(this.spline.length * (0.2 + slot * 0.27));
      const mesh = new THREE.Mesh(geometry, material);
      mesh.position.set(p.x, this.roadHeight(p.dist) + 1.4, p.z);
      this.root.add(mesh);
      this.tokens.push({ id, x: p.x, z: p.z, mesh });
    });
  }

  /* ------------------------------------------------------------ terrain tiles */

  _buildChunk(ix, iz) {
    const group = new THREE.Group();
    const segs = this.preset.segs;
    const geo = new THREE.PlaneGeometry(CHUNK, CHUNK, segs, segs);
    geo.rotateX(-Math.PI / 2);
    const pos = geo.attributes.position;
    const ox = (ix + 0.5) * CHUNK;
    const oz = (iz + 0.5) * CHUNK;
    const uv = geo.attributes.uv;
    const tones = new Float32Array(pos.count * 3);
    const shade = LAND_SHADE[GROUND[this.city.theme] || "concrete"] || 1;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i) + ox;
      const z = pos.getZ(i) + oz;
      pos.setY(i, this.height(x, z));
      uv.setXY(i, (uv.getX(i) * CHUNK) / GROUND_TILE, (uv.getY(i) * CHUNK) / GROUND_TILE);
      tones.fill(landTone(x, z) * shade, i * 3, i * 3 + 3);
    }
    geo.setAttribute("color", new THREE.BufferAttribute(tones, 3));
    geo.computeVertexNormals();
    const ground = new THREE.Mesh(geo, this.groundMat);
    ground.position.set(ox, 0, oz);
    ground.receiveShadow = true;
    ground.userData.noMirror = true;
    group.add(ground);

    const rng = mulberry32(hashString(`${this.city.id}:green:${ix}:${iz}`));
    const theme = this.city.theme;
    const kinds = WILD[theme] || ["oak"];
    const count = kinds.length > 1 ? (theme === "countryside" || theme === "alpine" ? 14 : 9) : 5;
    // Two shapes per tile read as one grove; the choice differs between tiles.
    const variants = [rng(), rng()];
    for (let i = 0; i < count; i++) {
      const x = ox + (rng() - 0.5) * CHUNK * 0.95;
      const z = oz + (rng() - 0.5) * CHUNK * 0.95;
      const kind = kinds[Math.floor(rng() * kinds.length)];
      const size = 0.8 + rng() * 0.6;
      const turn = rng() * 6.28;
      const v = variants[Math.floor(rng() * 2)];
      if (this._blocked(x, z, 2.5) || onCityStreet(this.city, x, z)) continue;
      this.trees.add(kind, v, x, this.height(x, z) - 0.05, z, turn, size, `${ix}:${iz}`);
    }
    this.root.add(group);
    return group;
  }
}
