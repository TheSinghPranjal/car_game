import * as THREE from "three";

const colorCache = new Map();
function rgb(hex) {
  if (!colorCache.has(hex)) colorCache.set(hex, new THREE.Color(hex));
  return colorCache.get(hex);
}

/**
 * Smoke, dust, spray and nitro: soft round puffs that grow and fade, each with its own colour.
 * An object pool: every puff exists from the start, `burst` reuses the oldest, and nothing is
 * allocated while driving. With no puff in the air it neither uploads nor draws.
 */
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

  dispose() {
    this.points.geometry.dispose();
    this.points.material.dispose();
  }

  burst(x, y, z, n, hex = "#dddddd") {
    const c = rgb(hex);
    const { positions, colors, vel } = this;
    for (let i = 0; i < n; i++) {
      const id = this.idx;
      this.idx = (id + 1) % this.count;
      const k = id * 3;
      positions[k] = x + (Math.random() - 0.5) * 1.2;
      positions[k + 1] = y;
      positions[k + 2] = z + (Math.random() - 0.5) * 1.2;
      colors[k] = c.r;
      colors[k + 1] = c.g;
      colors[k + 2] = c.b;
      vel[k] = (Math.random() - 0.5) * 2;
      vel[k + 1] = 0.3 + Math.random() * 1.2;
      vel[k + 2] = (Math.random() - 0.5) * 2;
      this.life[id] = 0.6 + Math.random() * 0.5;
      this.age[id] = 0;
    }
    this.fresh = true;
  }

  update(dt, light = 1) {
    this.points.material.uniforms.light.value = light;
    const { positions, vel, age, life } = this;
    let alive = 0;
    for (let i = 0; i < this.count; i++) {
      if (age[i] >= 1) continue;
      age[i] = Math.min(1, age[i] + dt / life[i]);
      if (age[i] < 1) alive += 1;
      const k = i * 3;
      positions[k] += vel[k] * dt;
      positions[k + 1] += vel[k + 1] * dt;
      positions[k + 2] += vel[k + 2] * dt;
    }
    this.alive = alive;
    this.points.visible = alive > 0;
    if (!alive) return;
    const { position, color, age: ages } = this.points.geometry.attributes;
    position.needsUpdate = ages.needsUpdate = true;
    if (this.fresh) color.needsUpdate = true;
    this.fresh = false;
  }
}
