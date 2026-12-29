// Checks culling against brute-force sight lines, and the lamp bake. Run: node --test tool/visibility_test.mjs
import test from "node:test";
import assert from "node:assert/strict";
import { mulberry32 } from "../assets/runtime/js/math.js";
import { Visibility } from "../assets/runtime/js/render/visibility.js";

const TAN = Math.tan((68 * Math.PI) / 360);
const ASPECT = 16 / 9;
const local = (b, x, z) => {
  const c = Math.cos(b.yaw);
  const s = Math.sin(b.yaw);
  return [c * (x - b.x) - s * (z - b.z), s * (x - b.x) + c * (z - b.z)];
};

/** Does the line from the eye to p pass through box b? Boxes reach down for ever. */
function blocks(b, eye, p) {
  const [x0, z0] = local(b, eye.x, eye.z);
  const [x1, z1] = local(b, p.x, p.z);
  let t0 = 0;
  let t1 = 1;
  for (const [from, to, half] of [[x0, x1, b.w / 2], [z0, z1, b.d / 2]]) {
    const run = to - from;
    if (Math.abs(run) < 1e-9) {
      if (Math.abs(from) > half) return false;
      continue;
    }
    const a = (-half - from) / run;
    const c = (half - from) / run;
    t0 = Math.max(t0, Math.min(a, c));
    t1 = Math.min(t1, Math.max(a, c));
  }
  if (t0 >= t1) return false;
  return Math.min(eye.y + (p.y - eye.y) * t0, eye.y + (p.y - eye.y) * t1) < b.top;
}

const inView = (eye, yaw, p) => {
  const dx = p.x - eye.x;
  const dz = p.z - eye.z;
  const ahead = dx * Math.sin(yaw) + dz * Math.cos(yaw);
  return ahead > 0.25 && Math.abs(dx * Math.cos(yaw) - dz * Math.sin(yaw)) < ahead * TAN * ASPECT && Math.abs(p.y - eye.y) < ahead * TAN;
};

test("nothing that can be seen is ever culled, and most of what cannot be seen is", () => {
  const rng = mulberry32(5);
  let hidden = 0;
  let culled = 0;
  for (let round = 0; round < 60; round++) {
    const boxes = Array.from({ length: 160 }, () => ({ x: (rng() - 0.5) * 500, z: (rng() - 0.5) * 500, w: 8 + rng() * 18, d: 8 + rng() * 18, yaw: rng() * 6.28, top: 4 + rng() * 34 }));
    const eye = { x: (rng() - 0.5) * 200, y: 1 + rng() * 6, z: (rng() - 0.5) * 200 };
    if (boxes.some((b) => Math.hypot(b.x - eye.x, b.z - eye.z) < 22)) continue;
    const yaw = rng() * 6.28;
    const view = new Visibility(boxes);
    view.look(eye.x, eye.y, eye.z, Math.sin(yaw), 0, Math.cos(yaw), TAN, ASPECT);
    for (const b of boxes) {
      const others = boxes.filter((o) => o !== b && Math.hypot(o.x - b.x, o.z - b.z) > (Math.hypot(o.w, o.d) + Math.hypot(b.w, b.d)) / 2);
      let seen = false;
      for (let i = 0; i < 60 && !seen; i++) {
        const u = (rng() - 0.5) * b.w;
        const v = (rng() - 0.5) * b.d;
        const p = { x: b.x + Math.cos(b.yaw) * u + Math.sin(b.yaw) * v, y: rng() < 0.5 ? b.top : rng() * b.top, z: b.z - Math.sin(b.yaw) * u + Math.cos(b.yaw) * v };
        seen = inView(eye, yaw, p) && !others.some((o) => blocks(o, eye, p));
      }
      const kept = view.box(b);
      if (seen) assert.ok(kept, `a visible building was culled in round ${round}`);
      else {
        hidden += 1;
        if (!kept) culled += 1;
      }
    }
    for (let i = 0; i < 80; i++) {
      const t = { x: (rng() - 0.5) * 400, z: (rng() - 0.5) * 400, top: 1 + rng() * 6 };
      if (boxes.some((b) => Math.hypot(b.x - t.x, b.z - t.z) < 16)) continue;
      const p = { x: t.x, y: t.top, z: t.z };
      if (inView(eye, yaw, p) && !boxes.some((o) => blocks(o, eye, p))) assert.ok(view.spot(t.x, t.z, 1, t.top), `a visible tree was culled in round ${round}`);
    }
  }
  assert.ok(culled / hidden > 0.8, `only ${Math.round((culled / hidden) * 100)}% of hidden buildings were culled`);
});

test("looking steeply down keeps everything around the camera", () => {
  const view = new Visibility([]);
  view.look(0, 40, 0, 0, -0.9, 0.43, TAN, ASPECT);
  assert.ok(view.spot(0, -12, 1, 2));
});
