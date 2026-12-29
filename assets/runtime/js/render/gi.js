import * as THREE from "three";
import { mulberry32 } from "../math.js";

/**
 * Real-time diffuse global illumination.
 *
 * A grid of light probes covers the city. Each probe traces rays through a height
 * map of the terrain and buildings; a ray that escapes brings in sky light, and one
 * that hits brings back the light bouncing off that surface (sun, lamps, lit windows
 * and the previous pass of this same volume, which gives further bounces). Results
 * are stored as first-order spherical harmonics in three 3D textures and read by
 * every standard material in place of flat ambient light. A few probes are re-lit
 * each frame, so the bounce light follows the day/night cycle.
 */
const CELL = 4;
const Y0 = 0.282095;
const Y1 = 0.488603;
const E0 = Math.PI * Y0;
const E1 = ((2 * Math.PI) / 3) * Y1;

const QUALITY = {
  low: { spacing: 18, rays: 16 },
  medium: { spacing: 14, rays: 20 },
  high: { spacing: 11, rays: 28 },
  ultra: { spacing: 9, rays: 36 },
};

const shared = {
  giR: { value: null },
  giG: { value: null },
  giB: { value: null },
  giMin: { value: new THREE.Vector3() },
  giSize: { value: new THREE.Vector3(1, 1, 1) },
  giOn: { value: 0 },
  cloudDrift: { value: new THREE.Vector3() },
  lampMap: { value: null },
  lampReach: { value: 1 },
  lampPower: { value: 0 },
};

let installed = false;

/** x, z: how far the clouds have drifted. amount: how much sun a cloud takes away, 0 to 1. */
export function setCloudShade(x, z, amount) {
  shared.cloudDrift.value.set(x, z, amount);
}

/** The baked light of every street lamp (see lamplight.js), covering `extent` metres each way. */
export function setLampMap(texture, extent) {
  shared.lampMap.value = texture;
  shared.lampReach.value = extent;
}

/** power: 0 by day, 1 at night. */
export function setLampPower(power) {
  shared.lampPower.value = shared.lampMap.value ? power : 0;
}

