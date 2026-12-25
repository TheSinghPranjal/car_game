import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { applyUpgrades, createVehicle, stepVehicle, timeToSpeed, collideBarrier, SURFACES } from "../assets/runtime/js/physics.js";
import { Spline } from "../assets/runtime/js/math.js";
import { createAiState, driveAi, shouldUseNitro } from "../assets/runtime/js/ai.js";
import {
  createRace,
  startLoading,
  markLoaded,
  startCountdown,
  pauseRace,
  resumeRace,
  finishRace,
  toResults,
  emitResult,
  stepCountdown,
} from "../assets/runtime/js/race.js";

const cars = JSON.parse(readFileSync(new URL("../assets/data/cars.json", import.meta.url)));
const upgrades = JSON.parse(readFileSync(new URL("../assets/data/upgrades.json", import.meta.url)));
const hatch = cars.cars.find((c) => c.id === "city_hatch");
const hyper = cars.cars.find((c) => c.id === "velocity_one");

test("higher power reaches 100 km/h sooner", () => {
  const slow = timeToSpeed(hatch.stats, 100);
  const fast = timeToSpeed(hyper.stats, 100);
  assert.ok(fast < slow, `hyper ${fast} should beat hatch ${slow}`);
});

test("engine upgrades improve acceleration", () => {
  const stock = applyUpgrades(hatch.stats, {}, upgrades, {}, { spoilers: [], kits: [] });
  const tuned = applyUpgrades(hatch.stats, { engine: 5 }, upgrades, {}, { spoilers: [], kits: [] });
  assert.ok(tuned.powerHp > stock.powerHp);
  assert.ok(timeToSpeed(tuned, 80) < timeToSpeed(stock, 80));
});

test("tire upgrades raise grip stat", () => {
  const tuned = applyUpgrades(hatch.stats, { tires: 5 }, upgrades, {}, { spoilers: [], kits: [] });
  assert.ok(tuned.grip > hatch.stats.grip);
});

test("weight upgrades reduce mass", () => {
  const tuned = applyUpgrades(hatch.stats, { weight: 5 }, upgrades, {}, { spoilers: [], kits: [] });
  assert.ok(tuned.massKg < hatch.stats.massKg);
});

test("ice grip is lower than asphalt", () => {
  assert.ok(SURFACES.ice.grip < SURFACES.asphalt.grip);
  const ice = createVehicle(hatch.stats);
  const dry = createVehicle(hatch.stats);
  for (let i = 0; i < 180; i++) {
    stepVehicle(ice, { throttle: 1, steer: 0.6 }, 1 / 60, { surface: "ice", preset: "professional" });
    stepVehicle(dry, { throttle: 1, steer: 0.6 }, 1 / 60, { surface: "asphalt", preset: "professional" });
  }
  assert.ok(Math.abs(ice.yawRate) <= Math.abs(dry.yawRate) + 0.35);
});

test("barrier contact does not pin the car at walking speed", () => {
  const car = createVehicle(hatch.stats, { x: 20, z: 0, yaw: 0 });
  car.speed = 20;
  car.vx = 0;
  car.vz = 20;
  const closest = { distance: 12, point: { x: 0, z: 0 } };
  for (let i = 0; i < 30; i++) {
    collideBarrier(car, closest, 6);
    stepVehicle(car, { throttle: 1, steer: -0.4 }, 1 / 60, { surface: "asphalt", preset: "balanced" });
  }
  assert.ok(car.speed > 8, `car remained pinned at ${car.speed}`);
});

test("locked countdown controls keep the car stopped", () => {
  const car = createVehicle(hatch.stats);
  for (let i = 0; i < 120; i++) {
    stepVehicle(car, { throttle: 1, brake: 0 }, 1 / 60, { surface: "asphalt", preset: "balanced", controlsLocked: true });
  }
  assert.ok(Math.abs(car.speed) < 0.4, `car moved while locked: ${car.speed}`);
});

test("holding brake at a stop reverses the car", () => {
  const car = createVehicle(hatch.stats);
  for (let i = 0; i < 90; i++) {
    stepVehicle(car, { brake: 1, throttle: 0 }, 1 / 60, { surface: "asphalt", preset: "balanced" });
  }
  assert.ok(car.speed < -2, `expected reverse speed, got ${car.speed}`);
  for (let i = 0; i < 90; i++) {
    stepVehicle(car, { throttle: 1, brake: 0 }, 1 / 60, { surface: "asphalt", preset: "balanced" });
  }
  assert.ok(car.speed > 2, `expected to drive forward after reverse, got ${car.speed}`);
});

