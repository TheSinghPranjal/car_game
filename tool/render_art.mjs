// Renders the app's artwork from the game itself: car cut-outs and city views.
// Run: node tool/render_art.mjs   (needs Google Chrome; set CHROME to its path if it is elsewhere)
import { spawn } from "node:child_process";
import http from "node:http";
import { mkdtemp, readFile, rm, writeFile, mkdir } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";

const ROOT = new URL("../assets/", import.meta.url).pathname;
const CHROME = process.env.CHROME || "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
const TYPES = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".json": "application/json" };
const only = process.argv[2];

const server = http.createServer(async (req, res) => {
  const file = path.join(ROOT, "runtime", path.normalize(new URL(req.url, "http://x").pathname));
  try {
    const body = await readFile(file);
    res.writeHead(200, { "content-type": TYPES[path.extname(file)] || "application/octet-stream" }).end(body);
  } catch {
    res.writeHead(404).end();
  }
});
await new Promise((r) => server.listen(0, "127.0.0.1", r));
const base = `http://127.0.0.1:${server.address().port}/index.html`;
const profile = await mkdtemp(path.join(tmpdir(), "rush-art-"));
const chrome = spawn(CHROME, ["--headless=new", "--remote-debugging-port=0", `--user-data-dir=${profile}`, "--use-angle=metal", "--no-first-run", "--mute-audio", "about:blank"], { stdio: ["ignore", "ignore", "pipe"] });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const endpoint = await new Promise((resolve, reject) => {
  let log = "";
  chrome.stderr.on("data", (d) => {
    log += d;
    const m = log.match(/ws:\/\/([^/\s]+)/);
    if (m) resolve(m[1]);
  });
  setTimeout(() => reject(new Error("Chrome did not start")), 15000).unref();
});

async function openPage(width, height) {
  const tab = await (await fetch(`http://${endpoint}/json/new?about:blank`, { method: "PUT" })).json();
  const ws = new WebSocket(tab.webSocketDebuggerUrl);
  await new Promise((r) => (ws.onopen = r));
  let id = 0;
  const waiting = new Map();
  ws.onmessage = (e) => {
    const m = JSON.parse(e.data);
    waiting.get(m.id)?.(m.result);
    waiting.delete(m.id);
  };
  const send = (method, params = {}) => new Promise((r) => (waiting.set(++id, r), ws.send(JSON.stringify({ id, method, params }))));
  await send("Emulation.setDeviceMetricsOverride", { width, height, deviceScaleFactor: 1, mobile: false });
  const run = async (expression) => (await send("Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true })).result?.value;
  const until = async (expression) => {
    for (let i = 0; i < 200; i++) {
      if (await run(expression)) return;
      await sleep(100);
    }
    throw new Error(`Timed out waiting for ${expression}`);
  };
  return { send, run, until, close: () => (send("Page.close"), ws.close()) };
}

const json = async (name) => JSON.parse(await readFile(path.join(ROOT, `data/${name}.json`)));

async function renderCars() {
  await mkdir(path.join(ROOT, "images/cars"), { recursive: true });
  const page = await openPage(640, 320);
  await page.send("Page.navigate", { url: `${base}?art=1` });
  await page.until("typeof window.streetRushArt === 'function' && !!window.streetRushReady");
  for (const car of (await json("cars")).cars) {
    // Two layers let the app show any paint: the car in black, and the light that white paint adds.
    const layers = await page.run(`(() => {
      const black = window.streetRushArt(${JSON.stringify(car.id)}, "#000000");
      const white = window.streetRushArt(${JSON.stringify(car.id)}, "#ffffff");
      const url = (image) => {
        const c = document.createElement("canvas");
        c.width = image.width;
        c.height = image.height;
        c.getContext("2d").putImageData(image, 0, 0);
        return c.toDataURL("image/webp", 0.88);
      };
      const paint = new ImageData(black.width, black.height);
      for (let i = 0; i < paint.data.length; i += 4) {
        const add = [0, 1, 2].map((k) => Math.max(0, (white.data[i + k] * white.data[i + 3] - black.data[i + k] * black.data[i + 3]) / 255));
        const alpha = Math.max(...add);
        if (alpha < 2) continue;
        for (let k = 0; k < 3; k++) paint.data[i + k] = (add[k] / alpha) * 255;
        paint.data[i + 3] = alpha;
      }
      return JSON.stringify([url(black), url(paint)]);
    })()`);
    for (const [i, url] of JSON.parse(layers).entries()) {
      await writeFile(path.join(ROOT, `images/cars/${car.id}${i ? "_paint" : ""}.webp`), Buffer.from(url.split(",")[1], "base64"));
    }
  }
  page.close();
}

// Where and when each city looks its best: seconds of free driving before the shot.
const VIEWS = {
  neon_bay: { track: "nb_downtown_grid", time: "evening", at: 7 },
  dust_valley: { track: "dv_mesa_run", time: "evening", at: 6 },
  green_hills: { track: "gh_village", time: "day", at: 5 },
  old_quarter: { track: "oq_circuit", time: "evening", at: 6 },
  industrial_district: { track: "id_yard", time: "night", at: 6 },
  redstone_canyon: { track: "rc_switchback", time: "noon", at: 7 },
  frost_peak: { track: "fp_pass", time: "day", at: 5 },
  midnight_port: { track: "mp_pier", time: "night", at: 8 },
};

async function renderCity(city) {
  const view = VIEWS[city.id] || { time: "day", at: 5 };
  const track = view.track || (await json("tracks")).tracks.find((t) => t.cityId === city.id).id;
  const page = await openPage(960, 540);
  await page.send("Page.navigate", { url: `${base}?demo=1&mode=freedrive&auto=1&cycle=0&city=${city.id}&track=${track}&time=${view.time}&car=falcon_gt` });
  await page.until("window.streetRushDebug?.().state === 'Racing'");
  await sleep(view.at * 1000);
  await page.run("document.getElementById('hud').style.visibility = 'hidden'");
  await sleep(200);
  const shot = await page.send("Page.captureScreenshot", { format: "webp", quality: 82 });
  await writeFile(path.join(ROOT, `images/cities/${city.id}.webp`), Buffer.from(shot.data, "base64"));
  page.close();
}

try {
  if (only !== "cities") await renderCars();
  if (only !== "cars") {
    await mkdir(path.join(ROOT, "images/cities"), { recursive: true });
    // One at a time: a tab only animates while it is in front.
    for (const city of (await json("cities")).cities) await renderCity(city);
  }
} finally {
  chrome.kill();
  server.close();
  await sleep(500);
  await rm(profile, { recursive: true, force: true }).catch(() => {});
}
process.exit(0);
