const GAME_KEYS = ["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "Space"];

export class InputState {
  constructor() {
    this.keys = new Set();
    this.touch = { throttle: 0, brake: 0, steer: 0, handbrake: 0, nitro: 0 };
    this.scheme = "buttons";
    this.sensitivity = 1;
    this.deadZone = 0.08;
    this.tilt = 0;
    this.shift = 0;
    this._bind();
  }

  _bind() {
    window.addEventListener("keydown", (e) => {
      if (!e.repeat) {
        if (e.code === "KeyE") this.shift = 1;
        if (e.code === "KeyQ") this.shift = -1;
      }
      this.keys.add(e.code);
      if (GAME_KEYS.includes(e.code)) e.preventDefault();
    });
    window.addEventListener("keyup", (e) => this.keys.delete(e.code));
    window.addEventListener("blur", () => this.release());
    window.addEventListener("deviceorientation", (e) => {
      if (this.scheme !== "tilt") return;
      const angle = screen.orientation?.angle ?? window.orientation ?? 90;
      const flip = angle === 270 || angle === -90 ? -1 : 1;
      const portrait = angle === 0 || angle === 180;
      const raw = portrait ? e.gamma || 0 : (e.beta || 0) * flip;
      this.tilt = Math.max(-1, Math.min(1, raw / 28));
    });
  }

  /** iOS only delivers motion events after a permission prompt raised from a tap. */
  requestMotion() {
    if (this.scheme !== "tilt") return;
    const api = window.DeviceOrientationEvent;
    if (typeof api?.requestPermission === "function") api.requestPermission().catch(() => {});
  }

  release() {
    this.keys.clear();
    this.setTouch({ throttle: 0, brake: 0, steer: 0, handbrake: 0, nitro: 0 });
  }

  setTouch(partial) {
    Object.assign(this.touch, partial);
  }

  /** steer is +1 for right. Gear shifts are one-shot: reading them clears them. */
  sample() {
    const k = this.keys;
    let { throttle, brake, steer, handbrake, nitro } = this.touch;
    if (k.has("KeyW") || k.has("ArrowUp")) throttle = 1;
    if (k.has("KeyS") || k.has("ArrowDown")) brake = 1;
    if (this.scheme === "tilt") steer = this.tilt;
    if (k.has("KeyA") || k.has("ArrowLeft")) steer -= 1;
    if (k.has("KeyD") || k.has("ArrowRight")) steer += 1;
    if (k.has("Space")) handbrake = 1;
    if (k.has("ShiftLeft") || k.has("KeyN")) nitro = 1;
    if (Math.abs(steer) < this.deadZone) steer = 0;
    steer = Math.max(-1, Math.min(1, steer * this.sensitivity));
    const shift = this.shift;
    this.shift = 0;
    return {
      throttle,
      brake,
      steer,
      handbrake,
      nitro,
      shiftUp: shift > 0,
      shiftDown: shift < 0,
      pause: k.has("Escape") || k.has("KeyP"),
    };
  }
}
