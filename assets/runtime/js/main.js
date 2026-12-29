import * as THREE from "three";
import { mulberry32, hashString, wrapAngle, clamp } from "./math.js";
import { applyUpgrades, createVehicle, stepVehicle, collideCars, collideBarrier, collideBox } from "./physics.js";
import { createAiState, driveAi, recoverIfStuck } from "./ai.js";
import {
  createRace, startLoading, markLoaded, startCountdown, pauseRace, resumeRace, failRace, finishRace, toResults, emitResult, stepCountdown,
  medalFor, medalTimes, soloPosition, gridPose, gateDistance, createProgress, trackProgress, lapOf, placeOf,
} from "./race.js";
import { World } from "./world.js";
import { bakedReady, setTextureQuality } from "./render/baked.js";
import { buildCarMesh } from "./render/vehicles.js";
import { RaceCamera } from "./camera.js";
import { InputState } from "./input.js";
import { GameAudio } from "./audio.js";
import { ParticlePool } from "./particles.js";
import { createPost, disposePost } from "./render/post.js";
import { AtmosphereFx } from "./render/weather_fx.js";
import { TrafficView, CrowdView, seesCar } from "./render/movers.js";
import { Traffic } from "./traffic.js";
import { Crowd, crowdZones } from "./crowd.js";
import { disposeInstanced } from "./render/geo.js";
import { reflectWater } from "./render/water.js";
import { showInMirror } from "./render/reflection.js";
import { Studio } from "./render/studio.js";
import { HudMap } from "./hud_map.js";
import { LanLink } from "./lan.js";

const CONTRACT = 1;
const SOLO_MODES = ["time_trial", "drift", "checkpoint"];
const $ = (id) => document.getElementById(id);

const canvas = $("view");
const artMode = new URLSearchParams(location.search).has("art");
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: artMode, preserveDrawingBuffer: artMode, powerPreference: "high-performance" });
const MAX_RATIO = Math.min(window.devicePixelRatio || 1, 1.5);
let pixelRatio = MAX_RATIO;
renderer.info.autoReset = false;
renderer.setPixelRatio(pixelRatio);
renderer.setSize(window.innerWidth, window.innerHeight);

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(68, window.innerWidth / window.innerHeight, 0.25, 600);
const raceCam = new RaceCamera(camera);
const input = new InputState();
const audio = new GameAudio();

let catalog = null;
let world = null;
let particles = null;
let race = null;
let cars = [];
let meshes = [];
let aiStates = [];
let traffic = null;
let trafficView = null;
let crowd = null;
let crowdView = null;
let crowdActive = [];
let headlight = null;
let autopilot = null;
/** Drives the player's car on after the flag. */
let coolDown = null;
let mode = "idle";
let last = performance.now();
let acc = 0;
let telemetryAt = 0;
let pauseLatch = false;
let rng = mulberry32(1);
let launchPayload = null;
let launchId = 0;
let ready = false;
let studio = null;
let hudMap = null;
let units = "kmh";
let composer = null;
let atmosphere = null;
let teleported = true;
let frameAvg = 1 / 60;
let slowFor = 0;
let easing = 0;
/** True while `warmUp` draws: nitro flames and brake lights must show then, or their shaders compile at the first use. */
let warming = false;

function emit(type, payload = {}) {
  const msg = { v: CONTRACT, type, id: `${Date.now()}-${Math.random()}`, payload };
  try {
    window.StreetRushBridge?.postMessage(JSON.stringify(msg));
  } catch (_) {}
  try {
    if (window.parent && window.parent !== window) window.parent.postMessage(msg, "*");
  } catch (_) {}
  window.dispatchEvent(new CustomEvent("streetrush", { detail: msg }));
}

let catalogLoad = null;
function loadCatalog() {
  catalogLoad ??= (async () => {
    const names = ["cars", "cities", "tracks", "races", "rivals", "upgrades", "customization", "ranks"];
    const entries = await Promise.all(
      names.map(async (n) => {
        const res = await fetch(`./data/${n}.json`);
        if (!res.ok) throw new Error(`${n}.json: HTTP ${res.status}`);
        return [n, await res.json()];
      }),
    );
    catalog = Object.fromEntries(entries);
    return catalog;
  })();
  return catalogLoad;
}

function byId(list, id) {
  return list.find((x) => x.id === id);
}

function resolveCar(payload) {
  const def = byId(catalog.cars.cars, payload.carId) || catalog.cars.cars[0];
  const stats = applyUpgrades(def.stats, payload.upgrades || {}, catalog.upgrades, payload.customization || {}, catalog.customization);
  return { def, stats };
}

/** Rivals drive cars the event's rank allows, closest in power-to-weight to the player's. */
function pickOpponents(raceDef, playerStats) {
  const ranks = catalog.ranks.ranks.map((r) => r.id);
  const limit = ranks.indexOf(raceDef.requiredRank) + 1;
  const power = (s) => s.powerHp / s.massKg;
  return catalog.cars.cars
    .filter((c) => ranks.indexOf(c.requiredRank) <= limit)
    .map((c) => ({ c, gap: Math.abs(Math.log(power(c.stats) / power(playerStats))) }))
    .sort((a, b) => a.gap - b.gap)
    .map((x) => x.c);
}

