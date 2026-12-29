import * as THREE from "three";
import { Pass, FullScreenQuad } from "three/addons/postprocessing/Pass.js";
import { VERT, VIEW_POS } from "./effects.js";

const MAX_LAMPS = 12;

/**
 * Light you can see in the air. Rays are marched at half resolution through the sun's
 * shadow map, so buildings and trees cut real shafts, and through the headlight cone.
 * Thin mist lies on the ground from dusk to morning.
 * Street lamps use the exact integral for a point light, so they cost no steps.
 */
export class VolumetricPass extends Pass {
  constructor(scenePass, camera, lighting, headlight, steps) {
    super();
    this.needsSwap = false;
    this.camera = camera;
    this.lighting = lighting;
    this.headlight = headlight;
    this.target = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, depthBuffer: false });
    const tDepth = { value: scenePass.target.depthTexture };
    const invProj = { value: new THREE.Matrix4() };
    this.march = new THREE.ShaderMaterial({
      depthTest: false,
      depthWrite: false,
      defines: { STEPS: steps, MAX_LAMPS },
      uniforms: {
        tDepth, invProj, tShadow: { value: null }, hasShadow: { value: 0 }, shadowMatrix: { value: new THREE.Matrix4() },
        camWorld: { value: new THREE.Matrix4() }, sunDir: { value: new THREE.Vector3() }, sunLight: { value: new THREE.Color() },
        lampCount: { value: 0 }, lamps: { value: Array.from({ length: MAX_LAMPS }, () => new THREE.Vector4()) },
        lampLight: { value: new THREE.Color(1, 0.72, 0.42) },
        headPos: { value: new THREE.Vector3() }, headDir: { value: new THREE.Vector3(0, 0, 1) }, headPower: { value: 0 },
        mist: { value: new THREE.Color() }, mistFloor: { value: 0 }, drift: { value: 0 },
      },
      vertexShader: VERT,
      fragmentShader: `
        #include <packing>
        varying vec2 vUv;
        uniform sampler2D tShadow; uniform float hasShadow; uniform mat4 shadowMatrix; uniform mat4 camWorld;
        uniform vec3 sunDir; uniform vec3 sunLight; uniform vec3 lampLight; uniform vec4 lamps[MAX_LAMPS]; uniform int lampCount;
        uniform vec3 headPos; uniform vec3 headDir; uniform float headPower;
        uniform vec3 mist; uniform float mistFloor; uniform float drift;
        float curl(vec2 p){ return 0.5 + 0.25 * (sin(p.x + 1.7 * sin(p.y * 0.7 + drift)) + sin(p.y * 1.3 - drift * 0.8 + 1.4 * sin(p.x * 0.6))); }
        ${VIEW_POS}
        void main(){
          vec3 P = viewPos(vUv);
          float dist = length(P);
          vec3 origin = camWorld[3].xyz;
          vec3 ray = normalize(mat3(camWorld) * P);
          float end = min(dist, 80.0);
          float jitter = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
          float sun = 0.0;
          float beam = 0.0;
          float haze = 0.0;
          for (int i = 0; i < STEPS; i++) {
            // Steps bunch up near the camera, where shafts and beams show most detail.
            float a = float(i) / float(STEPS);
            float b = float(i + 1) / float(STEPS);
            float t = end * pow(a + jitter / float(STEPS), 1.6);
            float width = end * (pow(b, 1.6) - pow(a, 1.6));
            vec3 p = origin + ray * t;
            float lit = 1.0;
            if (hasShadow > 0.0) {
              vec4 s = shadowMatrix * vec4(p, 1.0);
              s.xyz /= s.w;
              if (s.x > 0.0 && s.x < 1.0 && s.y > 0.0 && s.y < 1.0 && s.z < 1.0) lit = step(s.z - 0.002, unpackRGBAToDepth(texture2D(tShadow, s.xy)));
            }
            sun += lit * width * exp(-t * 0.012);
            haze += width * exp(-max(p.y - mistFloor, 0.0) * 0.75) * (0.25 + curl(p.xz * 0.11));
            vec3 q = p - headPos;
            float ahead = dot(q, headDir);
            if (headPower > 0.0 && ahead > 0.0 && ahead < 32.0) {
              float off = length(q - headDir * ahead) / (0.35 + ahead * 0.3);
              beam += width * smoothstep(1.0, 0.1, off) / (1.0 + ahead * ahead * 0.05) * smoothstep(32.0, 16.0, ahead);
            }
          }
          float c = dot(ray, sunDir);
          // Haze scatters mostly forwards, so shafts are strongest looking towards the light.
          float phase = 0.03 + 0.05 / pow(1.3 - 1.1 * c, 1.5);
          vec3 light = sunLight * sun * phase * 0.022 + vec3(1.0, 0.94, 0.82) * beam * headPower + mist * (1.0 - exp(-haze * 0.035));
          for (int i = 0; i < MAX_LAMPS; i++) {
            if (i >= lampCount) break;
            vec3 v = origin - lamps[i].xyz;
            float along = dot(ray, v);
            float s = 1.0 / sqrt(max(dot(v, v) - along * along, 0.0) + 0.12);
            float glow = s * (atan((dist + along) * s) - atan(along * s));
            // Lamps are shaded from above: keep the cone below each one.
            vec3 near = ray * clamp(-along, 0.0, dist) + v;
            float cone = smoothstep(1.15, 0.35, length(near.xz) / (0.6 - min(near.y, 0.0) * 0.75)) * smoothstep(0.35, -0.15, near.y);
            light += lampLight * glow * cone * lamps[i].w;
          }
          // Never let glare hide the road, however low the sun.
          gl_FragColor = vec4(light / (1.0 + max(light.r, max(light.g, light.b)) * 1.6), 1.0);
        }`,
    });
    this.add = new THREE.ShaderMaterial({
      depthTest: false,
      depthWrite: false,
      transparent: true,
      blending: THREE.AdditiveBlending,
      uniforms: { tLight: { value: this.target.texture }, tDepth, invProj, texel: { value: new THREE.Vector2() } },
      vertexShader: VERT,
      fragmentShader: `
        varying vec2 vUv; uniform sampler2D tLight; uniform vec2 texel;
        ${VIEW_POS}
        void main(){
          float z = viewPos(vUv).z;
          vec3 sum = vec3(0.0); float total = 0.0001;
          for (int x = -1; x <= 1; x++) for (int y = -1; y <= 1; y++) {
            vec2 uv = vUv + vec2(float(x), float(y)) * texel * 1.5;
            // Weigh by depth so light in the background never bleeds over a near edge.
            float w = 1.0 / (0.05 + abs(viewPos(uv).z - z) / (1.0 - z * 0.1));
            sum += texture2D(tLight, uv).rgb * w; total += w;
          }
          gl_FragColor = vec4(sum / total, 1.0);
        }`,
    });
    this.quad = new FullScreenQuad(this.march);
  }

  setSize(w, h) {
    this.target.setSize(Math.ceil(w / 2), Math.ceil(h / 2));
    this.add.uniforms.texel.value.set(2 / w, 2 / h);
  }

  render(renderer, _writeBuffer, readBuffer) {
    const { sun, state, nearLamps } = this.lighting;
    const u = this.march.uniforms;
    u.invProj.value.copy(this.camera.projectionMatrixInverse);
    u.camWorld.value.copy(this.camera.matrixWorld);
    u.tShadow.value = sun.shadow.map?.texture || null;
    u.hasShadow.value = sun.castShadow && sun.shadow.map ? 1 : 0;
    u.shadowMatrix.value.copy(sun.shadow.matrix);
    u.sunDir.value.copy(state.sunDir);
    u.sunLight.value.copy(state.sunColor).multiplyScalar(state.sunIntensity * state.shafts);
    let n = 0;
    for (const { l, fade } of nearLamps) if (n < MAX_LAMPS && fade * state.glow > 0) u.lamps.value[n++].set(l.x, l.y, l.z, 0.105 * state.glow * fade);
    u.lampCount.value = n;
    u.headPos.value.copy(this.headlight.position);
    u.headDir.value.subVectors(this.headlight.target.position, this.headlight.position).normalize();
    u.headPower.value = 0.05 * state.glow;
    u.mist.value.copy(state.fog).multiplyScalar(state.mist);
    u.mistFloor.value = this.headlight.position.y - 0.8;
    u.drift.value = this.lighting.dome.material.uniforms.time.value * 0.35;

    this.quad.material = this.march;
    renderer.setRenderTarget(this.target);
    this.quad.render(renderer);
    const autoClear = renderer.autoClear;
    renderer.autoClear = false;
    this.quad.material = this.add;
    renderer.setRenderTarget(readBuffer);
    this.quad.render(renderer);
    renderer.autoClear = autoClear;
  }

  dispose() {
    this.target.dispose();
    this.march.dispose();
    this.add.dispose();
    this.quad.dispose();
  }
}