/** Teaches every MeshStandard/Physical material to read the volume and the baked lamps, and to write its SSR mask to alpha. */
export function installSurfaceShading() {
  if (installed) return;
  installed = true;
  const blank = () => {
    const t = new THREE.Data3DTexture(new Uint16Array(4), 1, 1, 1);
    t.type = THREE.HalfFloatType;
    t.needsUpdate = true;
    return t;
  };
  shared.giR.value = blank();
  shared.giG.value = blank();
  shared.giB.value = blank();
  THREE.MeshStandardMaterial.prototype.onBeforeCompile = function onBeforeCompile(shader) {
    Object.assign(shader.uniforms, shared);
    shader.uniforms.ssrMask = { value: this.userData.ssr || 0 };
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nvarying vec3 vGiPos;")
      .replace(
        "#include <project_vertex>",
        `#include <project_vertex>
        vec4 giWorld = vec4(transformed, 1.0);
        #ifdef USE_INSTANCING
          giWorld = instanceMatrix * giWorld;
        #endif
        vGiPos = (modelMatrix * giWorld).xyz;`,
      );
    shader.fragmentShader = shader.fragmentShader
      .replace(
        "#include <common>",
        `#include <common>
        precision highp sampler3D;
        uniform sampler3D giR; uniform sampler3D giG; uniform sampler3D giB;
        uniform vec3 giMin; uniform vec3 giSize; uniform float giOn; uniform float ssrMask;
        uniform vec3 cloudDrift; uniform sampler2D lampMap; uniform float lampReach; uniform float lampPower;
        varying vec3 vGiPos;
        float cloudHash(vec2 p){ return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5453); }
        float cloudNoise(vec2 p){
          vec2 i = floor(p); vec2 f = fract(p); f = f * f * (3.0 - 2.0 * f);
          return mix(mix(cloudHash(i), cloudHash(i + vec2(1.0, 0.0)), f.x), mix(cloudHash(i + vec2(0.0, 1.0)), cloudHash(i + vec2(1.0)), f.x), f.y);
        }`,
      )
      .replace(
        "#include <lights_fragment_begin>",
        `#include <lights_fragment_begin>
        // Clouds pass over the land and take the sun with them.
        if (cloudDrift.z > 0.0) {
          vec2 sky = vGiPos.xz * 0.013 + cloudDrift.xy;
          float shade = 1.0 - cloudDrift.z * smoothstep(0.5, 0.74, cloudNoise(sky) * 0.7 + cloudNoise(sky * 2.7) * 0.3);
          reflectedLight.directDiffuse *= shade;
          reflectedLight.directSpecular *= shade;
        }
        #if defined( RE_Direct )
          if (lampPower > 0.0) {
            vec4 lamp = textureLod(lampMap, vGiPos.xz / (2.0 * lampReach) + 0.5, 0.0);
            // Baked at the ground: higher up a wall the light comes in flatter, and above the lamps it comes from below and dies away.
            float under = lamp.a - vGiPos.y;
            float over = max(0.0, -under) / 5.0;
            vec3 lampRay = lamp.xyz * vec3(1.0, clamp(under / 4.8, -1.0, 1.0), 1.0) / (1.0 + over * over);
            float lampLevel = length(lampRay);
            if (lampLevel > 0.001) {
              IncidentLight lampLight;
              lampLight.color = vec3(1.0, 0.638, 0.323) * lampLevel * lampPower;
              lampLight.direction = normalize((viewMatrix * vec4(lampRay, 0.0)).xyz);
              lampLight.visible = true;
              RE_Direct(lampLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight);
            }
          }
        #endif
        #if defined( RE_IndirectDiffuse )
          if (giOn > 0.0) {
            vec3 giN = inverseTransformDirection(normal, viewMatrix);
            vec3 giUv = (vGiPos + giN * 1.4 - giMin) / giSize;
            vec2 giEdge = smoothstep(vec2(0.0), vec2(0.06), giUv.xz) * smoothstep(vec2(0.0), vec2(0.06), 1.0 - giUv.xz);
            vec4 giBasis = vec4(1.0, giN);
            vec3 giE = max(vec3(dot(texture(giR, giUv), giBasis), dot(texture(giG, giUv), giBasis), dot(texture(giB, giUv), giBasis)), 0.0);
            irradiance = mix(irradiance, giE, giOn * giEdge.x * giEdge.y);
          }
        #endif`,
      )
      .replace(
        "#include <dithering_fragment>",
        `#include <dithering_fragment>
        #ifdef OPAQUE
          gl_FragColor.a = 1.0 - ssrMask;
        #endif`,
      );
  };
}