function clearWorld() {
  LanLink.disconnect();
  world?.dispose();
  disposePost(composer);
  composer = null;
  atmosphere?.dispose();
  atmosphere = null;
  particles?.dispose();
  particles = null;
  // Traffic and spectators; the world has already freed its own.
  scene.traverse((o) => o.isInstancedMesh && disposeInstanced(o));
  scene.clear();
  studio = null;
  meshes = [];
  cars = [];
  aiStates = [];
  world = null;
  traffic = trafficView = crowd = crowdView = null;
  race = null;
}

async function launch(payload) {
  const id = ++launchId;
  ready = false;
  // The garage shows its own picture until the first frame, so only races need the text.
  $("loading").style.display = payload.mode === "showroom" ? "none" : "flex";
  $("pausePanel").style.display = "none";
  try {
    await loadCatalog();
    // Let the loading screen paint before the blocking build.
    await new Promise((r) => setTimeout(r, 30));
    // A newer launch arrived while this one was waiting; only the latest may build a world.
    if (id !== launchId) return;
    build(payload);
    // Compile every shader behind the loading screen so the countdown never stalls.
    if (studio) {
      last = performance.now();
      ready = true;
      // Two frames: one to draw the car, one for it to reach the screen.
      await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
      if (id === launchId) emit("session.loaded", { mode });
      return;
    }
    await bakedReady(renderer);
    if (id !== launchId) return;
    world.prepare(renderer);
    renderer.setRenderTarget(composer ? composer.passes[0].target : null);
    const compiled = renderer.compileAsync(scene, camera);
    renderer.setRenderTarget(null);
    await compiled;
    if (id !== launchId) return;
    warmUp();
    last = performance.now();
    ready = true;
    emit("session.loaded", { sessionId: launchPayload.sessionId, mode });
  } catch (err) {
    console.error(err);
    emit("session.error", { reason: "launch_failed", detail: String(err?.message || err) });
  } finally {
    if (id === launchId) $("loading").style.display = "none";
  }
}

/** Draws everything once behind the loading screen, seen or not, so nothing reaches the GPU for the first time mid-race. */
function warmUp() {
  const hidden = [];
  const culled = [];
  scene.traverse((o) => {
    if (!o.visible) hidden.push(o);
    if (o.frustumCulled) culled.push(o);
  });
  for (const o of hidden) o.visible = true;
  for (const o of culled) o.frustumCulled = false;
  // A race that starts at noon still meets its first wet road at dusk.
  if (composer?.mirror) composer.mirror.force = true;
  warming = true;
  drawFrame(0);
  warming = false;
  if (composer?.mirror) composer.mirror.force = false;
  for (const o of hidden) o.visible = false;
  for (const o of culled) o.frustumCulled = true;
  drawFrame(0);
}

