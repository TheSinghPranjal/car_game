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
    slide: 0,
    surface: "asphalt",
    nitroLeft: 100,
    nitroMax: 100,
    damage: 0,
    shiftTimer: 0,
    distance: 0,
    usedNitro: false,
    collisions: 0,
    topSpeed: 0,
    hitTimer: 0,
    accel: 0,
    contact: 1,
    suspension: { vy: 0, pitch: 0, roll: 0, pitchRate: 0, rollRate: 0, wheels: [0, 0, 0, 0], slope: 0, settled: false },
    stats,
  };
}

/** Per-car spring rates: heavier downforce cars ride stiffer, off-roaders softer with more travel. */
export function suspensionTune(stats) {
  const hz = 1.55 + Math.min(1.1, stats.downforce * 5) - Math.min(0.35, stats.offroad * 0.4);
  const omega = hz * Math.PI * 2;
  return { k: (omega * omega) / 4, c: (2 * 0.34 * omega) / 4, travel: 0.1 + stats.offroad * 0.12, sag: 9.81 / (omega * omega) };
}

const HALF_TRACK = 0.8;
const CG = 0.55;

/**
 * Four independent spring/damper corners carrying one rigid body (unit mass).
 * groundAt(x, z) returns the surface height under a tyre. Weight transfer from
 * braking, throttle and cornering feeds pitch and roll. Wheel order matches the
 * mesh: front -x, front +x, rear -x, rear +x.
 */
