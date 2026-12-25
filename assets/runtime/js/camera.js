import * as THREE from "three";
import { damp } from "./math.js";

export class RaceCamera {
  constructor(camera) {
    this.camera = camera;
    this.camera.position.set(0, 6, -12);
    this.mode = "chase";
    /** Follow distance multiplier, from settings. */
    this.distance = 1;
    this.look = new THREE.Vector3();
  }

  setMode(mode) {
    this.mode = mode || "chase";
  }

  /** Jump straight to the chase position, e.g. on a new grid, instead of flying there. */
  snap(car) {
    this.camera.position.set(car.x - Math.sin(car.yaw) * 7.5, car.y + 3.1, car.z - Math.cos(car.yaw) * 7.5);
    this.camera.fov = 68;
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
      const t = car.yaw + 2.6 + Math.sin(performance.now() * 0.0004) * 0.5;
      this.camera.position.x = damp(this.camera.position.x, car.x + Math.sin(t) * 7.5, 3, dt);
      this.camera.position.y = damp(this.camera.position.y, car.y + 1.8, 3, dt);
      this.camera.position.z = damp(this.camera.position.z, car.z + Math.cos(t) * 7.5, 3, dt);
      this.look.set(car.x, car.y + 1, car.z);
    } else {
      const dist = (7.5 + speed * 0.04) * this.distance;
      const height = (3.1 + speed * 0.01) * (0.4 + this.distance * 0.6);
      const tx = car.x - hx * dist;
      const tz = car.z - hz * dist;
      this.camera.position.x = damp(this.camera.position.x, tx, 6, dt);
      this.camera.position.y = damp(this.camera.position.y, car.y + height, 6, dt);
      this.camera.position.z = damp(this.camera.position.z, tz, 6, dt);
      this.look.set(car.x + hx * (8 + speed * 0.08), car.y + 1.2, car.z + hz * (8 + speed * 0.08));
    }
    this.camera.lookAt(this.look);
    const fov = 66 + Math.min(12, speed * 0.16) + (car.nitro ? 5 : 0);
    if (Math.abs(fov - this.camera.fov) > 0.05) {
      this.camera.fov = damp(this.camera.fov, fov, 4, dt);
      this.camera.updateProjectionMatrix();
    }
  }
}