function build(payload) {
  launchPayload = payload;
  clearWorld();
  mode = payload.mode || "race";
  rng = mulberry32(hashString(payload.sessionId || "local"));
  audio.setVolumes(payload.masterVolume ?? 0.7, payload.musicVolume ?? 0.35);
  audio.setPaused(false);
  const controls = payload.controls || {};
  input.release();
  input.scheme = controls.scheme || "buttons";
  input.sensitivity = controls.sensitivity ?? 1;
  input.deadZone = controls.deadZone ?? 0.08;
  applyControlLayout(controls, payload.transmission);
  raceCam.setMode(payload.camera || "chase");

  const graphics = payload.graphicsPreset || "high";
  const city = byId(catalog.cities.cities, payload.cityId) || catalog.cities.cities[0];
  const track = byId(catalog.tracks.tracks, payload.trackId) || catalog.tracks.tracks.find((t) => t.cityId === city.id);
  const raceDef = payload.raceId ? byId(catalog.races.races, payload.raceId) : null;
  const free = mode === "freedrive";

  const player = resolveCar(payload);
  units = payload.units === "mph" ? "mph" : "kmh";
  $("hud").style.setProperty("--hud", String(clamp(Number(payload.hudScale) || 1, 0.8, 1.3)));
  raceCam.distance = clamp(Number(payload.cameraDistance) || 1, 0.75, 1.5);
  document.body.dataset.mode = mode;
  if (mode === "showroom") {
    $("hud").style.display = "none";
    studio = new Studio(renderer);
    studio.setCar(player.def, { ...payload.customization, paint: payload.customization?.paint || player.def.paints[0] });
    return;
  }
  const opponents = [];
  let slot = 0;
  if (mode === "lan") {
    // Everyone receives the same peer list, so its order is the grid order on every phone.
    (payload.lan?.peers || []).forEach((peer, i) => {
      if (peer.id === payload.lan.playerId) {
        slot = i;
        return;
      }
      const def = byId(catalog.cars.cars, peer.carId) || catalog.cars.cars[0];
      opponents.push({ def, stats: def.stats, name: peer.name || "Friend", remote: true, peerId: peer.id, slot: i });
    });
  } else if (mode === "race" && raceDef && !SOLO_MODES.includes(raceDef.mode)) {
    const rival = raceDef.rivalId ? byId(catalog.rivals.rivals, raceDef.rivalId) : null;
    const pool = pickOpponents(raceDef, player.stats);
    for (let i = 0; i < (raceDef.opponents || 0); i++) {
      const def = (rival && byId(catalog.cars.cars, rival.carId)) || pool[i % Math.min(pool.length, 4)];
      opponents.push({
        def,
        stats: applyUpgrades(def.stats, {}, catalog.upgrades, {}, catalog.customization),
        personality: rival?.personality || ["aggressive", "defensive", "technical", "balanced", "beginner"][i % 5],
        difficulty: rival?.difficulty || raceDef.difficulty,
        name: rival?.name || `Racer ${i + 2}`,
      });
    }
    // Career races start from the back row, so there is somebody to overtake.
    slot = opponents.length;
    opponents.forEach((op, i) => (op.slot = i));
  }

  setTextureQuality(graphics);
  world = new World(scene, {
    city, track, graphics, renderer,
    timeOfDay: payload.timeOfDay || "day",
    cycle: payload.dayNightCycle !== false,
    laps: raceDef?.laps || 1,
    carCount: 1 + opponents.length,
    open: free,
  });
  particles = new ParticlePool(scene, world.preset.particles);
  atmosphere = new AtmosphereFx(scene, Math.max(40, world.preset.particles), payload.timeOfDay || "day");

  const spawn = (stats, def, look, index, extra) => {
    const pose = gridPose(world.spline, world.course, index);
    const car = Object.assign(createVehicle(stats, pose), extra);
    car.along = pose.along;
    car.progress = createProgress(pose.along, world.course);
    car.groundAt = (x, z) => world.groundAt(x, z, car.along);
    car.y = world.groundAt(car.x, car.z);
    cars.push(car);
    const mesh = buildCarMesh(def, look);
    scene.add(mesh);
    meshes.push(mesh);
    return car;
  };
  const look = { ...(payload.customization || {}) };
  if (!look.paint) look.paint = player.def.paints[0];
  spawn(player.stats, player.def, look, slot, { name: "Player", isPlayer: true });
  opponents.forEach((op, i) => {
    spawn(op.stats, op.def, { paint: op.def.paints[(i + 1) % op.def.paints.length] }, op.slot, { name: op.name, remote: !!op.remote, peerId: op.peerId });
    aiStates.push(createAiState({ difficulty: op.difficulty, personality: op.personality, seed: i + 2 }));
  });

  coolDown = createAiState({ difficulty: "amateur", personality: "balanced" });
  autopilot = payload.autopilot ? createAiState({ difficulty: "expert", personality: "balanced" }) : null;
  headlight = new THREE.SpotLight(0xfff0d8, 0, 60, 0.5, 0.6, 1.2);
  scene.add(headlight, headlight.target);

  {
    const starters = ["city_hatch", "street_mini", "urban_sprint"].map((c) => byId(catalog.cars.cars, c)).filter(Boolean);
    traffic = new Traffic(world.lanes, world.preset.traffic, mulberry32(hashString(`${track.id}:traffic`)));
    trafficView = new TrafficView(scene, traffic, starters);
    const band = [world.half + 2.7, world.half + 5.6];
    crowd = new Crowd(world.spline, crowdZones(world.spline, world.course), world.preset.crowd, band, mulberry32(hashString(`${track.id}:crowd`)));
    crowdView = new CrowdView(scene, crowd);
  }
  if (free && city.id === "neon_bay") {
    const have = new Set(payload.collected || []);
    world.addTokens([0, 1, 2].map((i) => ({ id: `${city.id}_token_${i + 1}`, slot: i })).filter((t) => !have.has(t.id)));
  }

  if (mode === "lan" && payload.lan?.url) LanLink.connect(payload.lan);
  composer = createPost(renderer, scene, camera, graphics, { lighting: world.lighting, headlight, motionBlur: payload.motionBlur !== false });
  showInMirror(scene);
  composer?.mirror?.track(world.root);
  easing = 0;
  world.updateStreaming(cars[0].x, cars[0].z, Infinity);
  raceCam.snap(cars[0]);
  teleported = true;
  acc = 0;
  slowFor = 0;
  hudMap = new HudMap($("map"), world.spline);
  $("hud").style.display = "block";
  $("controls").style.display = "block";
  $("countdown").style.display = "none";
  $("msg").textContent = "";
  $("lap").style.display = free ? "none" : "block";
  $("place").style.display = free || SOLO_MODES.includes(raceDef?.mode) ? "none" : "block";
  race = createRace({
    sessionId: payload.sessionId || `local-${Date.now()}`,
    mode: raceDef?.mode || (free ? "freedrive" : "sprint"),
    laps: world.course.laps,
    distance: world.course.distance,
    medals: raceDef?.medals || {},
    timeLimitSec: raceDef?.timeLimitSec || 0,
    raceId: raceDef?.id || null,
  });
  if (race.config.mode === "checkpoint" && race.config.timeLimitSec) {
    // Part of the limit is on the clock at the start; each gate adds the rest.
    const gates = world.course.gateCount;
    const opening = Math.max(0.4, 1.6 / gates);
    race.deadline = race.config.timeLimitSec * opening;
    race.gateBonus = (race.config.timeLimitSec * (1 - opening)) / Math.max(1, gates - 1);
  }
  startLoading(race);
  markLoaded(race);
  startCountdown(race);
  if (free) race.countdown = 0.01;
}

function placeOfCar(car) {
  return placeOf(car.progress, cars.map((c) => c.progress));
}

function setPaused(paused) {
  if (!race) return;
  const changed = paused ? pauseRace(race) : resumeRace(race);
  if (!changed) return;
  input.release();
  audio.setPaused(paused);
  $("pausePanel").style.display = paused ? "flex" : "none";
  emit(paused ? "session.paused" : "session.resumed", {});
}

function restart() {
  if (launchPayload) launch({ ...launchPayload, sessionId: `${String(launchPayload.sessionId).split("-r")[0]}-r${Date.now()}` });
}

