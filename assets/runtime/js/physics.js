import { clamp, damp, wrapAngle } from "./math.js";

export const SURFACES = {
  asphalt: { grip: 1.0, rolling: 0.015 },
  wet: { grip: 0.78, rolling: 0.018 },
  sand: { grip: 0.62, rolling: 0.045 },
  gravel: { grip: 0.7, rolling: 0.032 },
  snow: { grip: 0.58, rolling: 0.028 },
  ice: { grip: 0.38, rolling: 0.012 },
  dirt: { grip: 0.74, rolling: 0.03 },
};

export const PRESETS = {
  beginner: { steerAssist: 0.55, stability: 0.7, abs: 0.8, tcs: 0.8, driftHelp: 0.2 },
  balanced: { steerAssist: 0.3, stability: 0.4, abs: 0.5, tcs: 0.45, driftHelp: 0.35 },
  sport: { steerAssist: 0.15, stability: 0.2, abs: 0.3, tcs: 0.25, driftHelp: 0.45 },
  drift: { steerAssist: 0.1, stability: 0.05, abs: 0.2, tcs: 0.05, driftHelp: 0.85 },
  offroad: { steerAssist: 0.25, stability: 0.35, abs: 0.4, tcs: 0.2, driftHelp: 0.3 },
  professional: { steerAssist: 0, stability: 0, abs: 0, tcs: 0, driftHelp: 0.5 },
};

export function applyUpgrades(baseStats, upgrades, upgradeTable, customization, customTable) {
  const stats = { ...baseStats, gearRatios: [...baseStats.gearRatios] };
  const cats = Object.fromEntries((upgradeTable?.categories || []).map((c) => [c.id, c]));
  for (const [id, level] of Object.entries(upgrades || {})) {
    const cat = cats[id];
    if (!cat || !level) continue;
    const lv = clamp(level, 0, cat.maxLevel);
    const fx = cat.effects || {};
    if (fx.powerHp) stats.powerHp *= 1 + fx.powerHp * lv;
    if (fx.torqueNm) stats.torqueNm *= 1 + fx.torqueNm * lv;
    if (fx.grip) stats.grip *= 1 + fx.grip * lv;
    if (fx.driftBias) stats.driftBias = clamp(stats.driftBias + fx.driftBias * lv, 0, 1.2);
    if (fx.brakePower) stats.brakePower *= 1 + fx.brakePower * lv;
    if (fx.offroad) stats.offroad = clamp(stats.offroad + fx.offroad * lv, 0, 1.2);
    if (fx.nitroCapacity) stats.nitroCapacity *= 1 + fx.nitroCapacity * lv;
    if (fx.massKg) stats.massKg *= 1 + fx.massKg * lv;
    if (fx.finalDrive) stats.finalDrive *= 1 + fx.finalDrive * lv;
    if (fx.shiftTime) stats.shiftTime = Math.max(0.08, 0.28 + fx.shiftTime * lv);
  }
  stats.shiftTime ??= 0.28;
  stats.nitroPower = 1.62 + ((upgrades?.nitro || 0) * 0.05);
  if (customization && customTable) {
    const spoiler = (customTable.spoilers || []).find((s) => s.id === customization.spoiler);
    const kit = (customTable.kits || []).find((s) => s.id === customization.kit);
    if (spoiler) {
      stats.massKg += spoiler.massKg || 0;
      stats.downforce += spoiler.downforce || 0;
    }
    if (kit) {
      stats.massKg += kit.massKg || 0;
      stats.dragCd += kit.dragCd || 0;
    }
  }
  return stats;
}

export function createVehicle(stats, pose = {}) {
  return {
    x: pose.x ?? 0,
    y: pose.y ?? 0.5,
    z: pose.z ?? 0,
    yaw: pose.yaw ?? 0,
    speed: 0,
    vx: 0,
    vz: 0,
    yawRate: 0,
    steer: 0,
    throttle: 0,
    brake: 0,
    handbrake: 0,
    nitro: 0,
    gear: 1,
    rpm: 900,
    slip: 0,
    drifting: false,
    surface: "asphalt",
    nitroLeft: 100,
    nitroMax: 100,
    damage: 0,
    shiftTimer: 0,
    distance: 0,
    usedNitro: false,
    collisions: 0,
    topSpeed: 0,
    stats,
  };
}

function surfaceInfo(name, stats) {
  const s = SURFACES[name] || SURFACES.asphalt;
  const off = name !== "asphalt" && name !== "wet";
  const grip = s.grip * (off ? 0.75 + stats.offroad * 0.4 : 1);
  const rolling = s.rolling * (off ? 1.35 - stats.offroad * 0.5 : 1);
  return { grip, rolling };
}

