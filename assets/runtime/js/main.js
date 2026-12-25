import * as THREE from "three";
import { mulberry32, hashString, wrapAngle } from "./math.js";
import { applyUpgrades, createVehicle, stepVehicle, collideCars, collideBarrier } from "./physics.js";
import { createAiState, driveAi, recoverIfStuck } from "./ai.js";
import {
  createRace,
  startLoading,
  markLoaded,
  startCountdown,
  pauseRace,
  resumeRace,
  failRace,
  finishRace,
  toResults,
  emitResult,
  stepCountdown,
  medalFor,
} from "./race.js";
import { World, gridPose } from "./world.js";
import { buildCarMesh } from "./meshes.js";
import { RaceCamera } from "./camera.js";
import { InputState } from "./input.js";
import { GameAudio } from "./audio.js";
import { ParticlePool } from "./particles.js";
import { createPost, resizePost } from "./render/post.js";
import { AtmosphereFx } from "./render/weather_fx.js";
import { LanLink } from "./lan.js";

const CONTRACT = 1;

const canvas = document.getElementById("view");
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: "high-performance" });
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.25));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.15;

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(68, window.innerWidth / window.innerHeight, 0.1, 600);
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
let mode = "idle";
let showroomT = 0;
let last = performance.now();
let acc = 0;
let telemetryAt = 0;
let pauseLatch = false;
let rng = mulberry32(1);
let launchPayload = null;
let composer = null;
let atmosphere = null;
let lan = null;

function emit(type, payload = {}) {
  const msg = { v: CONTRACT, type, id: `${Date.now()}-${Math.random()}`, payload };
  const raw = JSON.stringify(msg);
  try {
    if (window.StreetRushBridge?.postMessage) window.StreetRushBridge.postMessage(raw);
  } catch (_) {}
  try {
    if (window.parent && window.parent !== window) window.parent.postMessage(msg, "*");
  } catch (_) {}
  window.dispatchEvent(new CustomEvent("streetrush", { detail: msg }));
}

async function loadCatalog() {
  if (catalog) return catalog;
  const names = ["cars", "cities", "tracks", "races", "rivals", "upgrades", "customization", "handling"];
  const data = {};
  for (const n of names) {
    const res = await fetch(`./data/${n}.json`);
    data[n] = await res.json();
  }
  catalog = data;
  return catalog;
}

function byId(list, id) {
  return list.find((x) => x.id === id);
}

function resolveCar(payload) {
  const def = byId(catalog.cars.cars, payload.carId) || catalog.cars.cars[0];
  const stats = applyUpgrades(
    def.stats,
    payload.upgrades || {},
    catalog.upgrades,
    payload.customization || {},
    catalog.customization,
  );
  return { def, stats };
}

function clearWorld() {
  while (scene.children.length) scene.remove(scene.children[0]);
  meshes = [];
  cars = [];
  aiStates = [];
  world = null;
}

