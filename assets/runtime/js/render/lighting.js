import * as THREE from "three";
import { clamp, lerp, smoothstep } from "../math.js";
import { setCloudShade, setLampPower } from "./gi.js";

export const TIME_PRESETS = {
  day: {
    id: "day",
    skyTop: "#1a5fcb",
    skyBottom: "#86c0fa",
    fog: "#a6c9ee",
    sunColor: 0xfff3de,
    sunIntensity: 3.5,
    sunPos: [50, 70, 20],
    hemiSky: 0xdcecff,
    hemiGround: 0x6d7a62,
    hemiIntensity: 0.46,
    ambient: 0.08,
    lantern: 0.15,
    haze: 0.08,
    exposure: 1.16,
    gradeShade: "#e2efff",
    gradeLight: "#fff6e2",
    contrast: 0.36,
    saturation: 1.38,
    shafts: 0.16,
    bloom: 0.1,
    bloomFrom: 1.25,
  },
  noon: {
    id: "noon",
    skyTop: "#1759c4",
    skyBottom: "#93c8fb",
    fog: "#b0d0f0",
    sunColor: 0xfff8ea,
    sunIntensity: 3.4,
    sunPos: [8, 110, 6],
    hemiSky: 0xf2f8ff,
    hemiGround: 0x7a8470,
    hemiIntensity: 0.5,
    ambient: 0.1,
    lantern: 0.05,
    haze: 0.05,
    exposure: 1.12,
    gradeShade: "#ecf5ff",
    gradeLight: "#fffbee",
    contrast: 0.38,
    saturation: 1.32,
    shafts: 0.1,
    bloom: 0.08,
    bloomFrom: 1.35,
  },
  evening: {
    id: "evening",
    skyTop: "#2c4d8c",
    skyBottom: "#f2a062",
    fog: "#b88a80",
    sunColor: 0xff9a4d,
    sunIntensity: 2.9,
    sunPos: [80, 18, -30],
    hemiSky: 0xb7a6c4,
    hemiGround: 0x3a3030,
    hemiIntensity: 0.65,
    ambient: 0.2,
    lantern: 0.85,
    haze: 0.16,
    exposure: 1.12,
    gradeShade: "#b9d6ff",
    gradeLight: "#ffeed6",
    contrast: 0.42,
    saturation: 0.98,
    shafts: 1,
    bloom: 0.32,
    bloomFrom: 1.05,
  },
  night: {
    id: "night",
    skyTop: "#0b1530",
    skyBottom: "#1b2a44",
    fog: "#1a2740",
    sunColor: 0xb9c8ff,
    sunIntensity: 0.8,
    sunPos: [-40, 50, 20],
    hemiSky: 0x8ea4c8,
    hemiGround: 0x2a3344,
    hemiIntensity: 0.7,
    ambient: 0.34,
    lantern: 1.35,
    haze: 0.2,
    exposure: 1.18,
    gradeShade: "#c4e2ff",
    gradeLight: "#fff0da",
    contrast: 0.42,
    saturation: 1.2,
    shafts: 1.1,
    bloom: 0.55,
    bloomFrom: 0.85,
  },
};

export function resolveTimeOfDay(id) {
  return TIME_PRESETS[id] || TIME_PRESETS.day;
}

/** Clock hour each named time of day starts at. */
export const START_HOUR = { day: 9, noon: 12, evening: 18.4, night: 22.5 };
/** Real seconds for one full day. */
export const DAY_SECONDS = 300;

