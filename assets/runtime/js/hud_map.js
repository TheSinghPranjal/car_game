/** Mini-map: the whole track with every racer on it, drawn north up. */
export class HudMap {
  constructor(canvas, spline) {
    this.canvas = canvas;
    this.size = 132;
    this.ratio = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = canvas.height = this.size * this.ratio;
    this.g = canvas.getContext("2d");
    const n = Math.max(48, Math.round(spline.length / 8));
    const pts = Array.from({ length: n + 1 }, (_, i) => spline.sample((i / n) * spline.length));
    const xs = pts.map((p) => p.x);
    const zs = pts.map((p) => p.z);
    const [x0, x1, z0, z1] = [Math.min(...xs), Math.max(...xs), Math.min(...zs), Math.max(...zs)];
    const scale = (this.size - 26) / Math.max(x1 - x0, z1 - z0, 1);
    // World +x is screen left when looking along +z, so x is flipped to match the driver's view.
    this.at = (x, z) => [this.size / 2 - (x - (x0 + x1) / 2) * scale, this.size / 2 - (z - (z0 + z1) / 2) * scale];
    this.path = new Path2D();
    pts.forEach((p, i) => this.path[i ? "lineTo" : "moveTo"](...this.at(p.x, p.z)));
    this.start = this.at(pts[0].x, pts[0].z);
  }

  draw(cars, tokens = []) {
    const { g } = this;
    g.setTransform(this.ratio, 0, 0, this.ratio, 0, 0);
    g.clearRect(0, 0, this.size, this.size);
    g.lineJoin = g.lineCap = "round";
    g.strokeStyle = "rgba(6,10,16,.85)";
    g.lineWidth = 8;
    g.stroke(this.path);
    g.strokeStyle = "rgba(232,238,247,.85)";
    g.lineWidth = 3;
    g.stroke(this.path);
    const dot = (x, z, r, color) => {
      const [px, py] = this.at(x, z);
      g.beginPath();
      g.arc(px, py, r, 0, 7);
      g.fillStyle = color;
      g.fill();
      g.lineWidth = 1.5;
      g.strokeStyle = "#0a0e15";
      g.stroke();
    };
    for (const t of tokens) if (t.mesh.visible) dot(t.x, t.z, 3, "#ffb020");
    for (let i = cars.length - 1; i >= 0; i--) dot(cars[i].x, cars[i].z, i ? 4 : 5.5, i ? "#ff3b4a" : "#3da9fc");
  }
}
