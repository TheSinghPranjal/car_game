// Renders the app's artwork from the game itself: car cut-outs and city views.
// Run: node tool/render_art.mjs [cars|cities]   (needs Google Chrome; set CHROME to its path if it is elsewhere)
import { readFile, writeFile, mkdir } from "node:fs/promises";
import path from "node:path";
import { sleep, startChrome } from "./chrome.mjs";

const ROOT = new URL("../assets/", import.meta.url).pathname;
const only = process.argv[2];

const json = async (name) => JSON.parse(await readFile(path.join(ROOT, `data/${name}.json`)));

async function renderCars(openPage, base) {
  await mkdir(path.join(ROOT, "images/cars"), { recursive: true });
  // Drawn large and far enough back to hold the whole car and its shadow, then cropped to fit.
  const page = await openPage(1280, 640);
  await page.send("Page.navigate", { url: `${base}index.html?art=1` });
  await page.until("typeof window.streetRushArt === 'function' && !!window.streetRushReady");
  for (const car of (await json("cars")).cars) {
    // Two layers let the app show any paint: the car in black, and the light that white paint adds.
    const layers = await page.run(`(() => {
      const black = window.streetRushArt(${JSON.stringify(car.id)}, "#000000", 0.72, 1.15);
      const white = window.streetRushArt(${JSON.stringify(car.id)}, "#ffffff", 0.72, 1.15);
      let [x0, y0, x1, y1] = [black.width, black.height, 0, 0];
      for (let i = 3; i < black.data.length; i += 4) {
        if (black.data[i] < 24) continue;
        const x = (i >> 2) % black.width;
        const y = Math.floor((i >> 2) / black.width);
        [x0, y0, x1, y1] = [Math.min(x0, x), Math.min(y0, y), Math.max(x1, x), Math.max(y1, y)];
      }
      const scale = Math.min(624 / (x1 - x0), 308 / (y1 - y0));
      const url = (image) => {
        const whole = document.createElement("canvas");
        whole.width = image.width;
        whole.height = image.height;
        whole.getContext("2d").putImageData(image, 0, 0);
        const c = document.createElement("canvas");
        c.width = 640;
        c.height = 320;
        const g = c.getContext("2d");
        g.imageSmoothingQuality = "high";
        g.drawImage(whole, 320 - ((x0 + x1) / 2) * scale, 160 - ((y0 + y1) / 2) * scale, image.width * scale, image.height * scale);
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

async function renderCity(openPage, base, city) {
  const view = VIEWS[city.id] || { time: "day", at: 5 };
  const track = view.track || (await json("tracks")).tracks.find((t) => t.cityId === city.id).id;
  const page = await openPage(960, 540);
  await page.send("Page.navigate", { url: `${base}index.html?demo=1&mode=freedrive&auto=1&cycle=0&city=${city.id}&track=${track}&time=${view.time}&car=falcon_gt` });
  await page.until("window.streetRushDebug?.().state === 'Racing'");
  await sleep(view.at * 1000);
  await page.run("document.getElementById('hud').style.visibility = 'hidden'");
  await sleep(200);
  const shot = await page.send("Page.captureScreenshot", { format: "webp", quality: 82 });
  await writeFile(path.join(ROOT, `images/cities/${city.id}.webp`), Buffer.from(shot.data, "base64"));
  page.close();
}

/** Runs `work(openPage, base)` in a Chrome of its own. */
async function withChrome(work) {
  const { base, openPage, close } = await startChrome(path.join(ROOT, "runtime"));
  try {
    await work(openPage, base);
  } finally {
    await close();
  }
}

if (only !== "cities") await withChrome(renderCars);
if (only !== "cars") {
  await mkdir(path.join(ROOT, "images/cities"), { recursive: true });
  // A tab only animates while it is in front, so each view gets its own browser, three at a time.
  const queue = (await json("cities")).cities;
  const worker = async () => {
    while (queue.length) {
      const city = queue.shift();
      await withChrome((openPage, base) => renderCity(openPage, base, city));
    }
  };
  await Promise.all([worker(), worker(), worker()]);
}
process.exit(0);