export function stepSuspension(car, dt, groundAt) {
  const s = car.suspension;
  const tune = suspensionTune(car.stats);
  const a = car.stats.wheelbase / 2;
  const t = HALF_TRACK;
  const sin = Math.sin(car.yaw);
  const cos = Math.cos(car.yaw);
  const ground = [0, 0, 0, 0];
  for (let i = 0; i < 4; i++) {
    const lx = i % 2 ? t : -t;
    const lz = i < 2 ? a : -a;
    ground[i] = groundAt(car.x + cos * lx + sin * lz, car.z - sin * lx + cos * lz);
  }
  const mean = (ground[0] + ground[1] + ground[2] + ground[3]) / 4;
  s.slope = (ground[0] + ground[1] - ground[2] - ground[3]) / (4 * a);
  if (!s.settled) {
    s.settled = true;
    s.vy = s.pitchRate = s.rollRate = 0;
    s.pitch = -Math.atan(s.slope);
    s.roll = Math.atan((ground[1] + ground[3] - ground[0] - ground[2]) / (4 * t));
    car.y = mean;
  }
  let fy = 0;
  let mp = 0;
  let mr = 0;
  let touching = 0;
  for (let i = 0; i < 4; i++) {
    const lx = i % 2 ? t : -t;
    const lz = i < 2 ? a : -a;
    const body = car.y - lz * Math.sin(s.pitch) + lx * Math.sin(s.roll);
    const rate = s.vy - lz * s.pitchRate + lx * s.rollRate;
    const squash = tune.sag + ground[i] - body;
    let f = 0;
    if (squash > 0) {
      f = Math.max(0, tune.k * squash - tune.c * rate);
      const over = squash - tune.sag - tune.travel;
      if (over > 0) f += tune.k * 3 * over;
      touching += 1;
    }
    fy += f;
    mp += f * -lz;
    mr += f * lx;
    s.wheels[i] = clamp(squash - tune.sag, -tune.travel, tune.travel);
  }
  s.vy += (fy - 9.81) * dt;
  s.pitchRate += ((mp - car.accel * CG * 1.5) / (a * a)) * dt;
  s.rollRate += ((mr + car.speed * car.yawRate * CG) / (t * t)) * dt;
  car.y += s.vy * dt;
  s.pitch = clamp(s.pitch + s.pitchRate * dt, -0.6, 0.6);
  s.roll = clamp(s.roll + s.rollRate * dt, -0.5, 0.5);
  const floor = mean - tune.travel - 0.08;
  if (car.y < floor) {
    car.y = floor;
    s.vy = Math.max(0, s.vy);
  }
  car.contact = touching / 4;
  return s;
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

  car.hitTimer = Math.max(0, car.hitTimer - dt);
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
  } else if (!auto && input.shiftUp && car.shiftTimer <= 0 && car.gear < gears.length) {
    car.gear += 1;
    car.shiftTimer = stats.shiftTime;
  } else if (!auto && input.shiftDown && car.shiftTimer <= 0 && car.gear > 1) {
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

  if (!locked) accel -= 9.81 * 0.5 * car.suspension.slope;
  if (car.contact < 0.5) accel *= 0.25;
  const before = car.speed;
  car.speed += accel * dt;
  if (locked && before * car.speed <= 0) car.speed = 0;
  if (Math.abs(car.speed) < 0.12 && car.throttle < 0.05 && car.brake > 0.1 && car.brake < 0.55) car.speed = 0;
  car.accel = damp(car.accel, clamp((car.speed - before) / dt, -14, 14), 12, dt);
  const top = (38 + stats.powerHp * 0.12) * (car.nitro ? 1.18 : 1);
  car.speed = clamp(car.speed, -16, top);
  if (car.slide > 0 && car.speed > 0) car.speed = Math.max(0, car.speed - car.slip * 7 * car.slide * dt);

  const speedAbs = Math.abs(car.speed);
  const maxSteer = 0.55 * stats.steerSpeed * (1.15 - clamp(speedAbs / 70, 0, 0.7));
  let steerAngle = car.steer * maxSteer;
  if (preset.steerAssist > 0 && env.assistHeading != null) {
    // Assist only while roughly following the road, so turning round is never fought.
    const err = wrapAngle(env.assistHeading - car.yaw);
    if (Math.abs(err) < 0.9 && car.speed > 0) steerAngle += clamp(err, -0.25, 0.25) * preset.steerAssist;
  }

  const down = 1 + stats.downforce * clamp(speedAbs / 40, 0, 1.4);
  const peakGrip = stats.grip * surf.grip * down * 9.81 * (0.35 + 0.65 * car.contact);
  const df = stats.weightFront;
  let rearGrip = peakGrip * (1.05 - df * 0.15);
  let frontGrip = peakGrip * (0.9 + df * 0.2);
  // The handbrake breaks the tail loose; throttle and steering then hold the slide, and easing off ends it.
  const slipSide = Math.sign(car.slipAngle || 0);
  if (handbrake > 0.2 && Math.abs(car.steer) > 0.2 && speedAbs > 9) car.slide = damp(car.slide, 1, 9, dt);
  else {
    const held = car.slide > 0.3 && car.throttle > 0.3 && speedAbs > 8 && car.steer * slipSide > 0.08;
    car.slide = damp(car.slide, held ? 1 : 0, held ? 4 : 4 - stats.driftBias * 1.5, dt);
  }
  if (car.slide < 0.02) car.slide = 0;
  const driftIntent = (Math.abs(car.steer) > 0.55 && car.throttle > 0.7 && speedAbs > 12 && car.slide === 0);
  if (driftIntent) {
    rearGrip *= 0.42 + (1 - stats.driftBias) * 0.25 + preset.driftHelp * 0.1;
  }

  const desiredYaw = speedAbs < 0.4 ? 0 : (car.speed / stats.wheelbase) * Math.tan(steerAngle);
  const maxYaw = (frontGrip + rearGrip) / Math.max(6, speedAbs) * 0.55;
  let yawTarget = clamp(desiredYaw, -maxYaw, maxYaw);
  if (preset.stability > 0) {
    yawTarget = lerpYaw(yawTarget, desiredYaw * 0.65, preset.stability * 0.35);
  }
  if (car.slide > 0) {
    // Past the limit angle more steering no longer turns the car, so a held slide does not spin.
    const over = car.steer * slipSide > 0 ? clamp((car.slip - 0.45) / 0.35, 0, 1) : 0;
    const swing = car.steer * (1 + 0.5 * stats.driftBias) * (1 - over);
    yawTarget = lerpYaw(yawTarget, swing, car.slide);
  }
  car.yawRate = damp(car.yawRate, yawTarget, 8 + stats.steerSpeed * 4, dt);
  if (driftIntent) {
    car.yawRate += car.steer * speedAbs * 0.012 * stats.driftBias;
  }
  car.yaw = wrapAngle(car.yaw + car.yawRate * dt);

  const headingX = Math.sin(car.yaw);
  const headingZ = Math.cos(car.yaw);
  const lat = car.vx * headingZ - car.vz * headingX;
  car.slipAngle = -Math.atan2(lat, Math.max(1, speedAbs));
  car.slip = Math.abs(car.slipAngle);
  car.drifting = car.slip > 0.18 && speedAbs > 10;

  const gripBlend = clamp((frontGrip + rearGrip) / 18, 0.15, 1);
  const targetVx = headingX * car.speed;
  const targetVz = headingZ * car.speed;
  const slide = car.drifting ? 0.18 + stats.driftBias * 0.12 : 0.55 * gripBlend;
  // How fast the direction of travel swings round to where the nose points.
  const loose = 3.2 - 1.1 * stats.driftBias - 0.6 * preset.driftHelp;
  const follow = lerpYaw(6 + slide * 10, loose, car.slide);
  car.vx = damp(car.vx, targetVx, follow, dt);
  car.vz = damp(car.vz, targetVz, follow, dt);

  car.x += car.vx * dt;
  car.z += car.vz * dt;
  if (env.groundAt) stepSuspension(car, dt, env.groundAt);
  car.distance += speedAbs * dt;
  car.topSpeed = Math.max(car.topSpeed, speedAbs * 3.6);
  if (env.damageDecay) car.damage = Math.max(0, car.damage - dt * 0.25);
  return car;
}

