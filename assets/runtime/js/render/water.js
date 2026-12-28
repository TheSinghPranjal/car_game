import * as THREE from "three";
import { Water } from "three/addons/objects/Water.js";
import { baked } from "./baked.js";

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
      waterNormals: baked("water_normal"),
      sunDirection: new THREE.Vector3(0, 1, 0),
      sunColor: 0xffffff,
      waterColor: 0x0d3b55,
      distortionScale: 3.2,
      fog: !!scene.fog,
    });
  }
  if (mesh.isWater) {
    mesh.userData.reflect = mesh.onBeforeRender;
    mesh.onBeforeRender = () => {};
  }
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.set(x, y, z);
  mesh.userData.noMirror = true;
  scene.add(mesh);
  return mesh;
}

const _view = new THREE.Frustum();
const _clip = new THREE.Matrix4();
let turn = 0;

/** Redraws the lake's reflection every other frame, before the main view: drawing it from inside that view makes three.js look every shader up again. */
export function reflectWater(water, renderer, scene, camera) {
  if (!water?.userData.reflect || turn++ % 2) return;
  _view.setFromProjectionMatrix(_clip.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
  if (_view.intersectsObject(water)) water.userData.reflect(renderer, scene, camera);
}

export function updateWater(water, dt, state) {
  const u = water?.material.uniforms;
  if (!u?.time) return;
  u.time.value += dt * 0.6;
  u.sunDirection.value.copy(state.sunDir);
  u.sunColor.value.copy(state.sunColor).multiplyScalar(Math.min(1, state.sunIntensity));
}