/**
 * Drift points build in a chain. Holding the slide raises the multiplier, straightening up
 * banks the chain, and touching a wall or car throws it away.
 */
function stepDrift(player, dt) {
  const d = (race.drift ??= { points: 0, held: 0, grace: 0, hits: player.collisions });
  if (player.collisions > d.hits) {
    d.hits = player.collisions;
    if (d.points > 50 && race.config.mode === "drift") race.notice = { text: "COMBO LOST", until: race.time + 1.2 };
    d.points = d.held = d.grace = 0;
    return;
  }
  if (player.drifting && Math.abs(player.speed) > 5) {
    d.held += dt;
    d.grace = 0.8;
    d.points += player.slip * Math.abs(player.speed) * dt * 18;
  } else if (d.points > 0) {
    d.grace -= dt;
    if (d.grace <= 0) bankDrift();
  }
}

const driftCombo = () => Math.min(4, 1 + Math.floor((race.drift?.held || 0) / 1.5) * 0.5);

function bankDrift() {
  const d = race.drift;
  if (!d) return;
  race.driftScore += d.points * driftCombo();
  d.points = d.held = 0;
}

function eliminateLast() {
  let worst = 0;
  for (let i = 1; i < cars.length; i++) if (cars[i].progress.total < cars[worst].progress.total) worst = i;
  if (worst === 0) {
    failRace(race, "eliminated");
    complete(false);
    return;
  }
  scene.remove(meshes[worst]);
  cars.splice(worst, 1);
  meshes.splice(worst, 1);
  aiStates.splice(worst - 1, 1);
  race.notice = { text: "LAST PLACE ELIMINATED", until: race.time + 2 };
  if (cars.length === 1) complete(true);
}

function updateRaceLogic(dt) {
  if (!race) return;
  const banner = $("countdown");
  if (race.state === "Countdown") {
    const before = Math.ceil(race.countdown);
    const go = stepCountdown(race, dt);
    banner.style.display = "flex";
    banner.textContent = race.countdown > 0.2 ? String(Math.ceil(race.countdown)) : "GO";
    if (go) {
      banner.style.display = "none";
      audio.blip(880, 0.2);
      emit("session.started", { sessionId: race.sessionId });
    } else if (Math.ceil(race.countdown) !== before) {
      audio.blip(440, 0.1);
    }
    return;
  }
  banner.style.display = "none";
  if (race.state !== "Racing") return;
  race.time += dt;
  const { course } = world;
  const player = cars[0];

  for (const car of cars) {
    const p = car.progress;
    const total = trackProgress(p, car.along, course);
    if (p.finishTime === null && total >= course.distance && race.config.mode !== "freedrive") p.finishTime = race.time;
  }
  stepDrift(player, dt);

  const err = Math.abs(wrapAngle(player.trackHeading - player.yaw));
  let note = race.notice && race.time < race.notice.until ? race.notice.text : "";
  if (err > 2.2 && player.speed > 6 && race.config.mode !== "freedrive") note = "WRONG WAY";
  $("msg").textContent = note;

  if (race.config.mode === "freedrive") {
    for (const t of world.tokens) {
      if (!t.mesh.visible || Math.hypot(player.x - t.x, player.z - t.z) > 3) continue;
      t.mesh.visible = false;
      audio.blip(1180, 0.25);
      race.notice = { text: "TOKEN COLLECTED", until: race.time + 2 };
      emit("session.token", { id: t.id });
    }
    return;
  }

  const lap = lapOf(player.progress, course);
  if (lap > race.lap) {
    const split = race.time - (race.lapStart || 0);
    race.bestLap = Math.min(race.bestLap ?? Infinity, split);
    race.lapStart = race.time;
    race.lap = lap;
    race.notice = { text: lap === course.laps ? "FINAL LAP" : `LAP ${lap}`, until: race.time + 2 };
  }
  while (race.nextGate < course.gateCount && player.progress.total >= gateDistance(course, race.nextGate)) {
    race.nextGate += 1;
    audio.blip(720, 0.08);
    if (race.deadline && race.nextGate < course.gateCount) {
      race.deadline += race.gateBonus;
      race.notice = { text: `+${race.gateBonus.toFixed(1)}s`, until: race.time + 1.2 };
    }
  }

  if (race.config.mode === "checkpoint" && race.deadline && race.time > race.deadline) {
    failRace(race, "timeout");
    complete(false);
    return;
  }
  if (race.config.mode === "drift" && race.time > 60) {
    complete(true);
    return;
  }
  if (race.config.mode === "elimination") {
    race.eliminationTimer -= dt;
    if (race.eliminationTimer <= 0) {
      race.eliminationTimer = 20;
      eliminateLast();
      if (race.state !== "Racing") return;
    }
  }
  if (player.progress.finishTime !== null) complete(true);
}

