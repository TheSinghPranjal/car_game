import * as THREE from "three";

export class ParticlePool {
  constructor(scene, count) {
    this.count = count;
    this.idx = 0;
    this.life = new Float32Array(count);
    const geo = new THREE.BufferGeometry();
    this.positions = new Float32Array(count * 3);
    geo.setAttribute("position", new THREE.BufferAttribute(this.positions, 3));
    this.points = new THREE.Points(
      geo,
      new THREE.PointsMaterial({ color: 0xdddddd, size: 0.35, transparent: true, opacity: 0.55, depthWrite: false }),
    );
    scene.add(this.points);
    this.vel = Array.from({ length: count }, () => new THREE.Vector3());
  }

  burst(x, y, z, n, colorHint) {
    if (colorHint) this.points.material.color.set(colorHint);
    for (let i = 0; i < n; i++) {
      const id = this.idx++ % this.count;
      this.positions[id * 3] = x;
      this.positions[id * 3 + 1] = y;
      this.positions[id * 3 + 2] = z;
      this.vel[id].set((Math.random() - 0.5) * 2, Math.random() * 1.5, (Math.random() - 0.5) * 2);
      this.life[id] = 0.5 + Math.random() * 0.4;
    }
  }

  update(dt) {
    for (let i = 0; i < this.count; i++) {
      if (this.life[i] <= 0) {
        this.positions[i * 3 + 1] = -999;
        continue;
      }
      this.life[i] -= dt;
      this.positions[i * 3] += this.vel[i].x * dt;
      this.positions[i * 3 + 1] += this.vel[i].y * dt;
      this.positions[i * 3 + 2] += this.vel[i].z * dt;
    }
    this.points.geometry.attributes.position.needsUpdate = true;
  }
}
