import * as THREE from "three";
import { Pass, FullScreenQuad } from "three/addons/postprocessing/Pass.js";

export const VERT = "varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 1.0, 1.0); }";

export const VIEW_POS = `
  uniform sampler2D tDepth; uniform mat4 invProj;
  vec3 viewPos(vec2 uv){
    vec4 p = invProj * vec4(vec3(uv, texture2D(tDepth, uv).r) * 2.0 - 1.0, 1.0);
    return p.xyz / p.w;
  }`;

/**
 * Renders the scene to an HDR target, then adds screen space reflections.
 * Materials write (1 - reflectivity) to alpha, so only roads, glass, ice and car
 * paint are traced. Rays that leave the screen keep the material's own reflection.
 */
export class ScenePass extends Pass {
  constructor(scene, camera, { ssr = true, samples = 4 } = {}) {
    super();
    this.scene = scene;
    this.camera = camera;
    this.target = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples, depthTexture: new THREE.DepthTexture(1, 1, THREE.UnsignedIntType) });
    this.material = new THREE.ShaderMaterial({
      depthTest: false,
      depthWrite: false,
      defines: ssr ? { SSR: 1 } : {},
      uniforms: { tColor: { value: this.target.texture }, tDepth: { value: this.target.depthTexture }, proj: { value: new THREE.Matrix4() }, invProj: { value: new THREE.Matrix4() }, texel: { value: new THREE.Vector2() } },
      vertexShader: VERT,
      fragmentShader: `
        varying vec2 vUv; uniform sampler2D tColor; uniform mat4 proj; uniform vec2 texel;
        ${VIEW_POS}
        vec3 project(vec3 p){ vec4 c = proj * vec4(p, 1.0); return c.xyz / c.w * 0.5 + 0.5; }
        void main(){
          vec4 color = texture2D(tColor, vUv);
          vec3 result = color.rgb;
          #ifdef SSR
          float mask = 1.0 - color.a;
          if (mask > 0.03 && texture2D(tDepth, vUv).r < 1.0) {
            vec3 P = viewPos(vUv);
            vec3 r = viewPos(vUv + vec2(texel.x, 0.0)) - P;
            vec3 l = P - viewPos(vUv - vec2(texel.x, 0.0));
            vec3 u = viewPos(vUv + vec2(0.0, texel.y)) - P;
            vec3 d = P - viewPos(vUv - vec2(0.0, texel.y));
            vec3 N = normalize(cross(abs(r.z) < abs(l.z) ? r : l, abs(u.z) < abs(d.z) ? u : d));
            vec3 V = normalize(P);
            if (dot(N, V) > 0.0) N = -N;
            vec3 R = reflect(V, N);
            float fresnel = 0.12 + 0.88 * pow(1.0 - max(dot(-V, N), 0.0), 4.0);
            float weight = mask * fresnel * smoothstep(110.0, 50.0, -P.z);
            if (weight > 0.01) {
              float jitter = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
              float t = 0.25 + 0.2 * jitter;
              float last = 0.0;
              for (int i = 0; i < 30; i++) {
                vec3 q = P + N * 0.04 + R * t;
                if (q.z > -0.2) break;
                vec3 s = project(q);
                if (s.x < 0.0 || s.x > 1.0 || s.y < 0.0 || s.y > 1.0) break;
                float gap = viewPos(s.xy).z - q.z;
                if (gap > 0.0 && gap < 0.5 + t * 0.18) {
                  float a = last, b = t;
                  for (int k = 0; k < 5; k++) {
                    float m = (a + b) * 0.5;
                    vec3 qm = P + N * 0.04 + R * m;
                    if (viewPos(project(qm).xy).z > qm.z) b = m; else a = m;
                  }
                  vec2 h = project(P + N * 0.04 + R * b).xy;
                  vec2 edge = smoothstep(vec2(0.0), vec2(0.1), h) * smoothstep(vec2(0.0), vec2(0.1), 1.0 - h);
                  result = mix(result, min(texture2D(tColor, h).rgb, vec3(5.0)), clamp(weight * edge.x * edge.y, 0.0, 0.9));
                  break;
                }
                last = t;
                t = t * 1.2 + 0.12;
              }
            }
          }
          #endif
          gl_FragColor = vec4(result, 1.0);
        }`,
    });
    this.quad = new FullScreenQuad(this.material);
  }

  setSize(w, h) {
    this.target.setSize(w, h);
    this.material.uniforms.texel.value.set(1 / w, 1 / h);
  }

  render(renderer, writeBuffer) {
    renderer.setRenderTarget(this.target);
    renderer.clear();
    renderer.render(this.scene, this.camera);
    this.material.uniforms.proj.value.copy(this.camera.projectionMatrix);
    this.material.uniforms.invProj.value.copy(this.camera.projectionMatrixInverse);
    renderer.setRenderTarget(this.renderToScreen ? null : writeBuffer);
    this.quad.render(renderer);
  }

  dispose() {
    this.target.depthTexture.dispose();
    this.target.dispose();
    this.material.dispose();
    this.quad.dispose();
  }
}

