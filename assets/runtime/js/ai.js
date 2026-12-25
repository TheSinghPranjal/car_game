import { clamp, wrapAngle } from "./math.js";
import { SURFACES } from "./physics.js";

export const DIFFICULTY = {
  beginner: { skill: 0.55, mistake: 0.18, look: 16, catchup: 0.08 },
  amateur: { skill: 0.68, mistake: 0.1, look: 20, catchup: 0.05 },
  pro: { skill: 0.8, mistake: 0.05, look: 24, catchup: 0.03 },
  elite: { skill: 0.9, mistake: 0.025, look: 28, catchup: 0.0 },
  expert: { skill: 0.97, mistake: 0.01, look: 32, catchup: 0.0 },
};

export const PERSONALITY = {
  aggressive: { brakeBias: 0.86, gap: 7, pass: 1.25, line: 0.4 },
  defensive: { brakeBias: 1.05, gap: 12, pass: 0.7, line: 0 },
  technical: { brakeBias: 1.0, gap: 10, pass: 0.9, line: -0.2 },
  balanced: { brakeBias: 0.96, gap: 10, pass: 1.0, line: 0.1 },
  beginner: { brakeBias: 1.18, gap: 14, pass: 0.5, line: 0.6 },
};

export function createAiState(opts) {
  return {
    difficulty: opts.difficulty || "amateur",
    personality: opts.personality || "balanced",
    stuck: 0,
    mistakeTimer: 0,
    passOffset: 0,
    seed: opts.seed || 1,
  };
}

export function driveAi(car, ai, spline, others, dt, rng) {
  const diff = DIFFICULTY[ai.difficulty] || DIFFICULTY.amateur;
  const pers = PERSONALITY[ai.personality] || PERSONALITY.balanced;
  const closest = spline.closest(car.x, car.z, car.along ?? null);
  // Look further ahead with speed, and less far into a bend, so nobody aims through the inside wall.
  const bendAhead = Math.max(spline.curvature(closest.along, 14), spline.curvature(closest.along + 10, 14));
  const reach = Math.min(diff.look, 7 + Math.max(0, car.speed) * 0.7);
  const look = Math.max(6, Math.min(reach, Math.sqrt(12 / Math.max(0.004, bendAhead))));
  const target = spline.sample(closest.along + look);
  // Each driver holds a lane; `passOffset` is metres to the left of the centreline.
  target.x += target.tz * ai.passOffset;
  target.z -= target.tx * ai.passOffset;
  const curve = spline.curvature(closest.along, 14);
  const grip = car.stats.grip * 9.5 * (SURFACES[car.surface]?.grip ?? 1);
  const pace = Math.min(0.88, diff.skill * pers.brakeBias);
  let cornerSpeed = Infinity;
  // Scan the braking zone: each bend ahead allows its own speed plus what can be shed before it.
  for (let ahead = 0; ahead <= 12 + car.speed * 1.8; ahead += 10) {
    const bend = spline.curvature(closest.along + ahead, 14);
    const limit = Math.sqrt(Math.max(20, grip / Math.max(0.004, bend))) * pace;
    cornerSpeed = Math.min(cornerSpeed, Math.sqrt(limit * limit + 2 * 5.5 * ahead));
  }

  let throttle = 1;
  let brake = 0;
  if (car.speed > cornerSpeed) {
    brake = clamp((car.speed - cornerSpeed) / 12, 0.15, 1);
    throttle = 0.05;
  }

  let desiredHeading = Math.atan2(target.x - car.x, target.z - car.z);
  const headingErr = wrapAngle(desiredHeading - car.yaw);
  let steer = clamp(headingErr * 1.6, -1, 1);

  if (closest.distance > 10) {
    const back = spline.sample(closest.along);
    desiredHeading = Math.atan2(back.x - car.x, back.z - car.z);
    steer = clamp(wrapAngle(desiredHeading - car.yaw) * 1.8, -1, 1);
    throttle = 0.45;
    brake = car.speed > 18 ? 0.3 : 0;
    ai.stuck += dt;
  } else {
    ai.stuck = Math.max(0, ai.stuck - dt);
  }

  if (Math.abs(car.speed) < 1.5 && throttle > 0.3) ai.stuck += dt * 2;

  let nearest = null;
  let nearestD = 999;
  let shy = 0;
  for (const o of others) {
    if (o === car) continue;
    const d = Math.hypot(o.x - car.x, o.z - car.z);
    const ahead = (o.x - car.x) * Math.sin(car.yaw) + (o.z - car.z) * Math.cos(car.yaw);
    const left = (o.x - car.x) * Math.cos(car.yaw) - (o.z - car.z) * Math.sin(car.yaw);
    if (Math.abs(ahead) < 5.5 && Math.abs(left) < 3.2) shy -= Math.sign(left || 1) * (3.2 - Math.abs(left));
    if (ahead > 0 && Math.abs(left) < 2.6 && d < nearestD) {
      nearestD = d;
      nearest = o;
    }
  }
  if (nearest && nearestD < pers.gap + car.speed * 0.25) {
    // Pass on whichever side of the car in front has more road.
    const theirs = spline.closest(nearest.x, nearest.z, nearest.along ?? null);
    const offset = (nearest.x - theirs.point.x) * Math.cos(theirs.heading) - (nearest.z - theirs.point.z) * Math.sin(theirs.heading);
    ai.passOffset = dampTo(ai.passOffset, clamp(offset - (Math.sign(offset) || 1) * 3.4, -3, 3), 2.5 * pers.pass, dt);
    // Lift only when actually closing in, so a packed grid still pulls away cleanly.
    if (nearestD < 7 && car.speed > nearest.speed - 0.5) {
      throttle *= 0.45;
      if (car.speed > nearest.speed + 1.5) brake = Math.max(brake, 0.3);
    }
  } else {
    ai.passOffset = dampTo(ai.passOffset, pers.line * 4, 0.5, dt);
  }
  steer = clamp(steer + clamp(shy, -2, 2) * 0.16, -1, 1);

  ai.mistakeTimer -= dt;
  if (ai.mistakeTimer <= 0 && rng() < diff.mistake * dt * 2) {
    ai.mistakeTimer = 0.4;
    steer += (rng() - 0.5) * 0.5;
    throttle *= 0.7;
  }

  if (diff.catchup > 0 && others[0] && others[0] !== car) {
    const player = others[0];
    const gap = Math.hypot(player.x - car.x, player.z - car.z);
    if (gap > 40) throttle = Math.min(1, throttle + diff.catchup);
  }

  const nitro = shouldUseNitro(car, ai, others, curve, cornerSpeed, throttle, brake);
  return { throttle, brake, steer, handbrake: 0, nitro };
}

