// Bakes every world texture to assets/runtime/textures: colour, normal, and occlusion/roughness/metalness.
// Run: node tool/bake_textures.mjs [name prefix]   (needs Google Chrome; set CHROME to its path if it is elsewhere)
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { startChrome } from "./chrome.mjs";

const ROOT = new URL("../", import.meta.url).pathname;
const OUT = path.join(ROOT, "assets/runtime/textures");
const prefix = process.argv[2] || "";
const { base, openPage, close } = await startChrome(ROOT);
try {
  await mkdir(OUT, { recursive: true });
  let queue;
  // Three tabs side by side: baking is single-threaded per tab.
  await Promise.all(
    Array.from({ length: 3 }, async () => {
      const page = await openPage(200, 200);
      await page.send("Page.navigate", { url: `${base}tool/bake/index.html` });
      await page.until("!!window.bake");
      queue ??= (await page.run("window.bakeNames")).filter((n) => n.startsWith(prefix));
      while (queue.length) {
        const maps = JSON.parse(await page.run(`window.bake(${JSON.stringify(queue.shift())})`));
        for (const [file, url] of Object.entries(maps)) await writeFile(path.join(OUT, `${file}.webp`), Buffer.from(url.split(",")[1], "base64"));
      }
      page.close();
    }),
  );
} finally {
  await close();
}
process.exit(0);