function complete(finished) {
  if (!race || race.emitted) return;
  if (finished) bankDrift();
  if (finished) finishRace(race);
  else if (race.state !== "Failed") failRace(race, race.failReason || "dnf");
  toResults(race);
  const player = cars[0];
  const result = {
    raceId: race.config.raceId,
    mode: race.config.mode,
    finished,
    reason: race.failReason,
    position: finished ? placeOfCar(player) : cars.length,
    timeMs: Math.round(race.time * 1000),
    bestLapMs: Math.round(Math.min(race.bestLap ?? Infinity, race.time - (race.lapStart || 0)) * 1000),
    driftScore: Math.round(race.driftScore),
    topSpeed: Math.round(player.topSpeed),
    collisions: player.collisions,
    usedNitro: player.usedNitro,
    distance: Math.round(player.distance),
  };
  result.medal = medalFor(race, result);
  if (SOLO_MODES.includes(race.config.mode)) result.position = soloPosition(result.medal);
  const emitted = emitResult(race, result);
  if (emitted) {
    audio.blip(finished ? 988 : 220, 0.3);
    $("msg").textContent = finished ? "FINISH" : { timeout: "OUT OF TIME", eliminated: "ELIMINATED" }[race.failReason] || "";
    raceCam.setMode("cinematic");
    $("controls").style.display = "none";
    emit(finished ? "session.raceCompleted" : "session.raceFailed", emitted);
  }
}

const LOCKED = ["Countdown", "GridReady"];
const OVER = ["Results", "Finished", "Failed"];

function stepSim(dt) {
  if (!world || !cars.length) return;
  const sample = input.sample();
  if (sample.pause && !pauseLatch) setPaused(race?.state !== "Paused");
  pauseLatch = sample.pause;
  if (!race || race.state === "Paused") return;

  const over = OVER.includes(race.state);
  const locked = LOCKED.includes(race.state);
  const free = mode === "freedrive";
  const env = {
    preset: launchPayload?.handlingPreset || "balanced",
    transmission: launchPayload?.transmission || "auto",
    damageDecay: true,
  };

  cars.forEach((car, i) => {
    if (car.remote) {
      LanLink.applyRemote(car, dt);
      const c = world.spline.closest(car.x, car.z, car.along);
      car.along = c.along;
      car.y = car.groundAt(car.x, car.z);
      return;
    }
    const near = world.spline.closest(car.x, car.z, car.along);
    // The player steers in screen terms; a positive physics steer turns the nose to the left.
    const cmd = car.isPlayer && (autopilot || over) ? driveAi(car, autopilot || coolDown, world.spline, cars, dt, rng) : car.isPlayer ? { ...sample, steer: -sample.steer } : locked ? {} : driveAi(car, aiStates[i - 1], world.spline, cars, dt, rng);
    // Past the flag of a point-to-point road there is nowhere left to drive.
    if (over && !world.spline.closed) Object.assign(cmd, { throttle: 0, brake: car.speed > 1 ? 0.45 : 0, nitro: false });
    stepVehicle(car, cmd, dt, {
      ...env,
      preset: car.isPlayer ? env.preset : "sport",
      transmission: car.isPlayer ? env.transmission : "auto",
      surface: world.surfaceAt(car.x, car.z, car.along),
      controlsLocked: locked,
      assistHeading: near.heading,
      groundAt: car.groundAt,
    });
    const after = world.spline.closest(car.x, car.z, car.along);
    car.along = after.along;
    car.trackHeading = after.heading;
    if (!free) collideBarrier(car, after, world.trackLimit);
    else for (const box of world.boxes) collideBox(car, box);
    if (!car.isPlayer && !locked) recoverIfStuck(car, aiStates[i - 1], world.spline);
  });

  for (let pass = 0; pass < 2; pass++) {
    for (let i = 0; i < cars.length; i++) {
      for (let j = i + 1; j < cars.length; j++) collideCars(cars[i], cars[j]);
      if (cars[i].isPlayer && traffic) for (const t of traffic.cars) collideCars(cars[i], t);
    }
  }
  traffic?.update(dt, cars);

  const player = cars[0];
  if (player.drifting) particles.burst(player.x, player.y + 0.2, player.z, 2, "#cccccc");
  for (const car of cars) {
    if (car.nitro) particles.burst(car.x - Math.sin(car.yaw) * 2, car.y + 0.4, car.z - Math.cos(car.yaw) * 2, car.isPlayer ? 3 : 2, "#3da9fc");
  }
  if (Math.abs(player.speed) > 5 && (player.surface === "sand" || player.surface === "snow")) {
    particles.burst(player.x, player.y + 0.1, player.z, 1, player.surface === "snow" ? "#eef6ff" : "#c2a36b");
  }
  updateRaceLogic(dt);
}

function syncMeshes(dt) {
  for (let i = 0; i < cars.length; i++) {
    const car = cars[i];
    const mesh = meshes[i];
    const s = car.suspension;
    mesh.position.set(car.x, car.y, car.z);
    mesh.rotation.set(s.pitch, car.yaw, s.roll);
    if (mesh.userData.flame) mesh.userData.flame.visible = warming || !!car.nitro;
    mesh.userData.brakes.visible = warming || (car.brake > 0.15 && car.speed > 0.5);
    mesh.userData.wheels.forEach((hub, k) => {
      hub.userData.restY ??= hub.position.y;
      hub.position.y = hub.userData.restY + clamp(s.wheels[k], -0.12, 0.1);
      if (k < 2) hub.rotation.y = car.steer * 0.42;
      hub.userData.spin.rotation.x += (car.speed / mesh.userData.dims.wheel) * dt;
    });
    mesh.updateMatrixWorld(true);
  }
  const p = cars[0];
  if (headlight && p) {
    const hx = Math.sin(p.yaw);
    const hz = Math.cos(p.yaw);
    headlight.intensity = 190 * world.lighting.state.glow;
    headlight.position.set(p.x + hx * 1.8, p.y + 0.75, p.z + hz * 1.8);
    headlight.target.position.set(p.x + hx * 20, p.y - 0.6, p.z + hz * 20);
    headlight.target.updateMatrixWorld();
  }
}

