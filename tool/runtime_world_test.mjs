// Simulation checks for every track and race. Run: node --test tool/runtime_world_test.mjs
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { Spline, mulberry32 } from "../assets/runtime/js/math.js";
import { createVehicle, stepVehicle, collideCars, collideBarrier } from "../assets/runtime/js/physics.js";
import { createAiState, driveAi, recoverIfStuck } from "../assets/runtime/js/ai.js";
import { makeCourse, gridPose, createProgress, trackProgress, lapOf, placeOf } from "../assets/runtime/js/race.js";
import { roadProfile } from "../assets/runtime/js/road_profile.js";
import { Traffic, trackLanes } from "../assets/runtime/js/traffic.js";
import { Crowd, crowdZones } from "../assets/runtime/js/crowd.js";
import { secondarySegments, onCityStreet } from "../assets/runtime/js/city_layout.js";

const url = (p) => new URL(`../assets/${p}`, import.meta.url);
const data = (n) => JSON.parse(readFileSync(url(`data/${n}.json`)));
const { tracks } = data("tracks");
const { cities } = data("cities");
const { races } = data("races");
const { cars } = data("cars");
const splines = new Map(tracks.map((t) => [t.id, new Spline(t.spline.points, t.spline.closed)]));
const cityOf = (id) => cities.find((c) => c.id === id);
const DT = 1 / 60;

test("the runtime's data matches the app's", () => {
  for (const f of readdirSync(url("runtime/data"))) assert.equal(readFileSync(url(`runtime/data/${f}`), "utf8"), readFileSync(url(`data/${f}`), "utf8"), f);
});

test("every grid forms up on the road, behind the line, facing along it", () => {
  for (const t of tracks) {
    const sp = splines.get(t.id);
    const course = makeCourse(sp, 1, 8);
    for (let i = 0; i < 8; i++) {
      const p = gridPose(sp, course, i);
      const c = sp.closest(p.x, p.z);
      assert.ok(c.distance < cityOf(t.cityId).roadWidth / 2 - 1, `${t.id} slot ${i} is ${c.distance} m out`);
      assert.ok(Math.cos(c.heading - p.yaw) > 0.95, `${t.id} slot ${i} faces the wrong way`);
      assert.ok(createProgress(p.along, course).total < 0, `${t.id} slot ${i} starts past the line`);
    }
  }
});

test("roads have no steps or cliffs", () => {
  for (const t of tracks) {
    const { profile, step } = roadProfile(splines.get(t.id), cityOf(t.cityId).height);
    for (let i = 1; i < profile.length; i++) assert.ok(Math.abs(profile[i] - profile[i - 1]) / step < 0.3, `${t.id} at ${i}`);
    if (t.spline.closed) assert.ok(Math.abs(profile[0] - profile.at(-1)) < 0.3, `${t.id} seam`);
  }
});

test("street segments lie on the grid that buildings avoid", () => {
  for (const city of cities) {
    for (const s of secondarySegments(city)) assert.ok(onCityStreet(city, (s.ax + s.bx) / 2 + 0.01, (s.az + s.bz) / 2 + 0.01), city.id);
  }
});