function lerpYaw(a, b, t) {
  return a + (b - a) * t;
}

const BODY_OFFSETS = [-1.15, 1.15];

function registerHit(car, damage) {
  if (car.hitTimer > 0) return;
  car.hitTimer = 0.5;
  car.collisions += 1;
  car.damage = clamp(car.damage + damage, 0, 1);
}

/** Cars are two circles, nose and tail, so they can run side by side. `kinematic` cars are immovable. */
export function collideCars(a, b, radius = 1.05) {
  if (Math.hypot(b.x - a.x, b.z - a.z) > radius * 2 + 2.4) return 0;
  let overlap = 0;
  let nx = 0;
  let nz = 0;
  for (const oa of BODY_OFFSETS) {
    for (const ob of BODY_OFFSETS) {
      const dx = b.x + Math.sin(b.yaw) * ob - a.x - Math.sin(a.yaw) * oa;
      const dz = b.z + Math.cos(b.yaw) * ob - a.z - Math.cos(a.yaw) * oa;
      const d = Math.hypot(dx, dz);
      if (radius * 2 - d > overlap && d > 0.001) {
        overlap = radius * 2 - d;
        nx = dx / d;
        nz = dz / d;
      }
    }
  }
  if (overlap <= 0) return 0;
  const shareA = a.kinematic ? 0 : b.kinematic ? 1 : 0.5;
  const shareB = b.kinematic ? 0 : 1 - shareA;
  a.x -= nx * overlap * shareA;
  a.z -= nz * overlap * shareA;
  b.x += nx * overlap * shareB;
  b.z += nz * overlap * shareB;
  const rv = (b.vx - a.vx) * nx + (b.vz - a.vz) * nz;
  if (rv >= 0) return 0;
  const impulse = -rv * 1.15;
  for (const [car, share, sign] of [[a, shareA, -1], [b, shareB, 1]]) {
    if (!share) continue;
    const ix = nx * impulse * share * sign;
    const iz = nz * impulse * share * sign;
    car.vx += ix;
    car.vz += iz;
    car.speed += ix * Math.sin(car.yaw) + iz * Math.cos(car.yaw);
    registerHit(car, clamp(-rv * 0.02, 0.01, 0.35));
  }
  return impulse;
}

/** Shared wall response: (nx, nz) points into the wall, `push` is the penetration depth. */
function slideAlongWall(car, nx, nz, push, heading) {
  car.x -= nx * push;
  car.z -= nz * push;
  const outward = car.vx * nx + car.vz * nz;
  if (outward > 0) {
    car.vx -= nx * outward * 1.15;
    car.vz -= nz * outward * 1.15;
    if (outward > 1.5) {
      registerHit(car, clamp(outward * 0.015, 0.01, 0.3));
      car.speed *= 1 - clamp(outward * 0.012, 0, 0.3);
    }
  }
  car.speed *= 0.998;
  // Ease the nose round to run along the wall rather than grinding to a halt against it.
  const dir = car.speed < 0 ? -1 : 1;
  const into = (Math.sin(car.yaw) * nx + Math.cos(car.yaw) * nz) * dir;
  if (into > 0) {
    let tangent = Math.atan2(-nz, nx);
    const reference = heading ?? car.yaw;
    if (Math.cos(tangent - reference) < 0) tangent += Math.PI;
    if (dir > 0 && Math.cos(tangent - car.yaw) > -0.5) car.yaw = wrapAngle(car.yaw + clamp(wrapAngle(tangent - car.yaw), -0.05, 0.05));
    car.speed *= 1 - 0.03 * into;
  }
}

export function collideBarrier(car, closest, halfWidth) {
  if (closest.distance <= halfWidth) return false;
  const nx = (car.x - closest.point.x) / (closest.distance || 1);
  const nz = (car.z - closest.point.z) / (closest.distance || 1);
  slideAlongWall(car, nx, nz, closest.distance - halfWidth, closest.heading);
  return true;
}

/** Car (as a circle) against a building footprint {x, z, w, d, yaw}. */
export function collideBox(car, box, radius = 1.3) {
  const dx = car.x - box.x;
  const dz = car.z - box.z;
  const reach = Math.hypot(box.w, box.d) / 2 + radius;
  if (dx * dx + dz * dz > reach * reach) return false;
  const c = Math.cos(box.yaw || 0);
  const s = Math.sin(box.yaw || 0);
  const lx = c * dx - s * dz;
  const lz = s * dx + c * dz;
  const px = box.w / 2 + radius - Math.abs(lx);
  const pz = box.d / 2 + radius - Math.abs(lz);
  if (px <= 0 || pz <= 0) return false;
  const nlx = px < pz ? -Math.sign(lx || 1) : 0;
  const nlz = px < pz ? 0 : -Math.sign(lz || 1);
  slideAlongWall(car, c * nlx + s * nlz, -s * nlx + c * nlz, Math.min(px, pz));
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
