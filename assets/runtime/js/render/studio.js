import * as THREE from "three";
import { buildCarMesh } from "./vehicles.js";
import { clamp, damp } from "../math.js";

function radialTexture(inner, outer) {
  const c = document.createElement("canvas");
  c.width = c.height = 256;
  const g = c.getContext("2d");
  const fade = g.createRadialGradient(128, 128, 8, 128, 128, 128);
  fade.addColorStop(0, inner);
  fade.addColorStop(1, outer);
  g.fillStyle = fade;
  g.fillRect(0, 0, 256, 256);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** Garage showroom: one car on a lit turntable, turned by dragging and zoomed by pinch or wheel. */
export class Studio {
  constructor(renderer, { backdrop = true } = {}) {
    this.renderer = renderer;
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(30, 1, 0.1, 80);
    this.yaw = 0.7;
    this.pitch = 0.2;
    this.zoom = 1;
    this.spin = 0;
    this.idle = 0;
    this.distance = 11;
    this.car = null;

    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.05;
    this.scene.add(new THREE.HemisphereLight(0xbfd4ff, 0x161a22, 0.9));
    const key = new THREE.DirectionalLight(0xffffff, 2.6);
    key.position.set(4, 7, 5);
    const rim = new THREE.DirectionalLight(0x4db2ff, 3.2);
    rim.position.set(-6, 3.5, -5);
    const warm = new THREE.DirectionalLight(0xff8a5c, 1.3);
    warm.position.set(6, 2, -4);
    this.scene.add(key, rim, warm);

    if (backdrop) {
      this.scene.background = new THREE.Color(0x0a0e15);
      this.scene.environmentIntensity = 1;
      const floor = new THREE.Mesh(
        new THREE.CircleGeometry(16, 64),
        new THREE.MeshBasicMaterial({ map: radialTexture("#26344a", "#0a0e15") }),
      );
      floor.rotation.x = -Math.PI / 2;
      floor.position.y = -0.02;
      const ring = new THREE.Mesh(
        new THREE.RingGeometry(3.15, 3.2, 96),
        new THREE.MeshBasicMaterial({ color: new THREE.Color(0.25, 0.75, 1.3) }),
      );
      ring.rotation.x = -Math.PI / 2;
      ring.position.y = -0.01;
      this.scene.add(floor, ring);
    }
    // Paint reflections are scaled by sky brightness; tell them this is a bright studio.
    this.scene.fog = new THREE.Fog(0xb8c4d4, 200, 400);
    if (backdrop) this.scene.background.isStudio = true;
  }

  setCar(def, look) {
    if (this.car) {
      this.scene.remove(this.car);
      this.car.traverse((o) => o.isLight && o.dispose?.());
    }
    this.car = buildCarMesh(def, look);
    this.scene.add(this.car);
    const { l, h } = this.car.userData.dims;
    this.focusY = (h || 1.3) * 0.42;
    this.length = l || 4.4;
  }

  /** Turn the car by a drag, in pixels. */
  drag(dx, dy) {
    this.yaw -= dx * 0.009;
    this.spin = -dx * 0.009;
    this.pitch = clamp(this.pitch + dy * 0.005, 0.03, 1.1);
    this.idle = 2.5;
  }

  zoomBy(f) {
    this.zoom = clamp(this.zoom * f, 0.6, 1.5);
    this.idle = 2.5;
  }

  render(dt, aspect) {
    this.idle = Math.max(0, this.idle - dt);
    this.spin = damp(this.spin, this.idle > 0 ? 0 : 0.2 * dt, 4, dt);
    this.yaw += this.spin;
    const cam = this.camera;
    cam.aspect = aspect;
    // Fit the car's length across the narrower side, so tall panels frame it too.
    const half = Math.tan(THREE.MathUtils.degToRad(cam.fov / 2));
    const fit = Math.max((this.length * 0.58) / (half * aspect), (this.length * 0.29) / half);
    this.distance = damp(this.distance, fit * this.zoom + 0.6, 8, dt || 1);
    const flat = Math.cos(this.pitch) * this.distance;
    cam.position.set(Math.sin(this.yaw) * flat, this.focusY + Math.sin(this.pitch) * this.distance, Math.cos(this.yaw) * flat);
    cam.lookAt(0, this.focusY, 0);
    cam.updateProjectionMatrix();
    this.renderer.setRenderTarget(null);
    this.renderer.render(this.scene, cam);
  }
}