test("a full field finishes every race, with laps and places counted", () => {
  const personalities = ["aggressive", "defensive", "technical", "balanced", "beginner"];
  for (const r of races) {
    const t = tracks.find((x) => x.id === r.trackId);
    const city = cityOf(r.cityId);
    const sp = splines.get(t.id);
    const n = Math.max(1, r.opponents + 1);
    const course = makeCourse(sp, r.laps, n);
    const rng = mulberry32(7);
    const field = Array.from({ length: n }, (_, i) => {
      const pose = gridPose(sp, course, i);
      const car = createVehicle(cars[i % 4].stats, pose);
      return Object.assign(car, { along: pose.along, progress: createProgress(pose.along, course), ai: createAiState({ difficulty: r.difficulty, personality: personalities[i % 5] }) });
    });
    let time = 0;
    while (time < 420 && field.some((c) => c.progress.finishTime === null)) {
      time += DT;
      for (const c of field) {
        const cmd = driveAi(c, c.ai, sp, field, DT, rng);
        stepVehicle(c, cmd, DT, { surface: t.surface || city.defaultSurface, preset: "sport", assistHeading: sp.closest(c.x, c.z, c.along).heading });
        const near = sp.closest(c.x, c.z, c.along);
        c.along = near.along;
        collideBarrier(c, near, city.roadWidth / 2 + 0.3);
        recoverIfStuck(c, c.ai, sp);
        if (trackProgress(c.progress, c.along, course) >= course.distance) c.progress.finishTime ??= time;
      }
      for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) collideCars(field[i], field[j]);
    }
    assert.ok(field.every((c) => c.progress.finishTime !== null), `${r.id}: someone never finished`);
    assert.ok(field.every((c) => lapOf(c.progress, course) === r.laps || t.spline.closed === false), `${r.id}: lap count`);
    const places = field.map((c) => placeOf(c.progress, field.map((x) => x.progress))).sort((a, b) => a - b);
    assert.equal(places[0], 1, r.id);
    if (r.timeLimitSec) assert.ok(Math.min(...field.map((c) => c.progress.finishTime)) < r.timeLimitSec, `${r.id}: limit is out of reach`);
  }
});

test("springs settle, squat under power and dive under braking", () => {
  const car = createVehicle(cars[0].stats, { x: 0, z: 0, yaw: 0, y: 0 });
  const run = (cmd, secs) => {
    for (let i = 0; i < secs * 60; i++) stepVehicle(car, cmd, DT, { surface: "asphalt", groundAt: () => 0 });
  };
  run({}, 3);
  assert.ok(Math.abs(car.suspension.pitch) < 0.005 && Math.abs(car.suspension.vy) < 0.01);
  run({ throttle: 1 }, 1);
  assert.ok(car.suspension.pitch < -0.002, `squat ${car.suspension.pitch}`);
  run({ throttle: 1 }, 3);
  run({ brake: 1 }, 0.4);
  assert.ok(car.suspension.pitch > 0.002, `dive ${car.suspension.pitch}`);
});

test("traffic keeps moving without driving into itself", () => {
  for (const t of tracks) {
    const traffic = new Traffic(trackLanes(splines.get(t.id), cityOf(t.cityId).roadWidth), 12, mulberry32(3));
    let moved = 0;
    for (let i = 0; i < 60 * 30; i++) {
      traffic.update(DT, []);
      for (const c of traffic.cars) moved += c.speed * DT;
      if (i % 20) continue;
      for (let a = 0; a < traffic.cars.length; a++) {
        for (let b = a + 1; b < traffic.cars.length; b++) {
          const d = Math.hypot(traffic.cars[a].x - traffic.cars[b].x, traffic.cars[a].z - traffic.cars[b].z);
          assert.ok(d > 2, `${t.id}: two cars ${d.toFixed(2)} m apart at ${i}`);
        }
      }
    }
    assert.ok(moved / traffic.cars.length > 60, `${t.id}: traffic is stuck`);
  }
});

test("spectators stay off the road", () => {
  for (const t of tracks) {
    const sp = splines.get(t.id);
    const half = cityOf(t.cityId).roadWidth / 2;
    const course = makeCourse(sp, 1, 6);
    const crowd = new Crowd(sp, crowdZones(sp, course), 60, [half + 2.7, half + 5.6], mulberry32(5));
    const at = sp.sample(course.start);
    const racer = { x: at.x, z: at.z, vx: 20 * at.tx, vz: 20 * at.tz, speed: 20, yaw: at.heading };
    for (let i = 0; i < 60 * 8; i++) crowd.update(DT, [racer], racer, 400);
    for (const a of crowd.agents) assert.ok(sp.closest(a.x, a.z).distance > half + 1, `${t.id}: spectator on the road`);
  }
});
