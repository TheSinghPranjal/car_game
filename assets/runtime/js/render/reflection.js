import * as THREE from "three";

/** Things the mirror camera draws are also on this layer. Lights must be too, or every shader would change between the two views. */
const MIRROR_LAYER = 1;

const shared = {
  mirrorMap: { value: null },
  mirrorMatrix: { value: new THREE.Matrix4() },
  mirrorPlane: { value: new THREE.Vector4(0, 1, 0, 0) },
  mirrorOn: { value: 0 },
  roadWet: { value: 0 },
  daylight: { value: 0 },
};

/** Anything smaller than this (metres) is lost in a wet road's blur. */
const TOO_SMALL = 0.7;
/** How far away a building or tree still shows in the road. */
const MIRROR_RANGE = 130;

/** Adds everything under `root` to the mirror view, except small parts and objects marked `noMirror`. */
export function showInMirror(root) {
  root.traverse((o) => {
    if (o.userData.noMirror) return;
    if (o.geometry && !o.material.isMeshBasicMaterial) {
      if (!o.geometry.boundingSphere) o.geometry.computeBoundingSphere();
      if (o.geometry.boundingSphere.radius < TOO_SMALL) return;
    }
    o.layers.enable(MIRROR_LAYER);
  });
}

/** wet: 0 is a dry road, 1 is standing water. daylight: 1 by day, 0 at night. */
export function setRoadWetness(wet, daylight = 0) {
  shared.roadWet.value = wet;
  shared.daylight.value = daylight;
}

/** soak: how much water this surface holds next to the road, 0 to 1. Teaches a flat material to darken, smooth out and collect puddles when wet, and to show the mirror view in them. */
export function installWetRoad(material, soak = 1) {
  material.userData.soak = soak;
  material.onBeforeCompile = function onBeforeCompileWetRoad(shader, renderer) {
    THREE.MeshStandardMaterial.prototype.onBeforeCompile.call(this, shader, renderer);
    Object.assign(shader.uniforms, shared, { soak: { value: this.userData.soak } });
    shader.fragmentShader = shader.fragmentShader
      .replace(
        "#include <common>",
        `#include <common>
        uniform sampler2D mirrorMap; uniform mat4 mirrorMatrix; uniform vec4 mirrorPlane; uniform float mirrorOn; uniform float roadWet; uniform float soak; uniform float daylight;
        float wetHash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
        float wetNoise(vec2 p){
          vec2 i = floor(p); vec2 f = fract(p); f = f * f * (3.0 - 2.0 * f);
          return mix(mix(wetHash(i), wetHash(i + vec2(1.0, 0.0)), f.x), mix(wetHash(i + vec2(0.0, 1.0)), wetHash(i + vec2(1.0)), f.x), f.y);
        }`,
      )
      .replace(
        "#include <roughnessmap_fragment>",
        `#include <roughnessmap_fragment>
        float puddle = 0.0;
        float film = 0.0;
        float mirrored = 0.0;
        float wet = roadWet * soak;
        if (wet > 0.0) {
          float pool = wetNoise(vGiPos.xz * 0.16) * 0.65 + wetNoise(vGiPos.xz * 0.53) * 0.35;
          puddle = smoothstep(0.66 - wet * 0.18, 0.75 - wet * 0.12, pool) * wet;
          film = wet * 0.6 + puddle * 0.4;
          roughnessFactor = mix(roughnessFactor, mix(0.32, 0.05, puddle), film);
          diffuseColor.rgb *= 1.0 - 0.42 * film;
        }`,
      )
      .replace(
        "#include <normal_fragment_maps>",
        `#include <normal_fragment_maps>
        normal = normalize(mix(normal, nonPerturbedNormal, puddle * 0.94));`,
      )
      .replace(
        "#include <opaque_fragment>",
        `if (mirrorOn > 0.0) {
          // The mirror is one flat plane under the car, so fade it out where the road climbs away from it.
          mirrored = mirrorOn * smoothstep(1.1, 0.25, abs(dot(vec4(vGiPos, 1.0), mirrorPlane)));
          vec4 at = mirrorMatrix * vec4(vGiPos, 1.0);
          vec2 uv = at.xy / at.w + (normal.xy - nonPerturbedNormal.xy) * vec2(0.05, 0.1);
          // Rough wet asphalt smears reflections up and down the screen; still water keeps them sharp.
          float blur = mix(2.6, 0.4, puddle);
          float reach = mix(0.03, 0.002, puddle);
          vec3 seen = textureLod(mirrorMap, uv, blur).rgb * 0.4
            + textureLod(mirrorMap, uv + vec2(0.0, reach), blur).rgb * 0.3
            + textureLod(mirrorMap, uv - vec2(0.0, reach), blur).rgb * 0.3;
          float grazing = 1.0 - max(dot(normal, normalize(vViewPosition)), 0.0);
          float shine = (0.07 + 0.93 * pow(grazing, 3.4)) * film;
          outgoingLight = mix(outgoingLight, min(seen, vec3(6.0)), clamp(shine * mirrored, 0.0, 0.88));
        }
        // A clear sky would paint wet asphalt bright blue; by day it should read as silver.
        outgoingLight = mix(outgoingLight, vec3(dot(outgoingLight, vec3(0.2126, 0.7152, 0.0722))), film * daylight * 0.75);
        #include <opaque_fragment>`,
      )
      // Where the mirror already shows, screen space reflections would only double it.
      .replace("gl_FragColor.a = 1.0 - ssrMask;", "gl_FragColor.a = 1.0 - max(ssrMask, film * 0.5) * (1.0 - mirrored);");
  };
  return material;
}