function clock(t) {
  return `${Math.floor(t / 60)}:${(t % 60).toFixed(2).padStart(5, "0")}`;
}

function updateHud() {
  if (!cars[0] || !race) return;
  const p = cars[0];
  const c = race.config;
  const course = world.course;
  const speed = Math.abs(p.speed) * (units === "mph" ? 2.237 : 3.6);
  $("speed").textContent = String(Math.round(speed));
  $("unit").textContent = units === "mph" ? "MPH" : "KM/H";
  $("gear").textContent = p.speed < -0.5 ? "R" : String(p.gear);
  $("rpm").style.setProperty("--v", clamp(((p.rpm || 0) - 700) / 6300, 0, 1).toFixed(3));
  const place = placeOfCar(p);
  $("placeNum").textContent = String(place);
  $("placeOf").textContent = `/${cars.length}`;
  const drift = race.drift;
  const chain = c.mode === "drift" && drift?.points > 20;
  $("lap").textContent = c.mode === "drift" ? `${Math.round(race.driftScore)} PTS`
    : c.mode === "checkpoint" ? `GATE ${race.nextGate}/${course.gateCount}`
      : c.mode === "elimination" ? `OUT IN ${Math.ceil(race.eliminationTimer)}s`
        : course.closed ? `LAP ${lapOf(p.progress, course)}/${c.laps}`
          : `${Math.max(0, Math.round(course.distance - p.progress.total))} M`;
  $("timer").textContent = race.deadline ? clock(Math.max(0, race.deadline - race.time))
    : c.mode === "drift" ? clock(Math.max(0, 60 - race.time)) : clock(race.time);
  $("timer").classList.toggle("low", !!race.deadline && race.deadline - race.time < 8);
  $("goal").textContent = c.mode === "time_trial" ? `GOLD ${clock(medalTimes(c).gold)}` : c.mode === "drift" ? `GOLD ${c.medals.gold}` : "";
  $("combo").style.display = chain ? "block" : "none";
  if (chain) $("combo").textContent = `${Math.round(drift.points)}  ×${driftCombo().toFixed(1)}`;
  $("progress").style.setProperty("--v", clamp(p.progress.total / course.distance, 0, 1).toFixed(3));
  $("nitroFill").style.width = `${clamp(p.nitroLeft, 0, 100)}%`;
  $("btnNitro").classList.toggle("empty", p.nitroLeft < 1);
  $("btnNitro").classList.toggle("active", !!p.nitro);
  hudMap?.draw(cars, world.tokens);
}

/** Lowers quality a step at a time when a device cannot keep up, instead of letting the race stutter. */
function adaptResolution(dt) {
  frameAvg += (dt - frameAvg) * 0.05;
  slowFor = frameAvg > 1 / 50 ? slowFor + dt : 0;
  if (slowFor < 1.5) return;
  slowFor = 0;
  EASE[easing++]?.();
}

function dropResolution() {
  pixelRatio = Math.max(0.6, pixelRatio * 0.85);
  renderer.setPixelRatio(pixelRatio);
  composer?.setPixelRatio(pixelRatio);
}

/** What to give up, in order, each time the frame rate stays low: the least noticeable first. */
const EASE = [
  dropResolution,
  () => composer?.mirror && (composer.mirror.scale *= 0.6),
  dropResolution,
  () => composer?.shafts && (composer.shafts.enabled = false),
  () => composer?.mirror && (composer.mirror.enabled = false),
  dropResolution,
  dropResolution,
];

function frame(now) {
  requestAnimationFrame(frame);
  const elapsed = (now - last) / 1000;
  const dt = Math.min(0.1, Math.max(0, elapsed));
  last = now;
  if (!ready) return;
  if (studio) {
    if (!document.hidden) studio.render(dt, window.innerWidth / window.innerHeight);
    return;
  }
  const paused = race?.state === "Paused" || document.hidden;
  const step = 1 / 60;
  acc = Math.min(acc + dt, 0.1);
  while (acc >= step) {
    stepSim(step);
    acc -= step;
  }
  drawFrame(paused ? 0 : dt, now);
  if (!document.hidden && elapsed < 0.5) adaptResolution(dt);
}

/** Advances everything visual by `live` seconds (0 while paused) and renders. */
function drawFrame(live, now = performance.now()) {
  const focus = cars[0];
  world.updateStreaming(focus.x, focus.z);
  syncMeshes(live);
  if (live) raceCam.update(focus, live);
  camera.updateMatrixWorld();
  world.update(live, focus, camera, warming);
  const view = world.visibility;
  for (let i = 1; i < cars.length; i++) meshes[i].visible = warming || seesCar(view, cars[i], cars[i].y);
  if (live) {
    if (crowd) crowdActive = crowd.update(live, [...cars, ...traffic.cars], focus);
    atmosphere?.update(live, focus);
    particles?.update(live, 1 - world.lighting.state.glow * 0.8);
    trafficView?.sync((x, z) => world.groundAt(x, z), view);
    crowdView?.sync(crowdActive, (x, z) => world.groundAt(x, z), view);
  }
  LanLink.sendPose(focus);
  audio.updateEngine(focus.rpm, focus.throttle, focus.slip);
  updateHud();
  if (now - telemetryAt > 100 && race) {
    telemetryAt = now;
    emit("session.telemetry", {
      x: focus.x, z: focus.z, speed: focus.speed, place: placeOfCar(focus), lap: lapOf(focus.progress, world.course), state: race.state, distance: focus.distance,
    });
  }
  renderer.info.reset();
  reflectWater(world.water, renderer, scene, camera);
  if (composer) {
    const { bloom, bloomFrom } = world.lighting.state;
    composer.bloom.strength = bloom;
    composer.bloom.threshold = bloomFrom;
    const road = world.spline.sample(focus.along);
    composer.mirror?.render({ x: road.x, y: world.roadHeight(focus.along) + world.roadLift, z: road.z }, road.tx, road.tz, (world.roadHeight(focus.along + 8) - world.roadHeight(focus.along)) / 8);
    if (composer.motionBlur) {
      composer.motionBlur.enabled = live > 0;
      const near = meshes.map((m, i) => ({ m, d: i ? m.position.distanceToSquared(camera.position) : -1 })).sort((a, b) => a.d - b.d).map((x) => x.m);
      composer.motionBlur.track(near, live, teleported);
    }
    composer.render();
  } else {
    renderer.setRenderTarget(null);
    renderer.render(scene, camera);
  }
  teleported = false;
}