const KEYS = [[0, "night"], [5, "night"], [6.4, "evening"], [9, "day"], [12, "noon"], [16, "day"], [18.4, "evening"], [20.4, "night"], [24, "night"]];
const COLORS = ["skyTop", "skyBottom", "fog", "sunColor", "hemiSky", "hemiGround", "gradeShade", "gradeLight"];
/** Multipliers for the finished picture, not colours of light, so they are read as plain numbers. */
const GRADES = ["gradeShade", "gradeLight"];
const NUMBERS = ["sunIntensity", "hemiIntensity", "ambient", "lantern", "exposure", "contrast", "saturation", "shafts", "bloom", "bloomFrom"];
const FOG = { day: [110, 420], noon: [120, 440], evening: [70, 340], night: [55, 280] };
const parsed = Object.fromEntries(
  Object.values(TIME_PRESETS).map((t) => [t.id, Object.fromEntries(COLORS.map((c) => [c, GRADES.includes(c) ? new THREE.Color().setStyle(t[c], THREE.LinearSRGBColorSpace) : new THREE.Color(t[c])]))]),
);

/** Fills `out` with the sky, sun and lamp state for a clock hour, blending the presets. */
export function sampleDay(hour, out = {}) {
  const h = ((hour % 24) + 24) % 24;
  let i = 0;
  while (h > KEYS[i + 1][0]) i += 1;
  const a = TIME_PRESETS[KEYS[i][1]];
  const b = TIME_PRESETS[KEYS[i + 1][1]];
  const t = smoothstep(KEYS[i][0], KEYS[i + 1][0], h);
  for (const c of COLORS) out[c] = (out[c] || new THREE.Color()).lerpColors(parsed[a.id][c], parsed[b.id][c], t);
  for (const n of NUMBERS) out[n] = lerp(a[n], b[n], t);
  out.fogNear = lerp(FOG[a.id][0], FOG[b.id][0], t);
  out.fogFar = lerp(FOG[a.id][1], FOG[b.id][1], t);
  out.hour = h;

  // Sun up 05:30-19:30, moon otherwise. Both fade out at the horizon so shadows never jump.
  const up = h > 5.5 && h < 19.5;
  const phase = up ? (h - 5.5) / 14 : (((h - 19.5 + 24) % 24) / 10);
  const lift = Math.sin(phase * Math.PI);
  const elevation = lift * (up ? 1.15 : 0.85) + 0.06;
  const azimuth = lerp(1.9, -1.2, phase);
  out.sunDir = (out.sunDir || new THREE.Vector3()).set(
    Math.cos(elevation) * Math.sin(azimuth),
    Math.sin(elevation),
    Math.cos(elevation) * Math.cos(azimuth),
  );
  out.sunIntensity *= smoothstep(0, 0.1, lift);
  out.sunUp = up;
  // 0 in full daylight, 1 at night: drives windows, lamps, headlights and road paint.
  out.glow = clamp((out.lantern - 0.15) / 1.1, 0, 1);
  // Mist gathers after dark and is thickest just after sunrise.
  out.mist = 0.65 * out.glow + 0.7 * smoothstep(4.5, 6.3, h) * smoothstep(9, 6.8, h);
  return out;
}

/** What stands on the horizon. It is painted on the sky, so it costs no geometry and can never be reached. */
export const LAND = { city: 0, hills: 1, mesa: 2, peaks: 3 };

