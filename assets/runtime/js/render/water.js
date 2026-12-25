import * as THREE from "three";
import { Water } from "three/addons/objects/Water.js";
import { makeFlowMap, makeWaterNormals } from "./textures.js";

export function buildFlowWater(scene, city, sunDir) {
  const size = city.waterSize || (city.id === "frost_peak" ? 110 : 150);
  const geo = new THREE.PlaneGeometry(size, size, 32, 32);
  const water = new Water(geo, {
    textureWidth: 256,
    textureHeight: 256,
    waterNormals: makeWaterNormals(),
    sunDirection: sunDir.clone().normalize(),
    sunColor: 0xffffff,
    waterColor: city.id === "frost_peak" ? 0x9ec4d8 : 0x0d3b55,
    distortionScale: 3.2,
    fog: !!scene.fog,
  });
  water.rotation.x = -Math.PI / 2;
  const pos = city.waterPos || [0, city.id === "neon_bay" ? -0.2 : 0.05, city.id === "neon_bay" ? -188 : 0];
  water.position.set(pos[0], pos[1], pos[2]);
  water.userData.flow = makeFlowMap();
  scene.add(water);
  return water;
}

export function updateWater(water, dt) {
  if (!water) return;
  water.material.uniforms.time.value += dt * 0.6;
  const flow = water.userData.flow;
  if (flow) {
    flow.offset.x += dt * 0.03;
    flow.offset.y += dt * 0.015;
  }
}
