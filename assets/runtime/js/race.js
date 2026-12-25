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
    if (result.driftScore >= (medals.gold || 8000)) return "gold";
    if (result.driftScore >= (medals.silver || 5000)) return "silver";
    if (result.driftScore >= (medals.bronze || 2500)) return "bronze";
    return "none";
  }
  if (mode === "time_trial" || mode === "checkpoint") {
    const t = result.timeMs / 1000;
    if (t <= (medals.goldTime || 70)) return "gold";
    if (t <= (medals.silverTime || 90)) return "silver";
    if (t <= (medals.bronzeTime || 120)) return "bronze";
    return result.finished ? "bronze" : "none";
  }
  if (result.position === 1) return "gold";
  if (result.position === 2) return "silver";
  if (result.position === 3) return "bronze";
  return "none";
}
