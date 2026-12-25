// Checks that every texture the runtime can ask for has been baked. Run: node --test tool/baked_textures_test.mjs
import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync, readdirSync } from "node:fs";

const url = (p) => new URL(`../assets/${p}`, import.meta.url);
const js = (n) => readFileSync(url(`runtime/js/${n}.js`), "utf8");
const has = (name, maps) => maps.forEach((m) => assert.ok(existsSync(url(`runtime/textures/${name}_${m}.webp`)), `${name}_${m}`));
const keys = (source, name) => [...source.match(new RegExp(`const ${name} = \\{([\\s\\S]*?)\\n\\};`))[1].matchAll(/^ {2}(\w+): \{/gm)].map((m) => m[1]);
const PBR = ["color", "normal", "orm"];

test("every material's maps are baked", () => {
  const surfaces = js("render/surfaces");
  const styles = { road: keys(surfaces, "ROAD_LOOK"), facade: keys(surfaces, "FACADES"), front: keys(surfaces, "FRONTS") };
  assert.deepEqual([styles.road.length, styles.facade.length, styles.front.length], [5, 8, 3]);
  for (const [kind, names] of Object.entries(styles)) for (const n of names) has(`${kind}_${n}`, [...PBR, "glow"]);
  for (const n of ["corrugated", "barrier", "paving", "tiles", "rock", "bark", "grime"]) has(n, PBR);
  has("signs", ["color"]);
  has("leaves", ["color"]);
  has("water", ["normal"]);
});

test("every city has ground to stand on", () => {
  const table = js("world").match(/const GROUND = \{([\s\S]*?)\};/)[1];
  const ground = Object.fromEntries([...table.matchAll(/(\w+): "(\w+)"/g)].map((m) => [m[1], m[2]]));
  for (const city of JSON.parse(readFileSync(url("data/cities.json"))).cities) {
    assert.ok(ground[city.theme], `${city.id} has no ground for theme ${city.theme}`);
    has(`ground_${ground[city.theme]}`, PBR);
  }
});

test("the texture set stays small enough to ship", () => {
  const dir = url("runtime/textures/");
  const bytes = readdirSync(dir).reduce((n, f) => n + readFileSync(new URL(f, dir)).length, 0);
  assert.ok(bytes < 12e6, `${(bytes / 1e6).toFixed(1)} MB`);
});