async function launch(payload) {
  launchPayload = payload;
  await loadCatalog();
  clearWorld();
  mode = payload.mode || "race";
  rng = mulberry32(hashString(payload.sessionId || "local"));
  audio.setVolumes(payload.masterVolume ?? 0.7, payload.musicVolume ?? 0.35);
  input.scheme = payload.controls?.scheme || "buttons";
  input.sensitivity = payload.controls?.sensitivity ?? 1;
  input.deadZone = payload.controls?.deadZone ?? 0.08;
  applyControlLayout(payload.controls || {});
  raceCam.setMode(payload.camera || "chase");
  applyControlLayout(payload.controls || { scheme: input.scheme });

  const city = byId(catalog.cities.cities, payload.cityId) || catalog.cities.cities[0];
  const track = byId(catalog.tracks.tracks, payload.trackId) || catalog.tracks.tracks.find((t) => t.cityId === city.id);
  const raceDef = payload.raceId ? byId(catalog.races.races, payload.raceId) : null;

  world = new World(scene, city, track, payload.graphicsPreset || "high", renderer, payload.timeOfDay || "day");
  particles = new ParticlePool(scene, world.preset.particles);
  atmosphere = new AtmosphereFx(scene, Math.max(40, world.preset.particles), payload.timeOfDay || "day");
  composer = createPost(renderer, scene, camera, payload.graphicsPreset || "high", world.lighting.time.lantern);
  world.updateStreaming(0, 0);
  lan = payload.lan || null;
  if (lan?.url) LanLink.connect(lan);

  const playerResolved = resolveCar(payload);
  const opponents = [];
  if (mode === "lan") {
    for (const peer of payload.lan?.peers || []) {
      if (peer.id === payload.lan.playerId) continue;
      const def = byId(catalog.cars.cars, peer.carId) || catalog.cars.cars[0];
      opponents.push({
        def,
        stats: applyUpgrades(def.stats, {}, catalog.upgrades, { paint: def.paints[0] }, catalog.customization),
        personality: "balanced",
        difficulty: "pro",
        name: peer.name || "Friend",
        remote: true,
        peerId: peer.id,
      });
    }
  } else if (mode === "race" && raceDef && raceDef.mode !== "time_trial" && raceDef.mode !== "drift" && raceDef.mode !== "checkpoint") {
    const count = raceDef.opponents || 0;
    for (let i = 0; i < count; i++) {
      const rival = raceDef.rivalId ? byId(catalog.rivals.rivals, raceDef.rivalId) : null;
      const carId = rival?.carId || catalog.cars.cars[(i + 3) % catalog.cars.cars.length].id;
      const def = byId(catalog.cars.cars, carId);
      opponents.push({
        def,
        stats: applyUpgrades(def.stats, {}, catalog.upgrades, { paint: def.paints[i % def.paints.length] }, catalog.customization),
        personality: rival?.personality || ["aggressive", "defensive", "technical", "balanced", "beginner"][i % 5],
        difficulty: rival?.difficulty || raceDef.difficulty,
        name: rival?.name || `Racer ${i + 2}`,
      });
    }
  }

  const total = 1 + opponents.length;
  const playerPose = gridPose(world.spline, 0, total);
  const player = createVehicle(playerResolved.stats, playerPose);
  player.name = "Player";
  player.isPlayer = true;
  cars.push(player);
  const pMesh = buildCarMesh(playerResolved.def, payload.customization || { paint: playerResolved.def.paints[0] });
  scene.add(pMesh);
  meshes.push(pMesh);

  opponents.forEach((op, i) => {
    const pose = gridPose(world.spline, i + 1, total);
    const car = createVehicle(op.stats, pose);
    car.name = op.name;
    car.remote = !!op.remote;
    car.peerId = op.peerId;
    cars.push(car);
    aiStates.push(createAiState({ difficulty: op.difficulty, personality: op.personality, seed: i + 2 }));
    const mesh = buildCarMesh(op.def, { paint: op.def.paints[i % op.def.paints.length] });
    scene.add(mesh);
    meshes.push(mesh);
  });

  if (mode === "showroom") {
    race = null;
    document.getElementById("hud").style.display = "none";
    emit("session.loaded", { mode });
    return;
  }

  document.getElementById("hud").style.display = "block";
  race = createRace({
    sessionId: payload.sessionId || `local-${Date.now()}`,
    mode: raceDef?.mode || (mode === "freedrive" ? "freedrive" : "sprint"),
    laps: raceDef?.laps || 1,
    medals: raceDef?.medals || {},
    timeLimitSec: raceDef?.timeLimitSec || 0,
    raceId: raceDef?.id || null,
    closed: track.spline.closed,
  });
  startLoading(race);
  markLoaded(race);
  if (mode === "freedrive") {
    startCountdown(race);
    race.countdown = 0.01;
  } else {
    startCountdown(race);
  }
  emit("session.loaded", { sessionId: race.sessionId, mode });
}

function placeOf(car) {
  const ranked = [...cars].sort((a, b) => progressOf(b) - progressOf(a));
  return ranked.indexOf(car) + 1;
}

function progressOf(car) {
  const c = world.spline.closest(car.x, car.z);
  const laps = car.lap || 1;
  return (laps - 1) * world.spline.length + c.along;
}

