import * as THREE from "three";
import { Pass, FullScreenQuad } from "three/addons/postprocessing/Pass.js";
import { VERT } from "./effects.js";

/** The last step: film tone mapping, then a colour grade that follows the clock, with a vignette, fringing and grain. */
export class GradePass extends Pass {
  constructor(lighting) {
    super();
    this.lighting = lighting;
    this.material = new THREE.ShaderMaterial({
      depthTest: false,
      depthWrite: false,
      uniforms: {
        tColor: { value: null }, shade: { value: new THREE.Color() }, light: { value: new THREE.Color() },
        contrast: { value: 1 }, saturation: { value: 1 }, seed: { value: 0 },
      },
      vertexShader: VERT,
      fragmentShader: `
        varying vec2 vUv; uniform sampler2D tColor; uniform vec3 shade; uniform vec3 light;
        uniform float contrast; uniform float saturation; uniform float seed;
        void main(){
          vec2 off = vUv - 0.5;
          float edge = dot(off, off);
          vec2 fringe = off * edge * 0.006;
          gl_FragColor = vec4(texture2D(tColor, vUv - fringe).r, texture2D(tColor, vUv).g, texture2D(tColor, vUv + fringe).b, 1.0);
          #include <tonemapping_fragment>
          vec3 c = pow(clamp(gl_FragColor.rgb, 0.0, 1.0), vec3(1.0 / 2.2));
          // S-curve about mid grey, then cool or warm the shadows and highlights separately.
          c = mix(c, c * c * (3.0 - 2.0 * c), contrast);
          float luma = dot(c, vec3(0.2126, 0.7152, 0.0722));
          c = mix(vec3(luma), c, saturation);
          c *= mix(shade, light, smoothstep(0.1, 0.75, luma));
          c *= 1.0 - smoothstep(0.14, 0.6, edge) * 0.42;
          float grain = fract(sin(dot(gl_FragCoord.xy + seed, vec2(12.9898, 78.233))) * 43758.5453) - 0.5;
          c += grain * 0.022 * (1.0 - luma * 0.7);
          gl_FragColor = vec4(pow(clamp(c, 0.0, 1.0), vec3(2.2)), 1.0);
          #include <colorspace_fragment>
        }`,
    });
    this.quad = new FullScreenQuad(this.material);
  }

  render(renderer, writeBuffer, readBuffer) {
    const u = this.material.uniforms;
    const s = this.lighting.state;
    u.tColor.value = readBuffer.texture;
    u.shade.value.copy(s.gradeShade);
    u.light.value.copy(s.gradeLight);
    u.contrast.value = s.contrast;
    u.saturation.value = s.saturation;
    u.seed.value = (u.seed.value + 17.13) % 251;
    renderer.setRenderTarget(this.renderToScreen ? null : writeBuffer);
    this.quad.render(renderer);
  }

  dispose() {
    this.material.dispose();
    this.quad.dispose();
  }
}
