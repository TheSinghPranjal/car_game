export class InputState {
  constructor() {
    this.keys = new Set();
    this.touch = { throttle: 0, brake: 0, steer: 0, handbrake: 0, nitro: 0 };
    this.scheme = "buttons";
    this.sensitivity = 1;
    this.deadZone = 0.08;
    this.tilt = 0;
    this._bind();
  }

  _bind() {
    window.addEventListener("keydown", (e) => {
      this.keys.add(e.code);
      if (["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "Space"].includes(e.code)) e.preventDefault();
    });
    window.addEventListener("keyup", (e) => this.keys.delete(e.code));
    window.addEventListener("deviceorientation", (e) => {
      if (this.scheme !== "tilt") return;
      const landscape = window.innerWidth >= window.innerHeight;
      const raw = landscape ? e.beta || 0 : e.gamma || 0;
      this.tilt = Math.abs(raw) < this.deadZone * 40 ? 0 : Math.max(-1, Math.min(1, (raw / 28) * this.sensitivity));
    });
  }

  setTouch(partial) {
    Object.assign(this.touch, partial);
  }

  sample() {
    const k = this.keys;
    let throttle = this.touch.throttle;
    let brake = this.touch.brake;
    let steer = this.touch.steer;
    let handbrake = this.touch.handbrake;
    let nitro = this.touch.nitro;
    if (k.has("KeyW") || k.has("ArrowUp")) throttle = 1;
    if (k.has("KeyS") || k.has("ArrowDown")) brake = 1;
    if (k.has("KeyA") || k.has("ArrowLeft")) steer -= 1;
    if (k.has("KeyD") || k.has("ArrowRight")) steer += 1;
    if (k.has("Space")) handbrake = 1;
    if (k.has("ShiftLeft") || k.has("KeyN")) nitro = 1;
    if (this.scheme === "tilt") steer = this.tilt;
    if (Math.abs(steer) < this.deadZone) steer = 0;
    steer = Math.max(-1, Math.min(1, steer * this.sensitivity));
    return {
      throttle,
      brake,
      steer,
      handbrake,
      nitro,
      shiftUp: k.has("KeyE"),
      shiftDown: k.has("KeyQ"),
      pause: k.has("Escape") || k.has("KeyP"),
    };
  }
}
