import * as THREE from "three";
import { EffectComposer } from "three/addons/postprocessing/EffectComposer.js";
import { UnrealBloomPass } from "three/addons/postprocessing/UnrealBloomPass.js";
import { OutputPass } from "three/addons/postprocessing/OutputPass.js";
import { ScenePass, MotionBlurPass } from "./effects.js";

const LOOK = {
  low: null,
  medium: { ssr: false, samples: 0, blur: true },
  high: { ssr: true, samples: 4, blur: true },
  ultra: { ssr: true, samples: 4, blur: true },
};

/** Returns null for the low preset, which draws straight to the screen. */
export function createPost(renderer, scene, camera, presetName, { motionBlur = true } = {}) {
  const look = presetName in LOOK ? LOOK[presetName] : LOOK.high;
  if (!look) return null;
  const composer = new EffectComposer(renderer);
  const scenePass = new ScenePass(scene, camera, look);
  composer.addPass(scenePass);
  if (look.blur && motionBlur) {
    composer.motionBlur = new MotionBlurPass(scenePass, camera);
    composer.addPass(composer.motionBlur);
  }
  composer.bloom = new UnrealBloomPass(new THREE.Vector2(window.innerWidth, window.innerHeight), 0.25, 0.45, 0.92);
  composer.addPass(composer.bloom);
  composer.addPass(new OutputPass());
  return composer;
}

export function disposePost(composer) {
  if (!composer) return;
  for (const pass of composer.passes) pass.dispose?.();
  composer.dispose();
}
