import * as THREE from "three";
import { clamp, lerp, smoothstep } from "../math.js";

export const TIME_PRESETS = {
  day: {
    id: "day",
    skyTop: "#4f8fd4",
    skyBottom: "#d7ecff",
    fog: "#c5d8ea",
    sunColor: 0xfff1d0,
    sunIntensity: 1.55,
    sunPos: [50, 70, 20],
    hemiSky: 0xdcecff,
    hemiGround: 0x6d7a62,
    hemiIntensity: 1.15,
    ambient: 0.42,
    lantern: 0.15,
    haze: 0.08,
    exposure: 1.15,
  },
  noon: {
    id: "noon",
    skyTop: "#3d86d6",
    skyBottom: "#eaf6ff",
    fog: "#d5e6f4",
    sunColor: 0xfff8ea,
    sunIntensity: 1.85,
    sunPos: [8, 110, 6],
    hemiSky: 0xf2f8ff,
    hemiGround: 0x7a8470,
    hemiIntensity: 1.25,
    ambient: 0.5,
    lantern: 0.05,
    haze: 0.05,
    exposure: 1.2,
  },
  evening: {
    id: "evening",
    skyTop: "#24365f",
    skyBottom: "#f0a15a",
    fog: "#c98462",
    sunColor: 0xffb36a,
    sunIntensity: 1.15,
    sunPos: [80, 18, -30],
    hemiSky: 0xffc79a,
    hemiGround: 0x3a3030,
    hemiIntensity: 0.95,
    ambient: 0.38,
    lantern: 0.85,
    haze: 0.16,
    exposure: 1.12,
  },
  night: {
    id: "night",
    skyTop: "#0b1530",
    skyBottom: "#1b2a44",
    fog: "#1a2740",
    sunColor: 0xb9c8ff,
    sunIntensity: 0.55,
    sunPos: [-40, 50, 20],
    hemiSky: 0x8ea4c8,
    hemiGround: 0x2a3344,
    hemiIntensity: 0.85,
    ambient: 0.46,
    lantern: 1.35,
    haze: 0.2,
    exposure: 1.18,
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
const COLORS = ["skyTop", "skyBottom", "fog", "sunColor", "hemiSky", "hemiGround"];
const NUMBERS = ["sunIntensity", "hemiIntensity", "ambient", "lantern", "exposure"];
const FOG = { day: [110, 420], noon: [120, 440], evening: [70, 340], night: [55, 280] };
const parsed = Object.fromEntries(
  Object.values(TIME_PRESETS).map((t) => [t.id, Object.fromEntries(COLORS.map((c) => [c, new THREE.Color(t[c])]))]),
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
  return out;
}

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
    },
    vertexShader: "varying vec3 vDir; void main(){ vDir = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
    fragmentShader: `
      uniform vec3 top; uniform vec3 bottom; uniform vec3 haze; uniform vec3 sunColor; uniform vec3 sunDir; uniform float night;
      varying vec3 vDir;
      float hash(vec3 p){ p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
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

const LAMP_LIGHTS = { low: 0, medium: 3, high: 6, ultra: 8 };

/** Owns the sky, sun, shadows, fog and a small pool of real lights that visits the nearest lamps. */
export class StreetLighting {
  constructor(scene, renderer, preset, presetName, timeId, cycle) {
    this.scene = scene;
    this.renderer = renderer;
    this.preset = preset;
    this.hour = START_HOUR[timeId] ?? START_HOUR.day;
    this.cycle = cycle;
    this.state = sampleDay(this.hour);
    this.lamps = [];
    this.hemi = new THREE.HemisphereLight();
    this.ambient = new THREE.AmbientLight(0xffffff);
    this.sun = new THREE.DirectionalLight();
    this.sun.castShadow = !!preset.shadows;
    this.sun.shadow.mapSize.setScalar(presetName === "ultra" ? 2048 : 1536);
    const cam = this.sun.shadow.camera;
    cam.near = 2;
    cam.far = 260;
    cam.left = cam.bottom = -70;
    cam.right = cam.top = 70;
    this.sun.shadow.bias = -0.0006;
    this.sun.shadow.normalBias = 0.04;
    this.sun.shadow.radius = 3;
    this.dome = makeSkyDome();
    scene.add(this.hemi, this.ambient, this.sun, this.sun.target, this.dome);
    scene.fog = new THREE.Fog(0xffffff, 100, 400);
    scene.background = new THREE.Color();
    this.pool = Array.from({ length: LAMP_LIGHTS[presetName] ?? 4 }, () => {
      const light = new THREE.PointLight(0xffd19a, 0, 24, 1.6);
      scene.add(light);
      return light;
    });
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
    this.sun.position.set(focus.x + d.x * 120, focus.y + d.y * 120, focus.z + d.z * 120);
    this.sun.target.position.set(focus.x, focus.y, focus.z);
    this.dome.position.copy(camera.position);
    if (!this.pool.length) return;
    const power = 26 * this.state.glow;
    if (power <= 0) {
      for (const l of this.pool) l.intensity = 0;
      return;
    }
    // Favour lamps in front of the car; fade each light in with distance so swaps are invisible.
    const fx = focus.x + Math.sin(focus.yaw || 0) * 18;
    const fz = focus.z + Math.cos(focus.yaw || 0) * 18;
    const near = this.lamps
      .map((l) => ({ l, d: Math.hypot(l.x - fx, l.z - fz) }))
      .sort((a, b) => a.d - b.d)
      .slice(0, this.pool.length + 1);
    const edge = near.length > this.pool.length ? near[near.length - 1].d : Infinity;
    this.pool.forEach((light, i) => {
      const n = near[i];
      if (!n) {
        light.intensity = 0;
        return;
      }
      light.position.set(n.l.x, n.l.y, n.l.z);
      light.intensity = power * clamp((edge - n.d) / 12, 0, 1);
    });
  }
}
