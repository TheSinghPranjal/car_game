// Headless Chrome and a small file server for the tools that draw assets. Set CHROME to its path if it is elsewhere.
import { spawn } from "node:child_process";
import http from "node:http";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";

const CHROME = process.env.CHROME || "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
const TYPES = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".json": "application/json", ".webp": "image/webp" };
export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/** Serves `root` on loopback and starts Chrome with any extra `flags`. Call `close` when done. */
export async function startChrome(root, flags = []) {
  const server = http.createServer(async (req, res) => {
    const file = path.join(root, path.normalize(new URL(req.url, "http://x").pathname));
    try {
      const body = await readFile(file);
      res.writeHead(200, { "content-type": TYPES[path.extname(file)] || "application/octet-stream" }).end(body);
    } catch {
      res.writeHead(404).end();
    }
  });
  await new Promise((r) => server.listen(0, "127.0.0.1", r));
  const base = `http://127.0.0.1:${server.address().port}/`;
  const profile = await mkdtemp(path.join(tmpdir(), "rush-tool-"));
  const chrome = spawn(CHROME, ["--headless=new", "--remote-debugging-port=0", `--user-data-dir=${profile}`, "--use-angle=metal", "--no-first-run", "--mute-audio", ...flags, "about:blank"], { stdio: ["ignore", "ignore", "pipe"] });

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
    const run = async (expression) => {
      const { result, exceptionDetails } = await send("Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true });
      if (exceptionDetails) throw new Error(exceptionDetails.exception?.description || exceptionDetails.text);
      return result?.value;
    };
    const until = async (expression) => {
      for (let i = 0; i < 200; i++) {
        if (await run(expression)) return;
        await sleep(100);
      }
      throw new Error(`Timed out waiting for ${expression}`);
    };
    return { send, run, until, close: () => (send("Page.close"), ws.close()) };
  }

  const close = async () => {
    chrome.kill();
    server.close();
    await sleep(500);
    await rm(profile, { recursive: true, force: true }).catch(() => {});
  };
  return { base, openPage, close };
}
