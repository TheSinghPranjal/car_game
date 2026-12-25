import * as THREE from "three";
import { damp } from "./math.js";

export class RaceCamera {
  constructor(camera) {
    this.camera = camera;
    this.camera.position.set(0, 6, -12);
    this.mode = "chase";
    this.look = new THREE.Vector3();
  }

  setMode(mode) {
    this.mode = mode || "chase";
  }

  update(car, dt) {
    const hx = Math.sin(car.yaw);
    const hz = Math.cos(car.yaw);
    const speed = Math.abs(car.speed);
    if (this.mode === "hood") {
      this.camera.position.set(car.x + hx * 0.6, car.y + 1.15, car.z + hz * 0.6);
      this.look.set(car.x + hx * 12, car.y + 1.0, car.z + hz * 12);
    } else if (this.mode === "cockpit") {
      this.camera.position.set(car.x - hx * 0.2, car.y + 1.05, car.z - hz * 0.2);
      this.look.set(car.x + hx * 14, car.y + 0.95, car.z + hz * 14);
    } else if (this.mode === "cinematic") {
      const t = performance.now() * 0.0002;
      this.camera.position.set(car.x + Math.sin(t) * 14, car.y + 6, car.z + Math.cos(t) * 14);
      this.look.set(car.x, car.y + 1, car.z);
    } else {
      const dist = 7.5 + speed * 0.04;
      const height = 3.1 + speed * 0.01;
      const tx = car.x - hx * dist;
      const tz = car.z - hz * dist;
      this.camera.position.x = damp(this.camera.position.x, tx, 6, dt);
      this.camera.position.y = damp(this.camera.position.y, car.y + height, 6, dt);
      this.camera.position.z = damp(this.camera.position.z, tz, 6, dt);
      this.look.set(car.x + hx * (8 + speed * 0.08), car.y + 1.2, car.z + hz * (8 + speed * 0.08));
    }
    this.camera.lookAt(this.look);
  }

  orbit(target, t) {
    this.camera.position.set(target.x + Math.sin(t) * 7, target.y + 2.4, target.z + Math.cos(t) * 7);
    this.camera.lookAt(target.x, target.y + 0.8, target.z);
  }
}