function makeSkyDome() {
  const material = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    uniforms: {
      top: { value: new THREE.Color() },
      bottom: { value: new THREE.Color() },
      haze: { value: new THREE.Color() },
      sunColor: { value: new THREE.Color() },
      sunDir: { value: new THREE.Vector3(0, 1, 0) },
      night: { value: 0 },
      time: { value: 0 },
      land: { value: LAND.city },
    },
    vertexShader: "varying vec3 vDir; void main(){ vDir = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
    fragmentShader: `
      uniform vec3 top; uniform vec3 bottom; uniform vec3 haze; uniform vec3 sunColor; uniform vec3 sunDir; uniform float night; uniform float time; uniform float land;
      varying vec3 vDir;
      float hash(vec3 p){ p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
      float hash2(vec2 p){ return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5453); }
      float noise(vec2 p){
        vec2 i = floor(p); vec2 f = fract(p); f = f * f * (3.0 - 2.0 * f);
        return mix(mix(hash2(i), hash2(i + vec2(1.0, 0.0)), f.x), mix(hash2(i + vec2(0.0, 1.0)), hash2(i + vec2(1.0)), f.x), f.y);
      }
      float clouds(vec2 p){ return noise(p) * 0.5 + noise(p * 2.1 + 7.0) * 0.27 + noise(p * 4.3 + 3.0) * 0.15 + noise(p * 8.7) * 0.08; }
      // Height of the horizon at compass turn a (0 to 1). Every wave fits the circle a whole number of times, so there is no seam.
      float ridge(float a, float n, float seed){
        float x = a * n; float i = floor(x); float f = fract(x); f = f * f * (3.0 - 2.0 * f);
        return mix(hash2(vec2(i, seed)), hash2(vec2(mod(i + 1.0, n), seed)), f);
      }
      float skyline(float a, float seed){
        if (land < 0.5) {
          float n = 150.0;
          float i = floor(a * n);
          float centre = 0.35 + 0.65 * ridge(a, 7.0, seed + 3.0);
          float tall = 0.02 + 0.13 * pow(hash2(vec2(i, seed)), 1.8) * centre;
          // Some towers step in towards the top.
          float f = abs(fract(a * n) - 0.5);
          return f > 0.32 && hash2(vec2(i, seed + 9.0)) > 0.5 ? tall * 0.72 : tall;
        }
        float broad = ridge(a, 9.0, seed);
        if (land < 1.5) return 0.025 + 0.06 * broad + 0.018 * ridge(a, 31.0, seed) + 0.004 * ridge(a, 420.0, seed);
        if (land < 2.5) return 0.015 + 0.08 * smoothstep(0.45, 0.58, ridge(a, 26.0, seed)) * (0.6 + 0.4 * broad) + 0.006 * ridge(a, 130.0, seed);
        return 0.05 + 0.13 * broad * ridge(a, 23.0, seed) + 0.035 * ridge(a, 67.0, seed) + 0.012 * ridge(a, 190.0, seed);
      }
      void main(){
        vec3 d = normalize(vDir);
        float h = max(d.y, 0.0);
        vec3 col = mix(haze, bottom, smoothstep(0.0, 0.08, h));
        col = mix(col, top, pow(smoothstep(0.02, 0.75, h), 0.65));
        float s = max(dot(d, sunDir), 0.0);
        float disc = mix(0.99955, 0.9992, night);
        col += sunColor * (smoothstep(disc, disc + 0.0003, s) * mix(9.0, 2.2, night) + pow(s, 90.0) * 0.28 * (1.0 - night * 0.7) + pow(s, 8.0) * 0.1 * (1.0 - night));
        vec3 g = floor(d * 190.0);
        float star = step(0.9975, hash(g)) * smoothstep(0.5, 0.1, length(fract(d * 190.0) - 0.5));
        col += vec3(star) * night * smoothstep(0.05, 0.35, h) * 1.3;
        if (d.y > 0.015) {
          vec2 p = d.xz / (d.y + 0.12) * 1.3 + time * 0.006;
          float thick = clouds(p);
          float cover = smoothstep(0.54, 0.82, thick) * smoothstep(0.015, 0.16, d.y) * 0.85;
          // Thinner towards the sun means a bright rim on that side.
          float rim = clamp((thick - clouds(p + sunDir.xz * 0.16)) * 3.0 + 0.55, 0.0, 1.0);
          vec3 lit = mix(mix(top, bottom, 0.55), bottom + sunColor * 0.4, rim) * (1.0 + pow(s, 6.0) * 0.8 * (1.0 - night));
          col = mix(col, mix(lit, top * 1.7 + 0.01, night), cover * (1.0 - night * 0.45));
        }
        if (d.y > -0.01 && d.y < 0.26) {
          float a = atan(d.z, d.x) / 6.2831853 + 0.5;
          float soft = 0.0012;
          for (int k = 0; k < 2; k++) {
            float seed = k == 0 ? 17.0 : 5.0;
            float top2 = skyline(a, seed) * (k == 0 ? 1.0 : 0.62);
            float solid = smoothstep(top2 + soft, top2 - soft, d.y);
            if (solid <= 0.0) continue;
            // Distance shows as haze: the far row is paler, and both sink into mist at the foot.
            float air = (k == 0 ? 0.72 : 0.5) + 0.4 * smoothstep(0.045, 0.0, d.y);
            vec3 body = mix(mix(vec3(0.05, 0.065, 0.09), vec3(0.2, 0.22, 0.25), 1.0 - night), haze, min(air, 1.0));
            if (land > 2.5) body = mix(body, bottom * 1.15 + 0.03, smoothstep(0.07, 0.13, d.y) * 0.65);
            if (land < 0.5) {
              vec2 cell = vec2(a * 1200.0, d.y * 260.0);
              vec2 in2 = abs(fract(cell) - 0.5);
              float lamp = step(0.72, hash2(floor(cell) + seed)) * step(in2.x, 0.3) * step(in2.y, 0.28);
              body += vec3(1.0, 0.74, 0.42) * lamp * night * (k == 0 ? 0.28 : 0.5) * smoothstep(0.0, 0.02, d.y);
            }
            col = mix(col, body, solid);
          }
        }
        gl_FragColor = vec4(col, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const dome = new THREE.Mesh(new THREE.SphereGeometry(480, 32, 20), material);
  dome.frustumCulled = false;
  dome.renderOrder = -10;
  return dome;
}

/** Shadow map size, and how many metres it covers each way from its centre. */
const SHADOWS = { medium: [1024, 42], high: [2048, 62], ultra: [2048, 72] };
/** Lamps whose light shows in the air. */
const AIR_LAMPS = 12;

const _centre = new THREE.Vector3();
const _zero = new THREE.Vector3();
const _basis = new THREE.Matrix4();
const _right = new THREE.Vector3();
const _up = new THREE.Vector3();
const _back = new THREE.Vector3();

/** Owns the sky, sun, shadows and fog, and knows where the street lamps are. Their light on surfaces is baked: see lamplight.js. */
export class StreetLighting {
  constructor(scene, renderer, preset, presetName, timeId, cycle) {
    this.scene = scene;
    this.renderer = renderer;
    this.preset = preset;
    this.hour = START_HOUR[timeId] ?? (parseFloat(timeId) || START_HOUR.day);
    this.cycle = cycle;
    this.state = sampleDay(this.hour);
    this.lamps = [];
    this.nearLamps = [];
    /** Only the volumetric pass draws glowing air. */
    this.airLamps = presetName === "high" || presetName === "ultra";
    /** What the shadow map covers, for choosing what to draw into it. */
    this.cover = { centre: new THREE.Vector3(), right: new THREE.Vector3(), up: new THREE.Vector3(), reach: 0 };
    this.hemi = new THREE.HemisphereLight();
    this.ambient = new THREE.AmbientLight(0xffffff);
    this.sun = new THREE.DirectionalLight();
    this.sun.castShadow = !!preset.shadows;
    const [size, reach] = SHADOWS[presetName] || SHADOWS.high;
    this.reach = reach;
    this.texel = (reach * 2) / size;
    this.sun.shadow.mapSize.setScalar(size);
    const cam = this.sun.shadow.camera;
    cam.near = 2;
    cam.far = 260;
    cam.left = cam.bottom = -reach;
    cam.right = cam.top = reach;
    this.sun.shadow.bias = -0.0006;
    this.sun.shadow.normalBias = 0.04;
    this.sun.shadow.radius = 3;
    this.dome = makeSkyDome();
    scene.add(this.hemi, this.ambient, this.sun, this.sun.target, this.dome);
    scene.fog = new THREE.Fog(0xffffff, 100, 400);
    scene.background = new THREE.Color();
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.shadowMap.enabled = !!preset.shadows;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.apply();
  }

  apply() {
    const t = this.state;
    this.hemi.color.copy(t.hemiSky);
    this.hemi.groundColor.copy(t.hemiGround);
    this.hemi.intensity = t.hemiIntensity;
    this.ambient.intensity = t.ambient;
    this.sun.color.copy(t.sunColor);
    this.sun.intensity = t.sunIntensity;
    this.scene.fog.color.copy(t.fog);
    this.scene.fog.near = t.fogNear;
    this.scene.fog.far = t.fogFar;
    this.scene.background.copy(t.skyBottom);
    this.renderer.toneMappingExposure = t.exposure;
    const u = this.dome.material.uniforms;
    u.top.value.copy(t.skyTop);
    u.bottom.value.copy(t.skyBottom);
    u.haze.value.copy(t.fog);
    u.sunColor.value.copy(t.sunColor).multiplyScalar(Math.min(1, t.sunIntensity));
    u.sunDir.value.copy(t.sunDir);
    u.night.value = t.sunUp ? 0 : clamp(t.glow * 1.2 - 0.2, 0, 1);
  }

  addLamp(x, y, z) {
    this.lamps.push({ x, y, z });
  }

  update(dt, focus, camera) {
    if (this.cycle) {
      this.hour = (this.hour + (dt * 24) / DAY_SECONDS) % 24;
      sampleDay(this.hour, this.state);
      this.apply();
    }
    const d = this.state.sunDir;
    // Cover the road ahead, and move in whole shadow pixels so edges do not crawl as the car drives.
    const ahead = this.reach * 0.55;
    const centre = _centre.set(focus.x + Math.sin(focus.yaw || 0) * ahead, focus.y, focus.z + Math.cos(focus.yaw || 0) * ahead);
    _basis.lookAt(d, _zero, this.sun.up).extractBasis(_right, _up, _back);
    for (const axis of [_right, _up]) {
      const at = centre.dot(axis);
      centre.addScaledVector(axis, Math.round(at / this.texel) * this.texel - at);
    }
    this.sun.position.copy(centre).addScaledVector(d, 120);
    this.sun.target.position.copy(centre);
    this.cover.centre.copy(centre);
    this.cover.right.copy(_right);
    this.cover.up.copy(_up);
    this.cover.reach = this.reach;
    const time = (this.dome.material.uniforms.time.value += dt);
    // Low draws no shadows at all; everywhere else clouds dim the sun as they pass, but never the moon.
    setCloudShade(time * 0.055, time * 0.03, this.sun.castShadow ? 0.62 * (1 - this.state.glow) : 0);
    this.dome.position.copy(camera.position);
    setLampPower(this.state.glow);
    if (this.state.glow <= 0 || !this.airLamps) {
      this.nearLamps = [];
      return;
    }
    // Favour lamps in front of the car; fade each one's glow in with distance so swaps are invisible.
    const fx = focus.x + Math.sin(focus.yaw || 0) * 18;
    const fz = focus.z + Math.cos(focus.yaw || 0) * 18;
    const near = this.lamps
      .map((l) => ({ l, d: Math.hypot(l.x - fx, l.z - fz) }))
      .sort((a, b) => a.d - b.d)
      .slice(0, AIR_LAMPS + 1);
    const rim = near.length > AIR_LAMPS ? near[AIR_LAMPS].d : Infinity;
    this.nearLamps = near.slice(0, AIR_LAMPS);
    for (const n of this.nearLamps) n.fade = clamp((rim - n.d) / 16, 0, 1);
  }

  dispose() {
    this.sun.shadow.dispose();
    this.dome.geometry.dispose();
    this.dome.material.dispose();
  }
}