function updateRaceLogic(dt) {
  if (!race) return;
  if (race.state === "Countdown") {
    const go = stepCountdown(race, dt);
    const el = document.getElementById("countdown");
    el.style.display = "flex";
    el.textContent = race.countdown > 0.2 ? String(Math.ceil(race.countdown)) : "GO";
    if (go) {
      el.style.display = "none";
      audio.blip(880, 0.2);
      emit("session.started", { sessionId: race.sessionId });
    } else if (Math.ceil(race.countdown + dt) !== Math.ceil(race.countdown)) {
      audio.blip(440, 0.1);
    }
    return;
  }
  document.getElementById("countdown").style.display = "none";
  if (race.state !== "Racing") return;
  race.time += dt;
  const player = cars[0];
  const closest = world.spline.closest(player.x, player.z);
  player.lap = player.lap || 1;
  player.along = closest.along;
  if (player.drifting) race.driftScore += player.slip * Math.abs(player.speed) * dt * 18;

  const gates = world.gates;
  if (gates.length) {
    const g = gates[race.nextGate % gates.length];
    if (Math.hypot(player.x - g.x, player.z - g.z) < 10) {
      race.nextGate += 1;
      audio.blip(720, 0.08);
      if (world.spline.closed && race.nextGate % gates.length === 0) player.lap += 1;
    }
  }

  const headingErr = Math.abs(wrapAngle(closest.heading - player.yaw));
  document.getElementById("msg").textContent = headingErr > 2.2 && player.speed > 6 ? "WRONG WAY" : "";

  if (race.config.mode === "freedrive") return;

  if (race.config.mode === "drift") {
    if (race.time > 45 || (player.lap > race.config.laps && race.nextGate >= gates.length)) {
      complete(true);
    }
    return;
  }
  if (race.config.mode === "checkpoint") {
    if (race.nextGate >= gates.length) complete(true);
    else if (race.config.timeLimitSec && race.time > race.config.timeLimitSec) {
      failRace(race, "timeout");
      complete(false);
    }
    return;
  }
  if (race.config.mode === "elimination") {
    race.eliminationTimer -= dt;
    if (race.eliminationTimer <= 0 && cars.length > 1) {
      race.eliminationTimer = 20;
      let worst = 1;
      let worstP = Infinity;
      for (let i = 1; i < cars.length; i++) {
        const p = progressOf(cars[i]);
        if (p < worstP) {
          worstP = p;
          worst = i;
        }
      }
      if (progressOf(player) <= worstP) {
        failRace(race, "eliminated");
        complete(false);
        return;
      }
      scene.remove(meshes[worst]);
      cars.splice(worst, 1);
      meshes.splice(worst, 1);
      aiStates.splice(worst - 1, 1);
    }
  }

  const finishedLaps = world.spline.closed ? player.lap > race.config.laps : closest.along > world.spline.length - 6;
  if (finishedLaps && race.nextGate >= Math.min(2, gates.length)) complete(true);
}

function complete(finished) {
  if (!race || race.emitted) return;
  if (finished) finishRace(race);
  else if (race.state !== "Failed") failRace(race, race.failReason || "dnf");
  toResults(race);
  const player = cars[0];
  const result = {
    raceId: race.config.raceId,
    finished,
    position: finished ? placeOf(player) : cars.length,
    timeMs: Math.round(race.time * 1000),
    bestLapMs: Math.round(race.time * 1000),
    driftScore: Math.round(race.driftScore),
    topSpeed: Math.round(player.topSpeed),
    collisions: player.collisions,
    usedNitro: player.usedNitro,
    distance: Math.round(player.distance),
  };
  result.medal = medalFor(race, result);
  const emitted = emitResult(race, result);
  if (emitted) {
    audio.blip(finished ? 988 : 220, 0.3);
    emit(finished ? "session.raceCompleted" : "session.raceFailed", emitted);
  }
}

