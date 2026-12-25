import * as THREE from "three";
import { EffectComposer } from "three/addons/postprocessing/EffectComposer.js";
import { RenderPass } from "three/addons/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "three/addons/postprocessing/UnrealBloomPass.js";
import { SSAOPass } from "three/addons/postprocessing/SSAOPass.js";
import { OutputPass } from "three/addons/postprocessing/OutputPass.js";

export function createPost(renderer, scene, camera, presetName, lanternStrength) {
  const composer = new EffectComposer(renderer);
  composer.addPass(new RenderPass(scene, camera));
  if (presetName === "ultra") {
    const ssao = new SSAOPass(scene, camera, Math.floor(window.innerWidth * 0.6), Math.floor(window.innerHeight * 0.6));
    ssao.kernelRadius = 6;
    ssao.minDistance = 0.002;
    ssao.maxDistance = 0.1;
    composer.addPass(ssao);
  }
  const bloom = new UnrealBloomPass(
    new THREE.Vector2(window.innerWidth, window.innerHeight),
    0.22 + lanternStrength * 0.28,
    0.4,
    0.88,
  );
  composer.addPass(bloom);
  composer.addPass(new OutputPass());
  return composer;
}

export function resizePost(composer, width, height) {
  composer?.setSize(width, height);
}