test("nitro increases speed versus no nitro", () => {
  const a = createVehicle({ ...hatch.stats });
  const b = createVehicle({ ...hatch.stats });
  for (let i = 0; i < 120; i++) {
    stepVehicle(a, { throttle: 1, nitro: true }, 1 / 60, { surface: "asphalt", preset: "sport" });
    stepVehicle(b, { throttle: 1, nitro: false }, 1 / 60, { surface: "asphalt", preset: "sport" });
  }
  assert.ok(a.speed > b.speed);
  assert.equal(a.usedNitro, true);
});

test("nitro drains 20 percent per second while boosting", () => {
  const car = createVehicle({ ...hatch.stats });
  assert.equal(car.nitroLeft, 100);
  for (let i = 0; i < 60; i++) {
    stepVehicle(car, { throttle: 1, nitro: true }, 1 / 60, { surface: "asphalt", preset: "sport" });
  }
  assert.ok(Math.abs(car.nitroLeft - 80) < 0.6, `drain after 1s was ${car.nitroLeft}`);
});

test("nitro refills 10 percent per second when not boosting", () => {
  const car = createVehicle({ ...hatch.stats });
  car.nitroLeft = 40;
  for (let i = 0; i < 60; i++) {
    stepVehicle(car, { throttle: 1, nitro: false }, 1 / 60, { surface: "asphalt", preset: "sport" });
  }
  assert.ok(Math.abs(car.nitroLeft - 50) < 0.6, `refill after 1s was ${car.nitroLeft}`);
});

test("AI uses nitro on a straight when chasing", () => {
  const car = createVehicle(hatch.stats, { x: 0, z: 0, yaw: 0 });
  car.speed = 28;
  car.nitroLeft = 80;
  const player = createVehicle(hatch.stats, { x: 0, z: 18, yaw: 0 });
  player.speed = 26;
  const ai = createAiState({ difficulty: "pro", personality: "aggressive" });
  const use = shouldUseNitro(car, ai, [player, car], 0.004, 24, 1, 0);
  assert.equal(use, true);
});

test("AI holds nitro in a tight corner", () => {
  const car = createVehicle(hatch.stats);
  car.speed = 28;
  car.nitroLeft = 90;
  const ai = createAiState({ difficulty: "pro", personality: "aggressive" });
  const use = shouldUseNitro(car, ai, [car], 0.05, 18, 1, 0);
  assert.equal(use, false);
});

test("race state machine rejects illegal jumps and emits once", () => {
  const race = createRace({ sessionId: "s1", mode: "sprint", laps: 1 });
  assert.equal(finishRace(race), false);
  assert.equal(startLoading(race), true);
  assert.equal(markLoaded(race), true);
  assert.equal(startCountdown(race), true);
  for (let i = 0; i < 200; i++) stepCountdown(race, 1 / 60);
  assert.equal(race.state, "Racing");
  assert.equal(pauseRace(race), true);
  assert.equal(resumeRace(race), true);
  assert.equal(finishRace(race), true);
  assert.equal(toResults(race), true);
  const first = emitResult(race, { timeMs: 1234, finished: true, position: 1 });
  const second = emitResult(race, { timeMs: 1234, finished: true, position: 1 });
  assert.ok(first.resultId);
  assert.equal(second, null);
});

test("AI stays near a circular spline", () => {
  const pts = [];
  for (let i = 0; i < 24; i++) {
    const t = (i / 24) * Math.PI * 2;
    pts.push({ x: Math.cos(t) * 80, y: 0, z: Math.sin(t) * 80 });
  }
  const spline = new Spline(pts, true);
  const car = createVehicle(hatch.stats, { x: 80, z: 0, yaw: Math.PI / 2 });
  const ai = createAiState({ difficulty: "pro", personality: "technical" });
  let rng = 0.3;
  for (let i = 0; i < 600; i++) {
    const cmd = driveAi(car, ai, spline, [car], 1 / 60, () => rng);
    stepVehicle(car, cmd, 1 / 60, { surface: "asphalt", preset: "sport", assistHeading: spline.closest(car.x, car.z).heading });
  }
  const c = spline.closest(car.x, car.z);
  assert.ok(c.distance < 18, `AI drifted off track: ${c.distance}`);
  assert.ok(car.distance > 40, "AI should have driven forward");
});