export class IrradianceVolume {
  /** boxes: [{x, z, w, d, h, y, color}] building volumes. lamps: [{x, y, z}]. */
  constructor({ quality = "high", extent = 270, heightAt, boxes, lamps, groundColor, roadAt }) {
    const q = QUALITY[quality] || QUALITY.high;
    this.rays = q.rays;
    this.extent = extent;
    const n = Math.ceil((extent * 2) / CELL);
    this.n = n;
    this.ground = new Float32Array(n * n);
    this.top = new Float32Array(n * n);
    this.shadow = new Float32Array(n * n);
    this.albedo = new Float32Array(n * n * 3);
    this.lamp = new Float32Array(n * n);
    let lo = Infinity;
    let hi = -Infinity;
    const g = new THREE.Color(groundColor);
    for (let iz = 0; iz < n; iz++) {
      for (let ix = 0; ix < n; ix++) {
        const i = iz * n + ix;
        const x = (ix + 0.5) * CELL - extent;
        const z = (iz + 0.5) * CELL - extent;
        const h = heightAt(x, z);
        this.ground[i] = this.top[i] = h;
        lo = Math.min(lo, h);
        hi = Math.max(hi, h);
        const road = roadAt(x, z);
        this.albedo[i * 3] = road ? 0.16 : g.r;
        this.albedo[i * 3 + 1] = road ? 0.17 : g.g;
        this.albedo[i * 3 + 2] = road ? 0.18 : g.b;
      }
    }
    for (const b of boxes) {
      const c = new THREE.Color(b.color);
      this._cells(b.x, b.z, b.w / 2, b.d / 2, (i) => {
        this.top[i] = Math.max(this.top[i], b.y + b.h);
        this.albedo[i * 3] = c.r * 0.7;
        this.albedo[i * 3 + 1] = c.g * 0.7;
        this.albedo[i * 3 + 2] = c.b * 0.7;
      });
    }
    for (const l of lamps) {
      this._cells(l.x, l.z, 14, 14, (i, x, z) => {
        const d2 = (x - l.x) ** 2 + (z - l.z) ** 2 + 16;
        this.lamp[i] += (26 * 4) / (d2 * Math.sqrt(d2));
      });
    }

    this.size = Math.max(4, Math.ceil((extent * 2) / q.spacing));
    this.layers = Math.max(5, Math.min(11, Math.ceil((hi - lo + 34) / 7)));
    const sx = (extent * 2) / this.size;
    const sy = (hi - lo + 34) / this.layers;
    this.min = new THREE.Vector3(-extent, lo - 0.5, -extent);
    this.step = new THREE.Vector3(sx, sy, sx);
    this.total = this.size * this.size * this.layers;
    this.data = [0, 1, 2].map(() => new Float32Array(this.total * 4));
    this.half = [0, 1, 2].map(() => new Uint16Array(this.total * 4));
    this.textures = this.half.map((array) => {
      const t = new THREE.Data3DTexture(array, this.size, this.layers, this.size);
      t.format = THREE.RGBAFormat;
      t.type = THREE.HalfFloatType;
      t.minFilter = t.magFilter = THREE.LinearFilter;
      t.wrapS = t.wrapT = t.wrapR = THREE.ClampToEdgeWrapping;
      t.unpackAlignment = 1;
      return t;
    });

    const rng = mulberry32(77);
    const spin = rng() * 6.28;
    this.dirs = Array.from({ length: q.rays }, (_, i) => {
      const y = 1 - (2 * (i + 0.5)) / q.rays;
      const r = Math.sqrt(1 - y * y);
      const a = i * 2.399963 + spin;
      return [Math.cos(a) * r, y, Math.sin(a) * r];
    });
    this._placeProbes();
    this.sweep = null;
    this.sweeps = 0;
    this.light = null;
  }

  _cells(x, z, hx, hz, visit) {
    const e = this.extent;
    const n = this.n;
    const x0 = Math.max(0, Math.round((x - hx + e) / CELL));
    const x1 = Math.min(n, Math.max(x0 + 1, Math.round((x + hx + e) / CELL)));
    const z0 = Math.max(0, Math.round((z - hz + e) / CELL));
    const z1 = Math.min(n, Math.max(z0 + 1, Math.round((z + hz + e) / CELL)));
    for (let iz = z0; iz < z1; iz++) for (let ix = x0; ix < x1; ix++) visit(iz * n + ix, (ix + 0.5) * CELL - e, (iz + 0.5) * CELL - e);
  }

  _cell(x, z) {
    const ix = Math.floor((x + this.extent) / CELL);
    const iz = Math.floor((z + this.extent) / CELL);
    return ix < 0 || iz < 0 || ix >= this.n || iz >= this.n ? -1 : iz * this.n + ix;
  }