function handleMessage(data) {
  let msg = data;
  if (typeof data === "string") {
    try {
      msg = JSON.parse(data);
    } catch {
      return;
    }
  }
  // Other scripts and extensions also post to this window; only session messages are ours.
  if (typeof msg?.type !== "string" || !msg.type.startsWith("session.")) return;
  if (msg.v !== CONTRACT) {
    emit("session.error", { reason: "bad_contract" });
    return;
  }
  const p = msg.payload || {};
  switch (msg.type) {
    case "session.launch":
    case "session.showroom":
      audio.unlock();
      launch(p);
      break;
    case "session.setLook": {
      // Garage preview: swap car or parts without rebuilding the room.
      const def = catalog && byId(catalog.cars.cars, p.carId);
      if (studio && def) studio.setCar(def, { ...p.customization, paint: p.customization?.paint || def.paints[0] });
      break;
    }
    case "session.start":
      if (race) startCountdown(race);
      break;
    case "session.pause":
      setPaused(true);
      break;
    case "session.resume":
      setPaused(false);
      break;
    case "session.restart":
      restart();
      break;
    case "session.exit":
      if (race) failRace(race, "exit");
      LanLink.disconnect();
      audio.setPaused(true);
      emit("session.raceFailed", { reason: "exit", sessionId: launchPayload?.sessionId });
      break;
    case "session.setCamera":
      raceCam.setMode(p.mode);
      break;
    case "session.setControls":
      input.scheme = p.scheme || input.scheme;
      input.sensitivity = p.sensitivity ?? input.sensitivity;
      break;
    default:
      break;
  }
}

window.streetRushReceive = (data) => {
  // A WebView only reports that a script failed, not why, so send the reason over the bridge.
  try {
    handleMessage(data);
  } catch (err) {
    emit("session.error", { reason: "message_failed", detail: String(err?.stack || err) });
  }
};
window.addEventListener("message", (e) => handleMessage(e.data));
/** Read-only snapshot for tests and profiling. */
window.streetRushDebug = () => ({
  mode,
  state: race?.state,
  hour: world?.lighting.hour,
  calls: renderer.info.render.calls,
  triangles: renderer.info.render.triangles,
  modules: world?.moduleCount,
  shown: world?.batch.shownCount,
  items: world?.batch.items.length,
  treeCards: world?.trees.cardCount,
  particles: particles?.alive,
  probes: world?.gi.total,
  giSweeps: world?.gi.sweeps,
  pixelRatio,
  easing,
  frameMs: frameAvg * 1000,
  cars: cars.map((c) => ({ name: c.name, x: c.x, y: c.y, z: c.z, yaw: c.yaw, speed: c.speed, total: c.progress.total, pitch: c.suspension.pitch, roll: c.suspension.roll, wheels: [...c.suspension.wheels], hits: c.collisions })),
  traffic: traffic?.cars.map((c) => ({ x: c.x, z: c.z, speed: c.speed })),
  crowd: crowdActive.length,
});

function applyControlLayout(controls, transmission) {
  const root = $("controls");
  root.dataset.manual = transmission === "manual" ? "1" : "0";
  root.dataset.layout = controls.layout || "standard";
  root.dataset.size = controls.size || "normal";
  root.dataset.height = controls.height || "normal";
  const buttons = (controls.scheme || "buttons") === "buttons";
  document.getElementById("steerPad").style.display = buttons ? "block" : "none";
  document.getElementById("wheel").style.display = controls.scheme === "wheel" ? "block" : "none";
}

function bindHold(id, key, value) {
  const el = document.getElementById(id);
  const held = new Set();
  const sync = () => input.setTouch({ [key]: held.size ? value : 0 });
  el.addEventListener("pointerdown", (e) => {
    el.setPointerCapture(e.pointerId);
    held.add(e.pointerId);
    sync();
  });
  const release = (e) => {
    held.delete(e.pointerId);
    sync();
  };
  el.addEventListener("pointerup", release);
  el.addEventListener("pointercancel", release);
}
bindHold("btnGas", "throttle", 1);
bindHold("btnBrake", "brake", 1);
bindHold("btnNitro", "nitro", 1);
bindHold("btnHb", "handbrake", 1);

