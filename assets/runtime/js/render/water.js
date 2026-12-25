import * as THREE from "three";
import { Water } from "three/addons/objects/Water.js";
import { makeWaterNormals } from "./textures.js";

/** Lakes and harbours. `level` overrides the city's water height; `reflective` picks the mirrored shader. */
export function buildFlowWater(scene, city, { size, x, y, z, frozen = false, reflective = true }) {
  const geo = new THREE.PlaneGeometry(size, size);
  let mesh;
  if (frozen || !reflective) {
    const mat = new THREE.MeshStandardMaterial({ color: frozen ? 0xbcd6e6 : 0x0f3d57, roughness: frozen ? 0.16 : 0.22, metalness: 0.05 });
    mat.userData.ssr = 0.7;
    mesh = new THREE.Mesh(geo, mat);
    mesh.receiveShadow = true;
  } else {
    mesh = new Water(geo, {
      textureWidth: 256,
      textureHeight: 256,
      waterNormals: makeWaterNormals(),
      sunDirection: new THREE.Vector3(0, 1, 0),
      sunColor: 0xffffff,
      waterColor: 0x0d3b55,
      distortionScale: 3.2,
      fog: !!scene.fog,
    });
  }
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.set(x, y, z);
  scene.add(mesh);
  return mesh;
}

export function updateWater(water, dt, state) {
  const u = water?.material.uniforms;
  if (!u?.time) return;
  u.time.value += dt * 0.6;
  u.sunDirection.value.copy(state.sunDir);
  u.sunColor.value.copy(state.sunColor).multiplyScalar(Math.min(1, state.sunIntensity));
}
