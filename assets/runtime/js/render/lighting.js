import * as THREE from "three";
import { buildSky, makeSkyEnvironment, updateSky } from "./sky.js";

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

export class StreetLighting {
  constructor(scene, renderer, preset, timeId) {
    this.scene = scene;
    this.renderer = renderer;
    this.preset = preset;
    this.time = resolveTimeOfDay(timeId);
    this.lanterns = [];
    this.shafts = [];
    this.apply();
  }

  apply() {
    const t = this.time;
    this.hemi = new THREE.HemisphereLight(t.hemiSky, t.hemiGround, t.hemiIntensity);
    this.ambient = new THREE.AmbientLight(0xffffff, t.ambient);
    this.sun = new THREE.DirectionalLight(t.sunColor, t.sunIntensity);
    this.sun.position.set(...t.sunPos);
    this.sun.castShadow = !!this.preset.shadows;
    const shadowSize = this.preset.shadows ? 1024 : 512;
    this.sun.shadow.mapSize.set(shadowSize, shadowSize);
    this.sun.shadow.camera.near = 2;
    this.sun.shadow.camera.far = 220;
    this.sun.shadow.camera.left = -80;
    this.sun.shadow.camera.right = 80;
    this.sun.shadow.camera.top = 80;
    this.sun.shadow.camera.bottom = -80;
    this.sun.shadow.bias = -0.0008;
    this.sun.shadow.radius = 3;
    this.scene.add(this.hemi, this.ambient, this.sun);
    const fogNear = t.id === "night" ? 70 : t.id === "evening" ? 90 : 150;
    const fogFar = t.id === "night" ? 280 : t.id === "evening" ? 360 : 480;
    this.scene.fog = new THREE.Fog(t.fog, fogNear, fogFar);
    this.sky = buildSky(this.scene, t);
    const envTex = makeSkyEnvironment(t);
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromEquirectangular(envTex).texture;
    this.scene.environmentIntensity = 0.22;
    envTex.dispose();
    pmrem.dispose();
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = t.exposure;
    this.renderer.shadowMap.enabled = !!this.preset.shadows;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  }

  follow(x, z, dt = 0.016) {
    this.sun.position.set(x + this.time.sunPos[0], this.time.sunPos[1], z + this.time.sunPos[2]);
    this.sun.target.position.set(x, 0, z);
    this.sun.target.updateMatrixWorld();
    if (!this.sun.target.parent) this.scene.add(this.sun.target);
    updateSky(this.sky, dt, x, z);
  }

  addLantern(x, y, z) {
    const group = new THREE.Group();
    const poleMat = new THREE.MeshStandardMaterial({ color: 0x2a2e33, roughness: 0.55, metalness: 0.35 });
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.11, 4.4, 8), poleMat);
    pole.position.y = 2.2;
    const arm = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.08, 0.08), poleMat);
    arm.position.set(0.48, 4.28, 0);
    const hood = new THREE.Mesh(
      new THREE.CylinderGeometry(0.28, 0.34, 0.16, 10),
      poleMat,
    );
    hood.position.set(0.95, 4.22, 0);
    const bulb = new THREE.Mesh(
      new THREE.SphereGeometry(0.18, 10, 8),
      new THREE.MeshStandardMaterial({
        color: 0xffe2a8,
        emissive: 0xffc978,
        emissiveIntensity: 1.6 + this.time.lantern,
      }),
    );
    bulb.position.set(0.95, 4.08, 0);
    group.add(pole, arm, hood, bulb);
    if (this.time.lantern > 0.2 && this.lanterns.length % 2 == 0) {
      const light = new THREE.PointLight(0xffd19a, 1.4 * this.time.lantern, 22, 2);
      light.position.set(0.95, 4.08, 0);
      group.add(light);
      const shaft = new THREE.Mesh(
        new THREE.ConeGeometry(1.6, 5.2, 12, 1, true),
        new THREE.MeshBasicMaterial({
          color: 0xffd7a0,
          transparent: true,
          opacity: 0.07 * this.time.lantern,
          depthWrite: false,
          side: THREE.DoubleSide,
        }),
      );
      shaft.position.y = 1.8;
      group.add(shaft);
      this.shafts.push(shaft);
    }
    group.position.set(x, y, z);
    this.scene.add(group);
    this.lanterns.push(group);
    return group;
  }
}
