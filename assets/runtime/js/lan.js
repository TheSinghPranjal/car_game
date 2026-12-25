const remotes = new Map();
let socket = null;
let playerId = null;
let url = null;
let lastSend = 0;
let retry = null;

function open() {
  if (!url) return;
  try {
    const ws = new WebSocket(url);
    socket = ws;
    ws.addEventListener("message", (ev) => {
      try {
        const msg = JSON.parse(ev.data);
        if (msg.type === "pose" && msg.id !== playerId) remotes.set(msg.id, msg);
      } catch (_) {}
    });
    ws.addEventListener("open", () => ws.send(JSON.stringify({ type: "hello", id: playerId })));
    ws.addEventListener("close", () => {
      if (socket !== ws || !url) return;
      retry = setTimeout(open, 1000);
    });
  } catch (_) {
    socket = null;
  }
}

export const LanLink = {
  connect(lan) {
    this.disconnect();
    playerId = lan.playerId;
    url = lan.url;
    open();
  },

  disconnect() {
    url = null;
    clearTimeout(retry);
    remotes.clear();
    socket?.close();
    socket = null;
  },

  sendPose(car) {
    if (!socket || socket.readyState !== 1 || !car) return;
    const now = performance.now();
    if (now - lastSend < 50) return;
    lastSend = now;
    socket.send(
      JSON.stringify({ type: "pose", id: playerId, x: car.x, y: car.y, z: car.z, yaw: car.yaw, speed: car.speed, steer: car.steer, nitro: !!car.nitro }),
    );
  },

  applyRemote(car, dt) {
    const pose = remotes.get(car.peerId);
    if (!pose) return;
    const k = 1 - Math.exp(-10 * dt);
    const x = car.x;
    const z = car.z;
    car.x += (pose.x - car.x) * k;
    car.z += (pose.z - car.z) * k;
    car.vx = (car.x - x) / dt;
    car.vz = (car.z - z) / dt;
    let dy = pose.yaw - car.yaw;
    while (dy > Math.PI) dy -= Math.PI * 2;
    while (dy < -Math.PI) dy += Math.PI * 2;
    car.yaw += dy * k;
    car.speed = pose.speed ?? car.speed;
    car.steer = pose.steer ?? 0;
    car.nitro = pose.nitro ? 1 : 0;
  },
};