export function stepVehicle(car, input, dt, env) {
  const stats = car.stats;
  const preset = PRESETS[env.preset] || PRESETS.balanced;
  const locked = !!env.controlsLocked;
  const throttle = locked ? 0 : clamp(input.throttle ?? 0, 0, 1);
  const brakeIn = locked ? 1 : clamp(input.brake ?? 0, 0, 1);
  const steerIn = locked ? 0 : clamp(input.steer ?? 0, -1, 1);
  const handbrake = locked ? 0 : clamp(input.handbrake ?? 0, 0, 1);
  const wantNitro = !locked && !!input.nitro && car.nitroLeft > 0.5 && throttle > 0.2;

  car.throttle = damp(car.throttle, throttle, 10, dt);
  car.brake = damp(car.brake, brakeIn, 14, dt);
  car.steer = damp(car.steer, steerIn, 12, dt);
  car.handbrake = handbrake;
  car.nitro = wantNitro ? 1 : 0;
  // NFS-style tank: hold to boost. Drain 20%/s while active, refill 10%/s otherwise.
  if (wantNitro) {
    car.nitroLeft = Math.max(0, car.nitroLeft - 20 * dt);
    car.usedNitro = true;
  } else if (!locked) {
    car.nitroLeft = Math.min(100, car.nitroLeft + 10 * dt);
  }

  const surf = surfaceInfo(env.surface || car.surface, stats);
  car.surface = env.surface || car.surface;

  const auto = env.transmission !== "manual";
  if (car.shiftTimer > 0) car.shiftTimer -= dt;
  const gears = stats.gearRatios;
  if (auto && car.shiftTimer <= 0) {
    if (car.rpm > 6800 && car.gear < gears.length) {
      car.gear += 1;
      car.shiftTimer = stats.shiftTime;
    } else if (car.rpm < 2800 && car.gear > 1 && car.speed > 2) {
      car.gear -= 1;
      car.shiftTimer = stats.shiftTime * 0.7;
    }
  } else if (!auto && input.shiftUp && car.gear < gears.length) {
    car.gear += 1;
    car.shiftTimer = stats.shiftTime;
  } else if (!auto && input.shiftDown && car.gear > 1) {
    car.gear -= 1;
    car.shiftTimer = stats.shiftTime;
  }

  const ratio = gears[car.gear - 1] * stats.finalDrive;
  const wheelR = 0.33;
  car.rpm = clamp(Math.abs(car.speed) / wheelR * ratio * 9.55, 900, 7600);

  const powerW = stats.powerHp * 745.7;
  const drive = car.shiftTimer > 0 ? 0.2 : 1;
  const gearForce = (stats.torqueNm * ratio) / wheelR;
  const powerForce = powerW / Math.max(6, Math.abs(car.speed));
  let engineForce = 0;
  if (car.throttle > 0 && car.speed < -0.4) {
    engineForce = stats.massKg * 14 * car.throttle;
  } else if (car.throttle > 0 && car.speed >= -0.4) {
    const rpmFactor = clamp(0.55 + car.rpm / 9000, 0.62, 1.08);
    engineForce = Math.min(gearForce, powerForce * 1.15) * car.throttle * rpmFactor * drive;
    engineForce *= car.nitro ? (stats.nitroPower ?? 1.62) : 1;
    engineForce *= 1 - car.damage * 0.35;
    const tcs = preset.tcs;
    if (tcs > 0 && car.slip > 0.35) engineForce *= 1 - tcs * 0.45;
  }

  let brakeForce = car.brake * stats.brakePower * stats.massKg * 11;
  if (preset.abs > 0 && car.brake > 0.8 && Math.abs(car.speed) > 8) {
    brakeForce *= 0.78 + preset.abs * 0.18;
  }
  const reversing = !locked && car.brake > 0.2 && car.throttle < 0.1 && car.speed < 1.0;
  if (reversing) {
    engineForce = -stats.torqueNm * 22 * car.brake;
    brakeForce = 0;
  }
  if (locked) {
    engineForce = 0;
    brakeForce = stats.brakePower * stats.massKg * 14;
  }

  const drag = 0.5 * 1.2 * stats.dragCd * 2.05 * car.speed * Math.abs(car.speed);
  const rolling = surf.rolling * stats.massKg * 9.81 * Math.sign(car.speed || 1);
  const longForce = engineForce - Math.sign(car.speed || 1) * brakeForce * (car.speed === 0 ? 0 : 1) - drag - rolling;
  let accel = longForce / stats.massKg;
  if (handbrake > 0) accel -= Math.sign(car.speed) * 6 * handbrake;

  car.speed += accel * dt;
  if (Math.abs(car.speed) < 0.12 && car.throttle < 0.05 && car.brake > 0.1 && car.brake < 0.55) car.speed = 0;
  const top = (38 + stats.powerHp * 0.12) * (car.nitro ? 1.18 : 1);
  car.speed = clamp(car.speed, -16, top);

  const speedAbs = Math.abs(car.speed);
  const maxSteer = 0.55 * stats.steerSpeed * (1.15 - clamp(speedAbs / 70, 0, 0.7));
  let steerAngle = car.steer * maxSteer;
  if (preset.steerAssist > 0 && env.assistHeading != null) {
    const err = wrapAngle(env.assistHeading - car.yaw);
    steerAngle += clamp(err, -0.25, 0.25) * preset.steerAssist;
  }

  const down = 1 + stats.downforce * clamp(speedAbs / 40, 0, 1.4);
  const peakGrip = stats.grip * surf.grip * down * 9.81;
  const df = stats.weightFront;
  let rearGrip = peakGrip * (1.05 - df * 0.15);
  let frontGrip = peakGrip * (0.9 + df * 0.2);
  const driftIntent = handbrake > 0.2 || (Math.abs(car.steer) > 0.55 && car.throttle > 0.7 && speedAbs > 12);
  if (driftIntent) {
    rearGrip *= 0.42 + (1 - stats.driftBias) * 0.25 + preset.driftHelp * 0.1;
  }

  const desiredYaw = speedAbs < 0.4 ? 0 : (car.speed / stats.wheelbase) * Math.tan(steerAngle);
  const maxYaw = (frontGrip + rearGrip) / Math.max(6, speedAbs) * 0.55;
  let yawTarget = clamp(desiredYaw, -maxYaw, maxYaw);
  if (preset.stability > 0) {
    yawTarget = lerpYaw(yawTarget, desiredYaw * 0.65, preset.stability * 0.35);
  }
  car.yawRate = damp(car.yawRate, yawTarget, 8 + stats.steerSpeed * 4, dt);
  if (driftIntent) {
    car.yawRate += car.steer * speedAbs * 0.012 * stats.driftBias;
  }
  car.yaw = wrapAngle(car.yaw + car.yawRate * dt);

  const headingX = Math.sin(car.yaw);
  const headingZ = Math.cos(car.yaw);
  const lat = car.vx * headingZ - car.vz * headingX;
  car.slip = Math.abs(Math.atan2(lat, Math.max(1, speedAbs)));
  car.drifting = car.slip > 0.18 && speedAbs > 10;

  const gripBlend = clamp((frontGrip + rearGrip) / 18, 0.15, 1);
  const targetVx = headingX * car.speed;
  const targetVz = headingZ * car.speed;
  const slide = car.drifting ? 0.18 + stats.driftBias * 0.12 : 0.55 * gripBlend;
  car.vx = damp(car.vx, targetVx, 6 + slide * 10, dt);
  car.vz = damp(car.vz, targetVz, 6 + slide * 10, dt);

  car.x += car.vx * dt;
  car.z += car.vz * dt;
  if (env.heightAt) car.y = env.heightAt(car.x, car.z) + 0.45;
  car.distance += speedAbs * dt;
  car.topSpeed = Math.max(car.topSpeed, speedAbs * 3.6);
  if (env.damageDecay) car.damage = Math.max(0, car.damage - dt * 0.25);
  return car;
}