test("expert AI covers more distance than beginner on same car", () => {
  const pts = [];
  for (let i = 0; i < 24; i++) {
    const t = (i / 24) * Math.PI * 2;
    pts.push({ x: Math.cos(t) * 90, y: 0, z: Math.sin(t) * 70 });
  }
  const spline = new Spline(pts, true);
  function run(diff) {
    const car = createVehicle(hyper.stats, { x: 90, z: 0, yaw: Math.PI / 2 });
    const ai = createAiState({ difficulty: diff, personality: "balanced" });
    for (let i = 0; i < 900; i++) {
      const cmd = driveAi(car, ai, spline, [car], 1 / 60, () => 0.5);
      stepVehicle(car, cmd, 1 / 60, { surface: "asphalt", preset: "sport" });
    }
    return car.distance;
  }
  assert.ok(run("expert") > run("beginner"));
});

test("every city map is a usable street route", () => {
  const cities = JSON.parse(readFileSync(new URL("../assets/data/cities.json", import.meta.url)));
  const tracks = JSON.parse(readFileSync(new URL("../assets/data/tracks.json", import.meta.url)));
  const races = JSON.parse(readFileSync(new URL("../assets/data/races.json", import.meta.url)));
  assert.equal(cities.cities.length, 8);
  assert.ok(tracks.tracks.length >= 20);
  for (const city of cities.cities) {
    const cityTracks = tracks.tracks.filter((t) => t.cityId === city.id);
    assert.ok(cityTracks.length >= 2, `${city.id} needs at least two maps`);
  }
  for (const track of tracks.tracks) {
    assert.ok(track.spline.points.length >= 40, `${track.id} is too coarse`);
    const spline = new Spline(track.spline.points, track.spline.closed);
    assert.ok(spline.length > 350, `${track.id} is too short`);
    if (track.spline.closed) {
      const a = track.spline.points[0];
      const b = track.spline.points.at(-1);
      const ax = Array.isArray(a) ? a[0] : a.x;
      const az = Array.isArray(a) ? a[2] : a.z;
      const bx = Array.isArray(b) ? b[0] : b.x;
      const bz = Array.isArray(b) ? b[2] : b.z;
      assert.ok(Math.hypot(ax - bx, az - bz) < 16, `${track.id} does not close`);
    }
  }
  for (const race of races.races) {
    assert.ok(tracks.tracks.some((t) => t.id === race.trackId), `${race.id} missing track`);
  }
});

test("AI can follow the rebuilt Harbor Loop", () => {
  const tracks = JSON.parse(readFileSync(new URL("../assets/data/tracks.json", import.meta.url)));
  const track = tracks.tracks.find((t) => t.id === "nb_harbor_loop");
  const spline = new Spline(track.spline.points, true);
  const start = spline.sample(spline.length - 12);
  const car = createVehicle(hatch.stats, { x: start.x, z: start.z, yaw: start.heading });
  const ai = createAiState({ difficulty: "pro", personality: "technical" });
  for (let i = 0; i < 900; i++) {
    const cmd = driveAi(car, ai, spline, [car], 1 / 60, () => 0.4);
    stepVehicle(car, cmd, 1 / 60, { surface: "asphalt", preset: "sport", assistHeading: spline.closest(car.x, car.z).heading });
  }
  const c = spline.closest(car.x, car.z);
  assert.ok(c.distance < 16, `AI drifted off Harbor Loop: ${c.distance}`);
  assert.ok(car.distance > 80, "AI should progress around the city circuit");
});

test("the handbrake starts a slide that throttle and steering hold", () => {
  for (const def of cars.cars) {
    const car = createVehicle(def.stats, { x: 0, y: 0, z: 0, yaw: 0 });
    car.speed = car.vz = 20;
    let sliding = 0;
    let t = 0;
    for (; t < 1.8; t += 1 / 60) {
      stepVehicle(car, { throttle: 1, steer: 0.8, handbrake: t < 0.3 ? 1 : 0 }, 1 / 60, { surface: "asphalt", preset: "balanced" });
      if (car.drifting) sliding += 1 / 60;
    }
    assert.ok(sliding > 1, `${def.id} slid for only ${sliding.toFixed(2)} s`);
    assert.ok(car.slip < 0.9, `${def.id} spun`);
    for (; t < 3; t += 1 / 60) stepVehicle(car, { throttle: 1, steer: 0 }, 1 / 60, { surface: "asphalt", preset: "balanced" });
    assert.ok(!car.drifting, `${def.id} did not recover`);
  }
});