export function shouldUseNitro(car, ai, others, curve, cornerSpeed, throttle, brake) {
  if ((car.nitroLeft ?? 0) < 12) return false;
  if (brake > 0.2 || throttle < 0.55) return false;
  if (car.speed < 12) return false;
  const straight = curve < 0.014 && car.speed >= cornerSpeed * 0.82;
  if (!straight) return false;

  const pers = ai.personality || "balanced";
  const diff = ai.difficulty || "amateur";
  let nearestAhead = null;
  let nearestD = 999;
  let player = others[0];
  for (const o of others) {
    if (o === car) continue;
    const ahead = (o.x - car.x) * Math.sin(car.yaw) + (o.z - car.z) * Math.cos(car.yaw);
    const d = Math.hypot(o.x - car.x, o.z - car.z);
    if (ahead > 0 && d < nearestD) {
      nearestD = d;
      nearestAhead = o;
    }
  }

  const chasingPack = nearestAhead && nearestD < 28;
  const playerAhead = player && player !== car
    ? (player.x - car.x) * Math.sin(car.yaw) + (player.z - car.z) * Math.cos(car.yaw) > 4
    : false;
  const playerGap = player && player !== car ? Math.hypot(player.x - car.x, player.z - car.z) : 0;
  const catchingPlayer = playerAhead && playerGap < 46;
  const beingPassed = player && player !== car
    ? (car.x - player.x) * Math.sin(player.yaw) + (car.z - player.z) * Math.cos(player.yaw) > 0
      && Math.hypot(player.x - car.x, player.z - car.z) < 16
      && player.speed > car.speed - 1
    : false;

  if (pers === "beginner") return car.nitroLeft > 40 && straight && car.speed > 16;
  if (pers === "defensive") return (beingPassed || catchingPlayer) && car.nitroLeft > 20;
  if (pers === "technical") return straight && curve < 0.008 && (chasingPack || catchingPlayer || car.nitroLeft > 70);
  if (pers === "aggressive") return chasingPack || catchingPlayer || beingPassed || car.nitroLeft > 55;
  if (diff === "expert" || diff === "elite") return chasingPack || catchingPlayer || beingPassed || car.nitroLeft > 78;
  return chasingPack || catchingPlayer || car.nitroLeft > 62;
}

function dampTo(c, t, lambda, dt) {
  return c + (t - c) * (1 - Math.exp(-lambda * dt));
}

export function recoverIfStuck(car, ai, spline) {
  if (ai.stuck < 4) return false;
  const c = spline.closest(car.x, car.z, car.along ?? null);
  const p = spline.sample(c.along);
  car.x = p.x;
  car.z = p.z;
  car.yaw = p.heading;
  car.speed *= 0.3;
  car.vx = 0;
  car.vz = 0;
  if (car.suspension) car.suspension.settled = false;
  ai.stuck = 0;
  return true;
}