function stepSim(dt) {
  if (!world || !cars.length) return;
  const sample = input.sample();
  if (sample.pause && !pauseLatch) {
    pauseLatch = true;
    if (race?.state === "Paused") {
      resumeRace(race);
      emit("session.resumed", {});
    } else if (race) {
      pauseRace(race);
      emit("session.paused", {});
    }
  }
  if (!sample.pause) pauseLatch = false;
  if (race?.state === "Paused") return;

  const locked = race && (race.state === "Countdown" || race.state === "GridReady" || race.state === "Results" || race.state === "Finished" || race.state === "Failed");
  const player = cars[0];
  const envBase = {
    preset: launchPayload?.handlingPreset || "balanced",
    transmission: launchPayload?.transmission || "auto",
    damageDecay: true,
    heightAt: (x, z) => world.height(x, z),
  };

  const pSurface = world.surfaceAt(player.x, player.z);
  const closest = world.spline.closest(player.x, player.z);
  stepVehicle(player, sample, dt, {
    ...envBase,
    surface: pSurface,
    controlsLocked: locked,
    assistHeading: closest.heading,
  });
  if (launchPayload?.mode !== "freedrive") collideBarrier(player, closest, world.roadWidth * 0.58);

  for (let i = 1; i < cars.length; i++) {
    const aiCar = cars[i];
    if (aiCar.remote) {
      LanLink.applyRemote(aiCar, dt);
      continue;
    }
    const ai = aiStates[i - 1];
    const cmd = driveAi(aiCar, ai, world.spline, cars, dt, rng);
    const c = world.spline.closest(aiCar.x, aiCar.z);
    stepVehicle(aiCar, cmd, dt, { ...envBase, surface: world.surfaceAt(aiCar.x, aiCar.z), controlsLocked: locked, assistHeading: c.heading });
    collideBarrier(aiCar, c, world.roadWidth * 0.8);
    recoverIfStuck(aiCar, ai, world.spline);
    aiCar.lap = aiCar.lap || 1;
  }

    for (let pass = 0; pass < 3; pass++) {
      for (let i = 0; i < cars.length; i++) {
        for (let j = i + 1; j < cars.length; j++) collideCars(cars[i], cars[j], 2.35);
      }
    }
    if (player.throttle > 0.4 && Math.abs(player.speed) < 2.2) {
      player.unstuck = (player.unstuck || 0) + dt;
      if (player.unstuck > 1.1) {
        player.speed = Math.max(player.speed, 8);
        player.x += Math.sin(player.yaw) * 1.4;
        player.z += Math.cos(player.yaw) * 1.4;
        player.unstuck = 0;
      }
    } else {
      player.unstuck = 0;
    }

  if (player.drifting) particles.burst(player.x, player.y, player.z, 2, "#cccccc");
  for (const car of cars) {
    if (car.nitro) particles.burst(car.x - Math.sin(car.yaw), car.y, car.z - Math.cos(car.yaw), car.isPlayer ? 3 : 2, "#3da9fc");
  }
  if (pSurface === "sand" || pSurface === "snow") particles.burst(player.x, player.y, player.z, 1, pSurface === "snow" ? "#eef6ff" : "#c2a36b");

  updateRaceLogic(dt);
}

function syncMeshes() {
  for (let i = 0; i < cars.length; i++) {
    const car = cars[i];
    const mesh = meshes[i];
    mesh.position.set(car.x, car.y, car.z);
    mesh.rotation.y = car.yaw;
    mesh.rotation.z = -car.steer * 0.04;
    if (mesh.userData.flame) mesh.userData.flame.visible = !!car.nitro;
    for (const w of mesh.userData.wheels || []) {
      const spin = w.userData.spin || w;
      spin.rotation.x += car.speed * 0.08;
    }
  }
}

function updateHud() {
  if (!cars[0] || mode === "showroom") return;
  const p = cars[0];
  document.getElementById("speed").textContent = String(Math.round(Math.abs(p.speed) * 3.6));
  document.getElementById("gear").textContent = String(p.gear);
  document.getElementById("place").textContent = `P${placeOf(p)}`;
  document.getElementById("lap").textContent = race ? `LAP ${Math.min(p.lap || 1, race.config.laps)}/${race.config.laps}` : "";
  const t = race?.time || 0;
  const m = Math.floor(t / 60);
  const s = (t % 60).toFixed(3).padStart(6, "0");
  document.getElementById("timer").textContent = `${m}:${s}`;
  const nitroPct = Math.max(0, Math.min(100, p.nitroLeft ?? 0));
  document.getElementById("nitroFill").style.width = `${nitroPct}%`;
  document.getElementById("nitroLabel").textContent = `NOS ${nitroPct < 1 ? 0 : Math.round(nitroPct)}%`;
  const nosBtn = document.getElementById("btnNitro");
  nosBtn.classList.toggle("empty", nitroPct < 1);
  nosBtn.classList.toggle("active", !!p.nitro);
}

