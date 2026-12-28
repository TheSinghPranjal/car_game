import * as THREE from "three";
import { EffectComposer } from "three/addons/postprocessing/EffectComposer.js";
import { UnrealBloomPass } from "three/addons/postprocessing/UnrealBloomPass.js";
import { ScenePass, MotionBlurPass } from "./effects.js";
import { VolumetricPass } from "./volumetric.js";
import { GradePass } from "./grade.js";
import { RoadMirror } from "./reflection.js";

const LOOK = {
  low: null,
  medium: { ssr: false, samples: 0, blur: true },
  high: { ssr: true, samples: 4, blur: true, shafts: 12, mirror: 0.4 },
  ultra: { ssr: true, samples: 4, blur: true, shafts: 20, mirror: 0.6 },
};

/** Returns null for the low preset, which draws straight to the screen. */
export function createPost(renderer, scene, camera, presetName, { lighting, headlight, motionBlur = true }) {
  const look = presetName in LOOK ? LOOK[presetName] : LOOK.high;
  if (!look) return null;
  const composer = new EffectComposer(renderer);
  const scenePass = new ScenePass(scene, camera, look);
  composer.addPass(scenePass);
  if (look.blur && motionBlur) {
    composer.motionBlur = new MotionBlurPass(scenePass, camera);
    composer.addPass(composer.motionBlur);
  }
  if (look.shafts) {
    composer.shafts = new VolumetricPass(scenePass, camera, lighting, headlight, look.shafts);
    composer.addPass(composer.shafts);
  }
  if (look.mirror) composer.mirror = new RoadMirror(renderer, scene, camera, look.mirror);
  composer.bloom = new UnrealBloomPass(new THREE.Vector2(window.innerWidth, window.innerHeight), 0.25, 0.55, 1);
  composer.addPass(composer.bloom);
  composer.addPass(new GradePass(lighting));
  return composer;
}

export function disposePost(composer) {
  if (!composer) return;
  for (const pass of composer.passes) pass.dispose?.();
  composer.mirror?.dispose();
  composer.dispose();
}
