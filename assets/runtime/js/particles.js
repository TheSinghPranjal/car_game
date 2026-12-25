import * as THREE from "three";

const colorCache = new Map();
function rgb(hex) {
  if (!colorCache.has(hex)) colorCache.set(hex, new THREE.Color(hex));
  return colorCache.get(hex);
}

/** Smoke, dust, spray and nitro: soft round puffs that grow and fade, each with its own colour. */
export class ParticlePool {
  constructor(scene, count) {
    this.count = count;
    this.idx = 0;
    this.life = new Float32Array(count);
    this.positions = new Float32Array(count * 3).fill(-999);
    this.colors = new Float32Array(count * 3);
    this.age = new Float32Array(count).fill(1);
    this.vel = new Float32Array(count * 3);
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(this.positions, 3));
    geo.setAttribute("color", new THREE.BufferAttribute(this.colors, 3));
    geo.setAttribute("age", new THREE.BufferAttribute(this.age, 1));
    this.points = new THREE.Points(
      geo,
      new THREE.ShaderMaterial({
        uniforms: { light: { value: 1 } },
        vertexShader: `
          attribute vec3 color; attribute float age;
          varying vec3 vColor; varying float vAge;
          void main() {
            vColor = color; vAge = age;
            vec4 mv = modelViewMatrix * vec4(position, 1.0);
            gl_Position = projectionMatrix * mv;
            gl_PointSize = min(160.0, (0.35 + age * 1.3) * 420.0 / max(1.0, -mv.z));
          }`,
        fragmentShader: `
          uniform float light; varying vec3 vColor; varying float vAge;
          void main() {
            float d = length(gl_PointCoord - 0.5) * 2.0;
            float a = smoothstep(1.0, 0.1, d) * (1.0 - vAge) * 0.38;
            if (a < 0.004) discard;
            gl_FragColor = vec4(vColor * light, a);
            #include <tonemapping_fragment>
            #include <colorspace_fragment>
          }`,
        transparent: true,
        depthWrite: false,
      }),
    );
    this.points.frustumCulled = false;
    scene.add(this.points);
  }

  burst(x, y, z, n, hex = "#dddddd") {
    const c = rgb(hex);
    for (let i = 0; i < n; i++) {
      const id = this.idx++ % this.count;
      this.positions.set([x + (Math.random() - 0.5) * 1.2, y, z + (Math.random() - 0.5) * 1.2], id * 3);
      this.colors.set([c.r, c.g, c.b], id * 3);
      this.vel.set([(Math.random() - 0.5) * 2, 0.3 + Math.random() * 1.2, (Math.random() - 0.5) * 2], id * 3);
      this.life[id] = 0.6 + Math.random() * 0.5;
      this.age[id] = 0;
    }
  }

  update(dt, light = 1) {
    this.points.material.uniforms.light.value = light;
    for (let i = 0; i < this.count; i++) {
      if (this.age[i] >= 1) continue;
      this.age[i] = Math.min(1, this.age[i] + dt / this.life[i]);
      for (let k = 0; k < 3; k++) this.positions[i * 3 + k] += this.vel[i * 3 + k] * dt;
    }
    for (const a of ["position", "color", "age"]) this.points.geometry.attributes[a].needsUpdate = true;
  }
}