  /** Probes that land inside a building or hill move to the nearest open air, so walls never leak darkness. */
  _placeProbes() {
    this.probes = new Float32Array(this.total * 3);
    let i = 0;
    for (let iz = 0; iz < this.size; iz++) {
      for (let iy = 0; iy < this.layers; iy++) {
        for (let ix = 0; ix < this.size; ix++, i++) {
          let x = this.min.x + (ix + 0.5) * this.step.x;
          let z = this.min.z + (iz + 0.5) * this.step.z;
          let y = this.min.y + (iy + 0.5) * this.step.y;
          const c = this._cell(x, z);
          y = Math.max(y, this.ground[c] + 1.2);
          if (y < this.top[c]) {
            let found = false;
            for (let r = 1; r <= 4 && !found; r++) {
              for (let k = 0; k < 8 && !found; k++) {
                const px = x + Math.cos((k * Math.PI) / 4) * r * CELL;
                const pz = z + Math.sin((k * Math.PI) / 4) * r * CELL;
                const p = this._cell(px, pz);
                if (p >= 0 && this.top[p] <= y) {
                  x = px;
                  z = pz;
                  found = true;
                }
              }
            }
            if (!found) y = this.top[c] + 1;
          }
          this.probes.set([x, y, z], i * 3);
        }
      }
    }
  }

  /** Height below which each cell is in shadow from the sun. Yields after every row. */
  *_castSun(dir) {
    const flat = Math.hypot(dir.x, dir.z) || 1e-4;
    const sx = (dir.x / flat) * CELL;
    const sz = (dir.z / flat) * CELL;
    const drop = (dir.y / flat) * CELL;
    const reach = Math.min(28, Math.ceil(60 / Math.max(0.5, drop)));
    for (let iz = 0; iz < this.n; iz++) {
      for (let ix = 0; ix < this.n; ix++) {
        const x = (ix + 0.5) * CELL - this.extent;
        const z = (iz + 0.5) * CELL - this.extent;
        let h = -1e3;
        for (let k = 1; k <= reach; k++) {
          const c = this._cell(x + sx * k, z + sz * k);
          if (c < 0) break;
          h = Math.max(h, this.top[c] - drop * k);
        }
        this.shadow[iz * this.n + ix] = h;
      }
      yield;
    }
  }

  _begin(state) {
    this.light = {
      sun: [state.sunColor.r, state.sunColor.g, state.sunColor.b].map((v) => v * state.sunIntensity),
      dir: state.sunDir.clone(),
      sky: [state.hemiSky.r, state.hemiSky.g, state.hemiSky.b].map((v) => (v * state.hemiIntensity + state.ambient) / Math.PI),
      horizon: [state.skyBottom.r, state.skyBottom.g, state.skyBottom.b],
      glow: state.glow,
    };
  }

  _bounce(c, y, wall, nx, nz, out) {
    const L = this.light;
    const lit = y > this.shadow[c] - 0.5 ? 1 : 0;
    const facing = wall ? Math.max(0, nx * L.dir.x + nz * L.dir.z) : Math.max(0, L.dir.y);
    const lamp = this.lamp[c] * L.glow * (wall ? 0.5 : 1);
    const iy = Math.max(0, Math.min(this.layers - 1, Math.floor((y - this.min.y) / this.step.y)));
    const px = Math.floor((((c % this.n) + 0.5) * CELL) / this.step.x);
    const pz = Math.floor(((Math.floor(c / this.n) + 0.5) * CELL) / this.step.z);
    const p = (Math.min(this.size - 1, pz) * this.layers + iy) * this.size + Math.min(this.size - 1, px);
    const windows = wall ? 0.16 * L.glow : 0;
    for (let k = 0; k < 3; k++) {
      const warm = k === 0 ? 1 : k === 1 ? 0.78 : 0.5;
      const e = L.sun[k] * facing * lit + lamp * warm + Math.max(0, this.data[k][p * 4]);
      out[k] = (this.albedo[c * 3 + k] / Math.PI) * e + windows * warm;
    }
  }