const steerPad = document.getElementById("steerPad");
const steerThumb = document.getElementById("steerThumb");
function setSteerFromEvent(e) {
  const r = steerPad.getBoundingClientRect();
  const x = ((e.clientX - r.left) / r.width) * 2 - 1;
  const steer = Math.max(-1, Math.min(1, x));
  input.setTouch({ steer });
  const travel = Math.max(8, r.width / 2 - steerThumb.offsetWidth / 2 - 8);
  steerThumb.style.left = `${r.width / 2 - steerThumb.offsetWidth / 2 + steer * travel}px`;
}
steerPad.addEventListener("pointerdown", (e) => {
  steerPad.setPointerCapture(e.pointerId);
  setSteerFromEvent(e);
});
steerPad.addEventListener("pointermove", (e) => {
  if (steerPad.hasPointerCapture(e.pointerId)) setSteerFromEvent(e);
});
function resetSteer() {
  input.setTouch({ steer: 0 });
  steerThumb.style.left = "";
}
for (const [id, dir] of [["btnL", -1], ["btnR", 1]]) $(id).addEventListener("pointerdown", () => (input.shift = dir));
steerPad.addEventListener("pointerup", resetSteer);
steerPad.addEventListener("pointercancel", resetSteer);
$("pauseBtn").addEventListener("click", () => setPaused(race?.state !== "Paused"));
$("resumeBtn").addEventListener("click", () => setPaused(false));
$("restartBtn").addEventListener("click", restart);
$("quitBtn").addEventListener("click", () => emit("session.quit", {}));

const fingers = new Map();
canvas.addEventListener("pointerdown", (e) => {
  if (!studio) return;
  canvas.setPointerCapture(e.pointerId);
  fingers.set(e.pointerId, e);
});
canvas.addEventListener("pointermove", (e) => {
  const from = fingers.get(e.pointerId);
  if (!studio || !from) return;
  if (fingers.size === 1) studio.drag(e.clientX - from.clientX, e.clientY - from.clientY);
  else {
    const other = [...fingers.values()].find((f) => f.pointerId !== e.pointerId);
    const gap = (p) => Math.hypot(p.clientX - other.clientX, p.clientY - other.clientY) || 1;
    studio.zoomBy(gap(from) / gap(e));
  }
  fingers.set(e.pointerId, e);
});
for (const type of ["pointerup", "pointercancel"]) canvas.addEventListener(type, (e) => fingers.delete(e.pointerId));
canvas.addEventListener("wheel", (e) => studio?.zoomBy(e.deltaY > 0 ? 1.06 : 0.94), { passive: true });

/** Used by tool/render_art.mjs: a car on a transparent background, as a data URL. */
window.streetRushArt = (carId, paint, yaw = 0.72, zoom = 0.88) => {
  const art = new Studio(renderer, { backdrop: false });
  const def = byId(catalog.cars.cars, carId);
  art.setCar(def, { paint });
  art.zoom = zoom;
  art.yaw = yaw;
  art.pitch = 0.16;
  art.spin = 0;
  renderer.setClearColor(0, 0);
  art.render(0, window.innerWidth / window.innerHeight);
  const out = document.createElement("canvas");
  out.width = canvas.width;
  out.height = canvas.height;
  const g = out.getContext("2d");
  g.drawImage(canvas, 0, 0);
  return g.getImageData(0, 0, out.width, out.height);
};

const wheel = document.getElementById("wheel");
wheel.addEventListener("pointerdown", (e) => wheel.setPointerCapture(e.pointerId));
wheel.addEventListener("pointermove", (e) => {
  if (e.buttons === 0 && e.pointerType !== "touch") return;
  const r = wheel.getBoundingClientRect();
  const x = (e.clientX - (r.left + r.width / 2)) / (r.width / 2);
  input.setTouch({ steer: Math.max(-1, Math.min(1, x)) });
});
for (const type of ["pointerup", "pointercancel"]) wheel.addEventListener(type, () => input.setTouch({ steer: 0 }));

window.addEventListener("resize", () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
  composer?.setSize(window.innerWidth, window.innerHeight);
});

window.addEventListener("pointerdown", () => {
  audio.unlock();
  input.requestMotion();
});
window.addEventListener("keydown", () => audio.unlock());
document.addEventListener("visibilitychange", () => {
  // A LAN race carries on without you; everything else waits.
  if (document.hidden && mode !== "lan") setPaused(true);
});

loadCatalog().then(
  () => {
    window.streetRushReady = true;
    emit("session.ready", { contract: CONTRACT });
    const params = new URLSearchParams(location.search);
    // Demo race for a plain browser tab only. Inside the app, Flutter launches the session.
    const standalone = window.parent === window && !window.StreetRushBridge;
    if (artMode || launchId || !(params.get("demo") === "1" || standalone)) return;
    launch({
      sessionId: "demo",
      mode: params.get("mode") || "race",
      cityId: params.get("city") || "neon_bay",
      trackId: params.get("track") || "nb_harbor_loop",
      raceId: params.get("mode") === "freedrive" ? null : params.get("race") || "nb_harbor_circuit",
      carId: params.get("car") || "city_hatch",
      camera: params.get("camera") || "chase",
      graphicsPreset: params.get("graphics") || "high",
      handlingPreset: "balanced",
      autopilot: params.get("auto") === "1",
      timeOfDay: params.get("time") || "day",
      dayNightCycle: params.get("cycle") !== "0",
    });
  },
  (err) => emit("session.error", { reason: "data_failed", detail: String(err?.message || err) }),
);

requestAnimationFrame(frame);
