const remotes = new Map();
let socket = null;
let playerId = null;
let lastSend = 0;

export const LanLink = {
  connect(lan) {
    playerId = lan.playerId;
    if (!lan.url) return;
    try {
      socket = new WebSocket(lan.url);
      socket.addEventListener("message", (ev) => {
        try {
          const msg = JSON.parse(ev.data);
          if (msg.type === "pose" && msg.id !== playerId) remotes.set(msg.id, msg);
        } catch (_) {}
      });
      socket.addEventListener("open", () => {
        socket.send(JSON.stringify({ type: "hello", id: playerId }));
      });
    } catch (_) {
      socket = null;
    }
  },

  sendPose(car) {
    if (!socket || socket.readyState !== 1 || !car) return;
    const now = performance.now();
    if (now - lastSend < 50) return;
    lastSend = now;
    socket.send(
      JSON.stringify({
        type: "pose",
        id: playerId,
        x: car.x,
        y: car.y,
        z: car.z,
        yaw: car.yaw,
        speed: car.speed,
        nitro: !!car.nitro,
      }),
    );
  },

  applyRemote(car, dt) {
    const pose = remotes.get(car.peerId);
    if (!pose) return;
    const k = 1 - Math.exp(-10 * dt);
    car.x += (pose.x - car.x) * k;
    car.y += ((pose.y ?? car.y) - car.y) * k;
    car.z += (pose.z - car.z) * k;
    let dy = pose.yaw - car.yaw;
    while (dy > Math.PI) dy -= Math.PI * 2;
    while (dy < -Math.PI) dy += Math.PI * 2;
    car.yaw += dy * k;
    car.speed = pose.speed ?? car.speed;
    car.nitro = pose.nitro ? 1 : 0;
  },
};