  _probe(i, blend) {
    const sh = this._sh || (this._sh = new Float32Array(12));
    const hit = this._hit || (this._hit = [0, 0, 0]);
    sh.fill(0);
    const ox = this.probes[i * 3];
    const oy = this.probes[i * 3 + 1];
    const oz = this.probes[i * 3 + 2];
    const L = this.light;
    for (const [dx, dy, dz] of this.dirs) {
      let found = false;
      let prevTop = -1e3;
      for (let t = 2.5; t < 130; t += t < 50 ? 4 : 9) {
        const y = oy + dy * t;
        const c = this._cell(ox + dx * t, oz + dz * t);
        if (c < 0) break;
        if (y < this.top[c]) {
          const wall = this.top[c] > this.ground[c] + 1 && this.top[c] - y > 3 * Math.max(0.35, -dy) && prevTop < y;
          const ax = Math.abs(dx) > Math.abs(dz);
          this._bounce(c, y, wall, ax ? -Math.sign(dx) : 0, ax ? 0 : -Math.sign(dz), hit);
          found = true;
          break;
        }
        prevTop = this.top[c];
        if (dy > 0 && y > this.min.y + this.step.y * this.layers + 30) break;
      }
      if (!found) {
        if (dy < -0.05) {
          for (let k = 0; k < 3; k++) hit[k] = L.sky[k] * 0.3;
        } else {
          const low = Math.max(0, 1 - Math.max(0, dy) * 3) * 0.35;
          for (let k = 0; k < 3; k++) hit[k] = L.sky[k] * (1 - low + low * L.horizon[k] * 1.4);
        }
      }
      for (let k = 0; k < 3; k++) {
        const l = hit[k];
        sh[k * 4] += l * Y0;
        sh[k * 4 + 1] += l * Y1 * dx;
        sh[k * 4 + 2] += l * Y1 * dy;
        sh[k * 4 + 3] += l * Y1 * dz;
      }
    }
    const w = (4 * Math.PI) / this.rays;
    for (let k = 0; k < 3; k++) {
      const d = this.data[k];
      for (let j = 0; j < 4; j++) {
        // data[0] holds full irradiance from the band-0 term; the rest scale the surface normal.
        const v = sh[k * 4 + j] * w * (j ? E1 : E0);
        d[i * 4 + j] += (v - d[i * 4 + j]) * blend;
      }
    }
  }

  *_upload() {
    for (let k = 0; k < 3; k++) {
      const src = this.data[k];
      const dst = this.half[k];
      for (let i = 0; i < src.length; i++) {
        dst[i] = THREE.DataUtils.toHalfFloat(src[i]);
        if ((i & 1023) === 1023) yield;
      }
    }
    for (const t of this.textures) t.needsUpdate = true;
  }

  /** One complete re-light, in slices small enough to stop after any of them. */
  *_sweep(state) {
    this._begin(state);
    yield* this._castSun(this.light.dir);
    for (let i = 0; i < this.total; i++) {
      this._probe(i, 0.7);
      if ((i & 3) === 3) yield;
    }
    yield* this._upload();
  }

  /** Blocking solve used while loading: each pass adds one more bounce. */
  bake(state, passes = 3) {
    this._begin(state);
    for (const _ of this._castSun(this.light.dir));
    for (let p = 0; p < passes; p++) for (let i = 0; i < this.total; i++) this._probe(i, 1);
    for (const _ of this._upload());
    shared.giR.value = this.textures[0];
    shared.giG.value = this.textures[1];
    shared.giB.value = this.textures[2];
    shared.giMin.value.copy(this.min);
    shared.giSize.value.set(this.step.x * this.size, this.step.y * this.layers, this.step.z * this.size);
    shared.giOn.value = 1;
  }

  /** Re-lights as many probes as fit in `budgetMs`, publishing after each complete sweep. */
  update(state, budgetMs = 0.5) {
    const end = performance.now() + budgetMs;
    this.sweep ??= this._sweep(state);
    while (!this.sweep.next().done) if (performance.now() > end) return;
    this.sweep = null;
    this.sweeps += 1;
  }

  dispose() {
    shared.giOn.value = 0;
    for (const t of this.textures) t.dispose();
  }
}
