// Measures the race runtime, or takes pictures of it.
// Run: node tool/profile_runtime.mjs bench [graphics=high] [track=nb_downtown_grid] [times=day,night] [frames=400] [cpu=1]
//      node tool/profile_runtime.mjs shots <output folder> [graphics=...] [track=a,b] [times=...] [size=1280x720] [at=2]
// cpu=6 slows the processor six times over, to stand in for a phone.
// Any other name=value is passed to the page. Timings run one at a time with the frame cap off; pictures run three at a time.
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { sleep, startChrome } from "./chrome.mjs";

const ROOT = new URL("../assets/", import.meta.url).pathname;
const args = process.argv.slice(2);
const mode = args.shift();
const out = mode === "shots" ? args.shift() : null;
if (!["bench", "shots"].includes(mode) || (mode === "shots" && !out)) throw new Error("Use: bench [name=value...] or shots <folder> [name=value...]");
const { graphics, track, times, size, frames, at, cpu, ...extra } = {
  graphics: "high", track: "nb_downtown_grid", times: mode === "bench" ? "day,night" : "day,noon,evening,night", size: "1280x720", frames: "400", at: "2", cpu: "1",
  cycle: "0", ...Object.fromEntries(args.map((a) => a.split("="))),
};
const { tracks } = JSON.parse(await readFile(path.join(ROOT, "data/tracks.json")));
const [width, height] = size.split("x").map(Number);
const jobs = track.split(",").flatMap((t) => times.split(",").map((time) => ({ track: t, time })));

async function drive(job, base, openPage) {
  const page = await openPage(width, height);
  const city = tracks.find((t) => t.id === job.track).cityId;
  const query = new URLSearchParams({ demo: 1, mode: "freedrive", auto: 1, car: "falcon_gt", city, graphics, ...job, ...extra });
  await page.send("Page.enable");
  await page.send("Page.addScriptToEvaluateOnNewDocument", {
    source: "window.__errors = []; const e = console.error; console.error = (...a) => { window.__errors.push(a.map((x) => x?.stack || String(x)).join(' ').slice(0, 1500)); e(...a); }; addEventListener('error', (x) => window.__errors.push(x.message));",
  });
  await page.send("Page.navigate", { url: `${base}index.html?${query}` });
  await page.until("window.__errors?.length > 0 || window.streetRushDebug?.().state === 'Racing'");
  const [error] = JSON.parse(await page.run("JSON.stringify(window.__errors)"));
  if (error) throw new Error(`The page failed: ${error}`);
  return page;
}

async function report(page) {
  const errors = JSON.parse(await page.run("JSON.stringify(window.__errors)"));
  if (!errors.length) return;
  process.exitCode = 1;
  console.log("ERRORS", errors.slice(0, 3).join("\n"));
}

if (mode === "bench") {
  const { base, openPage, close } = await startChrome(path.join(ROOT, "runtime"), ["--disable-gpu-vsync", "--disable-frame-rate-limit"]);
  try {
    for (const job of jobs) {
      const page = await drive(job, base, openPage);
      if (Number(cpu) > 1) await page.send("Emulation.setCPUThrottlingRate", { rate: Number(cpu) });
      await sleep(1000);
      const s = await page.run(`new Promise((done) => {
        const frames = [];
        let last = performance.now();
        const tick = (now) => {
          frames.push(now - last);
          last = now;
          if (frames.length < ${frames}) return requestAnimationFrame(tick);
          const mean = frames.reduce((a, b) => a + b) / frames.length;
          frames.sort((a, b) => a - b);
          const pick = (q) => frames[Math.floor((frames.length - 1) * q)];
          const { calls, triangles, pixelRatio } = window.streetRushDebug();
          done({ mean, p50: pick(0.5), p99: pick(0.99), worst: pick(1), over33: frames.filter((f) => f > 33).length, calls, triangles, pixelRatio });
        };
        requestAnimationFrame(tick);
      })`);
      console.log(graphics, job.track, job.time, Object.entries(s).map(([k, v]) => `${k}=${Math.round(v * 100) / 100}`).join(" "));
      await report(page);
      page.close();
      await sleep(300);
    }
  } finally {
    await close();
  }
} else {
  await mkdir(out, { recursive: true });
  // A tab only animates while it is in front, so each picture gets its own browser.
  const worker = async () => {
    while (jobs.length) {
      const job = jobs.shift();
      const { base, openPage, close } = await startChrome(path.join(ROOT, "runtime"));
      // A browser that stops answering must not hold up the rest.
      const stuck = setTimeout(() => {
        console.log(`Gave up on ${job.track} ${job.time}`);
        process.exitCode = 1;
        close();
      }, 25000);
      try {
        const page = await drive(job, base, openPage);
        await sleep(Number(at) * 1000);
        const shot = await page.send("Page.captureScreenshot", { format: "png" });
        await writeFile(path.join(out, `${graphics}_${job.track}_${job.time}.png`), Buffer.from(shot.data, "base64"));
        await report(page);
      } finally {
        clearTimeout(stuck);
        await close();
      }
    }
  };
  await Promise.all([worker(), worker(), worker()]);
}
process.exit();