function frame(now) {
  const dt = Math.min(0.1, (now - last) / 1000);
  last = now;
  acc += dt;
  const step = 1 / 60;
  let n = 0;
  while (acc >= step && n < 6) {
    if (mode === "showroom" && cars[0]) {
      showroomT += step;
    } else {
      stepSim(step);
    }
    acc -= step;
    n += 1;
  }
  if (world && cars[0]) {
    world.updateStreaming(cars[0].x, cars[0].z);
    world.update(dt, cars[0].x, cars[0].z);
    atmosphere?.update(dt, cars[0]);
    LanLink.sendPose(cars[0]);
  }
  syncMeshes();
  particles?.update(dt);
  if (mode === "showroom" && meshes[0]) {
    raceCam.orbit(meshes[0].position, showroomT * 0.6);
  } else if (cars[0]) {
    raceCam.update(cars[0], dt);
    audio.updateEngine(cars[0].rpm, cars[0].throttle, cars[0].slip);
  }
  updateHud();
  if (now - telemetryAt > 100 && cars[0] && race) {
    telemetryAt = now;
    emit("session.telemetry", {
      x: cars[0].x,
      z: cars[0].z,
      speed: cars[0].speed,
      place: placeOf(cars[0]),
      lap: cars[0].lap || 1,
      state: race.state,
    });
  }
  if (composer) composer.render();
  else renderer.render(scene, camera);
  requestAnimationFrame(frame);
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
  if (!msg || msg.v !== CONTRACT) {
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
    case "session.start":
      if (race) startCountdown(race);
      break;
    case "session.pause":
      if (race) pauseRace(race);
      break;
    case "session.resume":
      if (race) resumeRace(race);
      break;
    case "session.restart":
      if (launchPayload) launch({ ...launchPayload, sessionId: `${launchPayload.sessionId}-r${Date.now()}` });
      break;
    case "session.exit":
      failRace(race || createRace({ sessionId: "exit" }), "exit");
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

window.streetRushReceive = handleMessage;
window.addEventListener("message", (e) => handleMessage(e.data));

function applyControlLayout(controls) {
  const root = document.getElementById("controls");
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
steerPad.addEventListener("pointerup", resetSteer);
steerPad.addEventListener("pointercancel", resetSteer);
document.getElementById("pauseBtn").addEventListener("click", () => {
  if (!race) return;
  if (race.state === "Paused") resumeRace(race);
  else pauseRace(race);
});

const wheel = document.getElementById("wheel");
wheel.addEventListener("pointerdown", (e) => wheel.setPointerCapture(e.pointerId));
wheel.addEventListener("pointermove", (e) => {
  if (e.buttons === 0 && e.pointerType !== "touch") return;
  const r = wheel.getBoundingClientRect();
  const x = (e.clientX - (r.left + r.width / 2)) / (r.width / 2);
  input.setTouch({ steer: Math.max(-1, Math.min(1, x)) });
});
wheel.addEventListener("pointerup", () => input.setTouch({ steer: 0 }));

window.addEventListener("resize", () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
  resizePost(composer, window.innerWidth, window.innerHeight);
});

window.addEventListener("pointerdown", () => audio.unlock(), { once: true });

loadCatalog().then(() => {
  emit("session.ready", { contract: CONTRACT });
  const params = new URLSearchParams(location.search);
  if (params.get("demo") === "1" || window.parent === window) {
    launch({
      sessionId: "demo",
      mode: params.get("mode") || "race",
      cityId: params.get("city") || "neon_bay",
      trackId: params.get("track") || "nb_harbor_loop",
      raceId: params.get("race") || "nb_harbor_circuit",
      carId: params.get("car") || "city_hatch",
      graphicsPreset: "high",
      handlingPreset: "balanced",
      timeOfDay: params.get("time") || "day",
    });
  }
});

requestAnimationFrame(frame);
