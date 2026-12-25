export const STATES = [
  "Preparing",
  "Loading",
  "GridReady",
  "Countdown",
  "Racing",
  "Paused",
  "Finished",
  "Failed",
  "Results",
];

const ALLOWED = {
  Preparing: ["Loading", "Failed"],
  Loading: ["GridReady", "Failed"],
  GridReady: ["Countdown", "Failed"],
  Countdown: ["Racing", "Paused", "Failed"],
  Racing: ["Paused", "Finished", "Failed"],
  Paused: ["Racing", "Countdown", "Failed", "Results"],
  Finished: ["Results"],
  Failed: ["Results"],
  Results: [],
};

/** Where a race starts, how far it runs, and where its checkpoints sit (all in metres raced). */
export function makeCourse(spline, laps = 1, carCount = 1) {
  const rows = Math.max(1, Math.ceil(carCount / 2));
  const closed = spline.closed;
  const start = closed ? 0 : 14 + 9 * (rows - 1);
  const lapLength = closed ? spline.length : spline.length - 40 - start;
  const distance = closed ? lapLength * laps : lapLength;
  const perLap = closed ? 8 : 5;
  return { closed, start, lapLength, distance, perLap, laps: closed ? laps : 1, gateCount: perLap * (closed ? laps : 1) };
}

export function gateDistance(course, index) {
  return ((index + 1) * course.lapLength) / course.perLap;
}

/** Grid slot 0 is pole. Every slot is behind the start line and on the track. */
export function gridPose(spline, course, index) {
  const row = Math.floor(index / 2);
  const side = index % 2 === 0 ? -1 : 1;
  const s = spline.sample(course.start - 10 - row * 9);
  return { x: s.x - s.tz * side * 2.4, y: s.y, z: s.z + s.tx * side * 2.4, yaw: s.heading, along: s.dist };
}

export function createProgress(along, course) {
  let total = along - course.start;
  if (course.closed && total > course.lapLength / 2) total -= course.lapLength;
  return { last: along, total, finishTime: null };
}

/** Accumulates signed distance raced, so laps count for every car and reversing never gains ground. */
export function trackProgress(p, along, course) {
  let d = along - p.last;
  if (course.closed) {
    if (d > course.lapLength / 2) d -= course.lapLength;
    else if (d < -course.lapLength / 2) d += course.lapLength;
  }
  p.last = along;
  p.total += d;
  return p.total;
}

export function lapOf(p, course) {
  return Math.max(1, Math.min(course.laps, Math.floor(p.total / course.lapLength) + 1));
}

/** Finishers first, by time; everyone else by distance raced. */
export function compareProgress(a, b) {
  if (a.finishTime !== null || b.finishTime !== null) {
    return (a.finishTime ?? Infinity) - (b.finishTime ?? Infinity);
  }
  return b.total - a.total;
}

export function placeOf(progress, field) {
  let place = 1;
  for (const other of field) if (other !== progress && compareProgress(other, progress) < 0) place += 1;
  return place;
}

const MEDAL_PLACE = { gold: 1, silver: 2, bronze: 3, none: 4 };

/** Solo events have no rivals, so the medal decides which share of the purse is paid. */
export function soloPosition(medal) {
  return MEDAL_PLACE[medal] ?? 4;
}

/** Seconds for each medal. Explicit race data wins; otherwise it scales with course length. */
export function medalTimes(config) {
  const m = config.medals || {};
  const d = config.distance || 1900;
  return { gold: m.goldTime || d / 16, silver: m.silverTime || d / 13.5, bronze: m.bronzeTime || d / 11 };
}

export function createRace(config) {
  return {
    state: "Preparing",
    config,
    sessionId: config.sessionId,
    resultId: null,
    emitted: false,
    countdown: 3.2,
    time: 0,
    lap: 1,
    nextGate: 0,
    driftScore: 0,
    place: 1,
    eliminationTimer: config.eliminationInterval || 20,
    alive: true,
    failReason: null,
    medal: null,
  };
}

export function transition(race, next) {
  const ok = (ALLOWED[race.state] || []).includes(next);
  if (!ok) return false;
  race.state = next;
  return true;
}

export function startLoading(race) {
  return transition(race, "Loading");
}

export function markLoaded(race) {
  return transition(race, "GridReady");
}

export function startCountdown(race) {
  if (race.state === "GridReady") return transition(race, "Countdown");
  return false;
}

export function pauseRace(race) {
  if (race.state === "Racing" || race.state === "Countdown") return transition(race, "Paused");
  return false;
}

export function resumeRace(race) {
  if (race.state !== "Paused") return false;
  return transition(race, race.countdown > 0 && race.time === 0 ? "Countdown" : "Racing");
}

export function failRace(race, reason) {
  if (race.state === "Results" || race.state === "Finished") return false;
  race.failReason = reason;
  if (race.state !== "Failed") {
    if (race.state === "Paused") race.state = "Racing";
    if (!transition(race, "Failed")) race.state = "Failed";
  }
  return true;
}

export function finishRace(race) {
  if (race.state !== "Racing") return false;
  return transition(race, "Finished");
}

export function toResults(race) {
  if (race.state === "Finished" || race.state === "Failed") return transition(race, "Results");
  return false;
}

export function emitResult(race, payload) {
  if (race.emitted) return null;
  if (race.state !== "Results" && race.state !== "Finished" && race.state !== "Failed") return null;
  race.emitted = true;
  race.resultId = `${race.sessionId}:${Math.floor(payload.timeMs || 0)}`;
  if (race.state !== "Results") race.state = "Results";
  return { ...payload, sessionId: race.sessionId, resultId: race.resultId };
}

export function stepCountdown(race, dt) {
  if (race.state !== "Countdown") return false;
  race.countdown -= dt;
  if (race.countdown <= 0) {
    race.countdown = 0;
    transition(race, "Racing");
    return true;
  }
  return false;
}

export function medalFor(race, result) {
  const mode = race.config.mode;
  const medals = race.config.medals || {};
  if (mode === "drift") {
    if (result.driftScore >= (medals.gold || 6500)) return "gold";
    if (result.driftScore >= (medals.silver || 4000)) return "silver";
    if (result.driftScore >= (medals.bronze || 2000)) return "bronze";
    return "none";
  }
  if (mode === "time_trial" || mode === "checkpoint") {
    if (!result.finished) return "none";
    const t = result.timeMs / 1000;
    const limits = medalTimes(race.config);
    if (t <= limits.gold) return "gold";
    if (t <= limits.silver) return "silver";
    if (t <= limits.bronze) return "bronze";
    return "none";
  }
  if (result.finished === false) return "none";
  if (result.position === 1) return "gold";
  if (result.position === 2) return "silver";
  if (result.position === 3) return "bronze";
  return "none";
}