function lerpYaw(a, b, t) {
  return a + (b - a) * t;
}

export function collideCars(a, b, radius = 2.35) {
  const dx = b.x - a.x;
  const dz = b.z - a.z;
  const d = Math.hypot(dx, dz);
  if (d <= 0.001 || d >= radius * 2) return 0;
  const nx = dx / d;
  const nz = dz / d;
  const overlap = radius * 2 - d;
  a.x -= nx * overlap * 0.5;
  a.z -= nz * overlap * 0.5;
  b.x += nx * overlap * 0.5;
  b.z += nz * overlap * 0.5;
  const rv = (b.vx - a.vx) * nx + (b.vz - a.vz) * nz;
  if (rv < 0) {
    const impulse = -rv * 0.55;
    a.vx -= nx * impulse;
    a.vz -= nz * impulse;
    b.vx += nx * impulse;
    b.vz += nz * impulse;
    a.speed *= 0.98;
    b.speed *= 0.98;
    a.damage = clamp(a.damage + 0.08, 0, 1);
    b.damage = clamp(b.damage + 0.08, 0, 1);
    a.collisions += 1;
    b.collisions += 1;
    return impulse;
  }
  return 0;
}

export function collideBarrier(car, closest, halfWidth) {
  if (closest.distance <= halfWidth) return false;
  const push = closest.distance - halfWidth;
  const nx = (car.x - closest.point.x) / (closest.distance || 1);
  const nz = (car.z - closest.point.z) / (closest.distance || 1);
  car.x -= nx * push;
  car.z -= nz * push;
  const outward = car.vx * nx + car.vz * nz;
  if (outward > 0) {
    car.vx -= nx * outward * 1.2;
    car.vz -= nz * outward * 1.2;
  }
  car.speed *= 0.985;
  car.damage = clamp(car.damage + 0.01, 0, 1);
  car.collisions += 1;
  return true;
}

export function timeToSpeed(stats, targetMs, surface = "asphalt", preset = "balanced") {
  const car = createVehicle(stats);
  const dt = 1 / 60;
  let t = 0;
  while (t < 20 && car.speed * 3.6 < targetMs) {
    stepVehicle(car, { throttle: 1, brake: 0, steer: 0 }, dt, { surface, preset, transmission: "auto", damageDecay: true });
    t += dt;
  }
  return t;
}