const _n = new THREE.Vector3();
const _p = new THREE.Vector3();
const _eye = new THREE.Vector3();
const _look = new THREE.Vector3();
const _rot = new THREE.Matrix4();
const _plane = new THREE.Plane();
const _clip = new THREE.Vector4();
const _q = new THREE.Vector4();

/** Draws the world as seen from under the road, once per frame, while the road is wet enough to show it. */
export class RoadMirror {
  constructor(renderer, scene, camera, scale) {
    this.renderer = renderer;
    this.scene = scene;
    this.source = camera;
    this.scale = scale;
    this.enabled = true;
    /** Draw even when dry, to get the shaders ready. */
    this.force = false;
    this.camera = new THREE.PerspectiveCamera();
    this.camera.layers.set(MIRROR_LAYER);
    this.target = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter });
    shared.mirrorMap.value = this.target.texture;
    this._size = new THREE.Vector2();
    this.fixed = [];
  }

  /** Lists the parts of the world that never move, so distant ones can be left out of the view. */
  track(root) {
    this.fixed = [];
    root.updateMatrixWorld(true);
    root.traverse((o) => {
      if (!o.geometry || !o.layers.isEnabled(MIRROR_LAYER)) return;
      if (!o.geometry.boundingSphere) o.geometry.computeBoundingSphere();
      const ball = (o.isInstancedMesh ? o.boundingSphere : o.geometry.boundingSphere).clone().applyMatrix4(o.matrixWorld);
      this.fixed.push({ o, ball });
    });
  }

  /** point and slope: where the road is under the car, and its rise per metre along (tx, tz). */
  render(point, tx, tz, slope) {
    const on = this.enabled && (this.force || shared.roadWet.value > 0.04);
    shared.mirrorOn.value = on ? 1 : 0;
    if (!on) return;
    const { renderer, camera, source, target } = this;
    renderer.getDrawingBufferSize(this._size).multiplyScalar(this.scale).floor();
    target.setSize(Math.max(4, this._size.x), Math.max(4, this._size.y));

    _n.set(-slope * tx, 1, -slope * tz).normalize();
    _p.set(point.x, point.y, point.z);
    shared.mirrorPlane.value.set(_n.x, _n.y, _n.z, -_n.dot(_p));
    _eye.setFromMatrixPosition(source.matrixWorld);
    _rot.extractRotation(source.matrixWorld);
    _look.set(0, 0, -1).applyMatrix4(_rot).add(_eye);
    for (const { o, ball } of this.fixed) {
      if (ball.distanceToPoint(_eye) < MIRROR_RANGE) o.layers.enable(MIRROR_LAYER);
      else o.layers.disable(MIRROR_LAYER);
    }
    const flip = (v) => v.addScaledVector(_n, -2 * (v.dot(_n) - _p.dot(_n)));
    camera.position.copy(flip(_eye));
    camera.up.set(0, 1, 0).applyMatrix4(_rot).reflect(_n);
    camera.lookAt(flip(_look));
    camera.near = source.near;
    camera.far = source.far;
    camera.updateMatrixWorld();
    camera.projectionMatrix.copy(source.projectionMatrix);
    shared.mirrorMatrix.value.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1).multiply(camera.projectionMatrix).multiply(camera.matrixWorldInverse);

    // Tilt the near plane onto the road so nothing below it is drawn (Lengyel, oblique near-plane clipping).
    _plane.setFromNormalAndCoplanarPoint(_n, _p).applyMatrix4(camera.matrixWorldInverse);
    _clip.set(_plane.normal.x, _plane.normal.y, _plane.normal.z, _plane.constant);
    const e = camera.projectionMatrix.elements;
    _q.set((Math.sign(_clip.x) + e[8]) / e[0], (Math.sign(_clip.y) + e[9]) / e[5], -1, (1 + e[10]) / e[14]);
    _clip.multiplyScalar(2 / _clip.dot(_q));
    e[2] = _clip.x;
    e[6] = _clip.y;
    e[10] = _clip.z + 1;
    e[14] = _clip.w;
    camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();

    const shadows = renderer.shadowMap.autoUpdate;
    renderer.shadowMap.autoUpdate = false;
    // A target cannot be read while it is drawn; no road is in this view, but the uniform is shared.
    shared.mirrorOn.value = 0;
    renderer.setRenderTarget(target);
    renderer.clear();
    renderer.render(this.scene, camera);
    renderer.setRenderTarget(null);
    renderer.shadowMap.autoUpdate = shadows;
    shared.mirrorOn.value = 1;
  }

  dispose() {
    shared.mirrorOn.value = 0;
    shared.mirrorMap.value = null;
    this.target.dispose();
  }
}