const MAX_MOVERS = 5;

/**
 * Per-pixel motion blur from depth reprojection. `track` registers moving cars as
 * boxes with their own motion, so the car you follow stays sharp while the road streaks.
 */
export class MotionBlurPass extends Pass {
  constructor(scenePass, camera) {
    super();
    this.camera = camera;
    this.prevViewProj = new THREE.Matrix4();
    this.viewProj = new THREE.Matrix4();
    this.previous = new Map();
    this.movers = [];
    this.fresh = true;
    this.dt = 1 / 60;
    const mats = () => Array.from({ length: MAX_MOVERS }, () => new THREE.Matrix4());
    this.material = new THREE.ShaderMaterial({
      depthTest: false,
      depthWrite: false,
      uniforms: {
        tColor: { value: null }, tDepth: { value: scenePass.target.depthTexture }, invProj: { value: new THREE.Matrix4() },
        invViewProj: { value: new THREE.Matrix4() }, prevViewProj: { value: this.prevViewProj }, amount: { value: 0 },
        count: { value: 0 }, toLocal: { value: mats() }, toPrev: { value: mats() },
      },
      vertexShader: VERT,
      fragmentShader: `
        varying vec2 vUv; uniform sampler2D tColor; uniform mat4 invViewProj; uniform mat4 prevViewProj; uniform float amount;
        uniform int count; uniform mat4 toLocal[${MAX_MOVERS}]; uniform mat4 toPrev[${MAX_MOVERS}];
        ${VIEW_POS}
        void main(){
          vec4 base = texture2D(tColor, vUv);
          float depth = texture2D(tDepth, vUv).r;
          vec4 w = invViewProj * vec4(vec3(vUv, depth) * 2.0 - 1.0, 1.0);
          w /= w.w;
          vec4 prev = prevViewProj * w;
          for (int i = 0; i < ${MAX_MOVERS}; i++) {
            if (i >= count) break;
            vec3 l = (toLocal[i] * w).xyz;
            if (abs(l.x) < 1.25 && abs(l.z) < 2.7 && l.y > 0.04 && l.y < 2.0) { prev = toPrev[i] * w; break; }
          }
          if (prev.w <= 0.0) { gl_FragColor = base; return; }
          vec2 vel = (vUv - (prev.xy / prev.w * 0.5 + 0.5)) * amount;
          float len = length(vel);
          if (len < 0.0008) { gl_FragColor = base; return; }
          vel *= min(1.0, 0.045 / len);
          float z = viewPos(vUv).z;
          float jitter = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) - 0.5;
          vec3 sum = base.rgb; float total = 1.0;
          for (int i = 0; i < 9; i++) {
            vec2 uv = vUv + vel * ((float(i) + jitter) / 8.0 - 0.5);
            if (uv.x < 0.0 || uv.x > 1.0 || uv.y < 0.0 || uv.y > 1.0) continue;
            // Skip anything clearly in front, or the car would smear into the road behind it.
            float k = step(viewPos(uv).z, z + 1.0 - z * 0.06);
            sum += texture2D(tColor, uv).rgb * k; total += k;
          }
          gl_FragColor = vec4(sum / total, 1.0);
        }`,
    });
    this.quad = new FullScreenQuad(this.material);
  }

  /** Call once per frame before rendering. `reset` drops history after a teleport. */
  track(meshes, dt, reset = false) {
    this.movers = meshes.slice(0, MAX_MOVERS);
    this.dt = dt;
    if (reset) this.fresh = true;
  }

  render(renderer, writeBuffer, readBuffer) {
    const u = this.material.uniforms;
    this.viewProj.multiplyMatrices(this.camera.projectionMatrix, this.camera.matrixWorldInverse);
    if (this.fresh) {
      this.prevViewProj.copy(this.viewProj);
      this.previous.clear();
      this.fresh = false;
    }
    u.tColor.value = readBuffer.texture;
    u.invProj.value.copy(this.camera.projectionMatrixInverse);
    u.invViewProj.value.copy(this.viewProj).invert();
    // Half-frame shutter, normalised so the streak length does not depend on frame rate.
    u.amount.value = this.dt > 0 ? Math.min(1.2, (0.5 / 60) / this.dt) : 0;
    u.count.value = this.movers.length;
    const next = new Map();
    this.movers.forEach((mesh, i) => {
      const inv = u.toLocal.value[i].copy(mesh.matrixWorld).invert();
      const before = this.previous.get(mesh) || mesh.matrixWorld;
      u.toPrev.value[i].multiplyMatrices(this.prevViewProj, before).multiply(inv);
      next.set(mesh, mesh.matrixWorld.clone());
    });
    renderer.setRenderTarget(this.renderToScreen ? null : writeBuffer);
    this.quad.render(renderer);
    this.previous = next;
    this.prevViewProj.copy(this.viewProj);
  }

  dispose() {
    this.material.dispose();
    this.quad.dispose();
  }
}
