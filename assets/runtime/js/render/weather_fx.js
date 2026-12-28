import * as THREE from "three";

function circleSprite() {
  const c = document.createElement("canvas");
  c.width = c.height = 64;
  const ctx = c.getContext("2d");
  const g = ctx.createRadialGradient(32, 32, 2, 32, 32, 30);
  g.addColorStop(0, "rgba(255,255,255,0.9)");
  g.addColorStop(1, "rgba(255,255,255,0)");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(c);
}

export class AtmosphereFx {
  constructor(scene, count, timeId) {
    this.count = count;
    this.timeId = timeId;
    const geo = new THREE.BufferGeometry();
    this.positions = new Float32Array(count * 3);
    this.vel = [];
    for (let i = 0; i < count; i++) {
      this.positions[i * 3] = (Math.random() - 0.5) * 80;
      this.positions[i * 3 + 1] = Math.random() * 8;
      this.positions[i * 3 + 2] = (Math.random() - 0.5) * 80;
      this.vel.push(new THREE.Vector3((Math.random() - 0.5) * 0.4, 0.05 + Math.random() * 0.1, (Math.random() - 0.5) * 0.4));
    }
    geo.setAttribute("position", new THREE.BufferAttribute(this.positions, 3));
    const mist = timeId === "night" || timeId === "evening";
    this.points = new THREE.Points(
      geo,
      new THREE.PointsMaterial({
        color: mist ? 0xdde6f2 : 0xffffff,
        map: circleSprite(),
        size: mist ? 0.45 : 0.3,
        transparent: true,
        opacity: mist ? 0.08 : 0.05,
        depthWrite: false,
      }),
    );
    this.points.userData.noMirror = true;
    scene.add(this.points);
  }

  dispose() {
    this.points.geometry.dispose();
    this.points.material.map.dispose();
    this.points.material.dispose();
  }

  update(dt, origin) {
    for (let i = 0; i < this.count; i++) {
      this.positions[i * 3] += this.vel[i].x * dt;
      this.positions[i * 3 + 1] += this.vel[i].y * dt;
      this.positions[i * 3 + 2] += this.vel[i].z * dt;
      const rise = this.positions[i * 3 + 1] - origin.y;
      if (rise > 10 || rise < -4) this.positions[i * 3 + 1] = origin.y + Math.random() * 8;
      const dx = this.positions[i * 3] - origin.x;
      const dz = this.positions[i * 3 + 2] - origin.z;
      if (dx * dx + dz * dz > 50 * 50) {
        this.positions[i * 3] = origin.x + (Math.random() - 0.5) * 60;
        this.positions[i * 3 + 2] = origin.z + (Math.random() - 0.5) * 60;
      }
    }
    this.points.geometry.attributes.position.needsUpdate = true;
  }
}
