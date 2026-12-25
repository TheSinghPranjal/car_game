// Draws the man-made surfaces: facades, shop fronts, cladding, roof tiles, barriers and the sign atlas.
// Each painter returns canvases: colour, data (R height, G roughness, B metalness) and, where lit, glow.
import { hashString, mulberry32 } from "/assets/runtime/js/math.js";
import { SIGN_RECTS } from "/assets/runtime/js/render/sign_atlas.js";

/** Drawn at twice the working size, so edges written in whole units come out crisp. */
function surface(w, h = w, scale = 2) {
  const c = document.createElement("canvas");
  c.width = w * scale;
  c.height = h * scale;
  const ctx = c.getContext("2d", { willReadFrequently: true });
  ctx.scale(scale, scale);
  return { c, ctx, w, h };
}

/** Share of rooms with the lights on at night. */
const LIT_SHARE = { curtain: 0.42, ribbon: 0.45, stone: 0.36, brick: 0.34, mill: 0.4, adobe: 0.4, render: 0.42, timber: 0.5 };

function grain(s, amount, rng) {
  const img = s.ctx.getImageData(0, 0, s.c.width, s.c.height);
  const d = img.data;
  for (let i = 0; i < d.length; i += 4) {
    const n = (rng() * 2 - 1) * amount;
    d[i] += n;
    d[i + 1] += n;
    d[i + 2] += n;
  }
  s.ctx.putImageData(img, 0, 0);
}

function blotches(ctx, w, h, count, rgb, alpha, radius, rng) {
  for (let i = 0; i < count; i++) {
    const x = rng() * w;
    const y = rng() * h;
    const r = radius * (0.4 + rng());
    // Drawn wrapped so the tile has no visible seam.
    for (const dx of [-w, 0, w]) {
      for (const dy of [-h, 0, h]) {
        if (x + dx < -r || x + dx > w + r || y + dy < -r || y + dy > h + r) continue;
        const g = ctx.createRadialGradient(x + dx, y + dy, 0, x + dx, y + dy, r);
        g.addColorStop(0, `rgba(${rgb},${alpha})`);
        g.addColorStop(1, `rgba(${rgb},0)`);
        ctx.fillStyle = g;
        ctx.fillRect(x + dx - r, y + dy - r, r * 2, r * 2);
      }
    }
  }
}

function streaks(ctx, w, h, count, rgb, alpha, rng) {
  for (let i = 0; i < count; i++) {
    const x = rng() * w;
    const y = rng() * h * 0.7;
    const len = h * (0.1 + rng() * 0.3);
    const g = ctx.createLinearGradient(0, y, 0, y + len);
    g.addColorStop(0, `rgba(${rgb},${alpha * rng()})`);
    g.addColorStop(1, `rgba(${rgb},0)`);
    ctx.fillStyle = g;
    ctx.fillRect(x, y, 1 + rng() * 4, len);
  }
}

/** Packed data canvas: R = height for bumpMap, G = roughness, B = metalness. */
const pack = (height, rough, metal) => `rgb(${Math.round(height * 255)},${Math.round(rough * 255)},${Math.round(metal * 255)})`;

const LIT = ["#ffd9a0", "#ffcf8a", "#ffe7c2", "#fff1da", "#d9e8ff", "#ffc26e"];

const CELL = 128;

/** Window rectangles inside one bay, in pixels of a CELL-sized cell. */
const WINDOWS = {
  curtain: [[3, 4, 59, 88], [66, 4, 59, 88]],
  ribbon: [[0, 24, 62, 68], [65, 24, 63, 68]],
  stone: [[32, 26, 64, 76]],
  brick: [[34, 28, 60, 74]],
  mill: [[16, 20, 96, 88]],
  adobe: [[44, 40, 40, 44]],
  render: [[38, 30, 52, 62]],
  timber: [[36, 30, 56, 62]],
};

function glassPane(ctx, x, y, w, h, rng, { base, blinds = 0.3, muntins = 0 }) {
  const g = ctx.createLinearGradient(x, y, x + w * 0.4, y + h);
  g.addColorStop(0, base[0]);
  g.addColorStop(0.55, base[1]);
  g.addColorStop(1, base[2]);
  ctx.fillStyle = g;
  ctx.fillRect(x, y, w, h);
  if (rng() < blinds) {
    ctx.fillStyle = `rgba(214,208,194,${0.25 + rng() * 0.35})`;
    ctx.fillRect(x, y, w, h * (0.15 + rng() * 0.55));
  }
  // Reveal shadow under the lintel and down one jamb sells the recess.
  ctx.fillStyle = "rgba(0,0,0,0.42)";
  ctx.fillRect(x, y, w, 5);
  ctx.fillStyle = "rgba(0,0,0,0.25)";
  ctx.fillRect(x, y, 4, h);
  ctx.fillStyle = "rgba(225,238,250,0.10)";
  ctx.beginPath();
  ctx.moveTo(x + w * 0.45, y);
  ctx.lineTo(x + w * 0.8, y);
  ctx.lineTo(x + w * 0.4, y + h);
  ctx.lineTo(x + w * 0.05, y + h);
  ctx.fill();
  if (muntins) {
    ctx.fillStyle = "rgba(28,30,32,0.9)";
    for (let i = 1; i < muntins; i++) ctx.fillRect(x + (w * i) / muntins - 1.5, y, 3, h);
    for (let i = 1; i < muntins; i++) ctx.fillRect(x, y + (h * i) / muntins - 1.5, w, 3);
  }
}

/** Quarter-metre bricks in running bond. Joints and each brick's own height go to the data canvas. */
function brickwork(ctx, D, w, h, rng, base) {
  ctx.fillStyle = "#9a9086";
  ctx.fillRect(0, 0, w, h);
  D.fillStyle = pack(0.5, 0.96, 0);
  D.fillRect(0, 0, w, h);
  const n = 48;
  const bw = w / n;
  const bh = 4;
  for (let row = 0; row * bh < h; row++) {
    const bricks = Array.from({ length: n }, () => {
      const burnt = rng() < 0.08 ? 0.62 : 1;
      return [(0.78 + rng() * 0.36) * burnt, 0.93 + rng() * 0.14, 0.6 + rng() * 0.12, 0.82 + rng() * 0.12];
    });
    for (let i = -1; i < n; i++) {
      // The brick cut by the left edge is the one cut by the right, so the tile has no seam.
      const [v, warm, height, rough] = bricks[(i + n) % n];
      const x = i * bw + (row % 2) * (bw / 2);
      ctx.fillStyle = `rgb(${base[0] * v},${base[1] * v * warm},${base[2] * v * warm})`;
      ctx.fillRect(x, row * bh, bw - 0.8, bh - 0.8);
      D.fillStyle = pack(height, rough, 0);
      D.fillRect(x, row * bh, bw - 0.8, bh - 0.8);
    }
  }
}

const GLASS_DARK = ["#5d7388", "#2b3a49", "#1c2732"];
const GLASS_CLEAR = ["#8fb0c6", "#55768e", "#3d5a70"];

function paintWall(name, s, d, rng) {
  const { ctx, w, h } = s;
  const D = d.ctx;
  if (name === "curtain" || name === "ribbon") {
    ctx.fillStyle = name === "curtain" ? "#8b98a3" : "#c9ccca";
    ctx.fillRect(0, 0, w, h);
    D.fillStyle = name === "curtain" ? pack(0.6, 0.35, 0.4) : pack(0.65, 0.75, 0);
    D.fillRect(0, 0, w, h);
  } else if (name === "stone") {
    ctx.fillStyle = "#cfcac0";
    ctx.fillRect(0, 0, w, h);
    D.fillStyle = pack(0.7, 0.88, 0);
    D.fillRect(0, 0, w, h);
    for (let y = 0; y < h; y += 32) {
      for (let x = -32; x < w; x += 64) {
        const ox = (y / 32) % 2 ? 32 : 0;
        ctx.fillStyle = `rgba(${rng() > 0.5 ? "255,250,240" : "90,84,74"},${rng() * 0.12})`;
        ctx.fillRect(x + ox, y, 63, 31);
        ctx.fillStyle = "rgba(70,64,56,0.4)";
        ctx.fillRect(x + ox + 63, y, 1, 32);
        D.fillStyle = pack(0.52, 0.95, 0);
        D.fillRect(x + ox + 62.5, y, 1.5, 32);
      }
      ctx.fillStyle = "rgba(70,64,56,0.4)";
      ctx.fillRect(0, y, w, 1.5);
      D.fillStyle = pack(0.5, 0.95, 0);
      D.fillRect(0, y, w, 1.5);
    }
  } else if (name === "brick" || name === "mill") {
    brickwork(ctx, D, w, h, rng, name === "brick" ? [172, 104, 82] : [150, 98, 78]);
  } else if (name === "timber") {
    ctx.fillStyle = "#9a6c44";
    ctx.fillRect(0, 0, w, h);
    D.fillStyle = pack(0.7, 0.85, 0);
    D.fillRect(0, 0, w, h);
    for (let y = 0; y < h; y += 16) {
      const v = 0.78 + rng() * 0.35;
      ctx.fillStyle = `rgb(${154 * v},${106 * v},${66 * v})`;
      ctx.fillRect(0, y, w, 14);
      for (let k = 0; k < 5; k++) {
        ctx.fillStyle = `rgba(50,28,12,${rng() * 0.22})`;
        ctx.fillRect(0, y + rng() * 13, w, 1);
      }
      ctx.fillStyle = "rgba(30,16,8,0.75)";
      ctx.fillRect(0, y + 14, w, 2);
      D.fillStyle = pack(0.35, 0.95, 0);
      D.fillRect(0, y + 14, w, 2);
    }
  } else {
    ctx.fillStyle = name === "adobe" ? "#d8b48a" : "#ebe5d8";
    ctx.fillRect(0, 0, w, h);
    D.fillStyle = pack(0.7, 0.96, 0);
    D.fillRect(0, 0, w, h);
    blotches(D, w, h, 40, "120,245,0", 0.5, 40, rng);
    blotches(ctx, w, h, 40, name === "adobe" ? "150,104,66" : "168,158,138", 0.16, 60, rng);
  }
}

function paintWindow(name, ctx, D, x, y, rects, rng) {
  if (name === "curtain") {
    ctx.fillStyle = "#4c5b68";
    ctx.fillRect(x, y + 94, CELL, 32);
    ctx.fillStyle = "rgba(255,255,255,0.08)";
    ctx.fillRect(x, y + 94, CELL, 3);
    D.fillStyle = pack(0.45, 0.3, 0.3);
    D.fillRect(x, y + 94, CELL, 32);
  }
  if (name === "ribbon") {
    ctx.fillStyle = "rgba(40,44,48,0.35)";
    ctx.fillRect(x, y + 92, CELL, 4);
    ctx.fillRect(x + 126, y, 2, CELL);
    ctx.fillStyle = "rgba(255,255,255,0.35)";
    ctx.fillRect(x, y + 20, CELL, 4);
  }
  for (const [rx, ry, rw, rh] of rects) {
    const px = x + rx;
    const py = y + ry;
    const framed = name !== "curtain" && name !== "ribbon";
    if (framed) {
      const surround = { stone: "#e2ddd2", brick: "#d6cdbf", mill: "#6f665c", adobe: "#a87c54", render: "#f4f0e6", timber: "#5a3a22" }[name];
      ctx.fillStyle = surround;
      ctx.fillRect(px - 6, py - 7, rw + 12, rh + 13);
      ctx.fillStyle = "rgba(0,0,0,0.3)";
      ctx.fillRect(px - 9, py + rh + 6, rw + 18, 5);
      ctx.fillStyle = surround;
      ctx.fillRect(px - 9, py + rh, rw + 18, 6);
      D.fillStyle = pack(0.95, 0.8, 0);
      D.fillRect(px - 9, py + rh, rw + 18, 6);
      D.fillStyle = pack(0.82, 0.85, 0);
      D.fillRect(px - 6, py - 7, rw + 12, rh + 7);
      ctx.fillStyle = name === "timber" || name === "render" ? "#efe9dc" : "#2c3236";
      ctx.fillRect(px - 2, py - 2, rw + 4, rh + 4);
      if (name === "render") {
        for (const sx of [px - 24, px + rw + 6]) {
          ctx.fillStyle = "#56705f";
          ctx.fillRect(sx, py - 3, 18, rh + 5);
          ctx.fillStyle = "rgba(0,0,0,0.28)";
          for (let k = 0; k < rh; k += 5) ctx.fillRect(sx + 2, py + k, 14, 2);
          D.fillStyle = pack(0.9, 0.7, 0);
          D.fillRect(sx, py - 3, 18, rh + 5);
        }
      }
    }
    glassPane(ctx, px, py, rw, rh, rng, {
      base: framed ? GLASS_DARK : GLASS_CLEAR,
      blinds: name === "mill" ? 0 : 0.32,
      muntins: { mill: 4, brick: 2, render: 2, timber: 2, adobe: 2 }[name] || 0,
    });
    D.fillStyle = framed ? pack(0.12, 0.16, 0.1) : pack(0.4, 0.09, 0.55);
    D.fillRect(px, py, rw, rh);
  }
}

export function facade(name) {
    const rng = mulberry32(hashString(`facade:${name}`));
    const s = surface(CELL * 4);
    const d = surface(CELL * 4);
    const rects = WINDOWS[name];
    paintWall(name, s, d, rng);
    for (let by = 0; by < 4; by++) for (let bx = 0; bx < 4; bx++) paintWindow(name, s.ctx, d.ctx, bx * CELL, by * CELL, rects, rng);
    if (name !== "curtain" && name !== "ribbon") streaks(s.ctx, s.w, s.h, 70, "44,38,32", 0.22, rng);
    grain(s, 7, rng);

    // The glow map covers 8 by 8 bays so lit rooms repeat half as often as walls.
    const e = surface(CELL * 4, CELL * 4, 1);
    e.ctx.fillStyle = "#000";
    e.ctx.fillRect(0, 0, e.w, e.h);
    e.ctx.scale(0.5, 0.5);
    for (let by = 0; by < 8; by++) {
      const floorLit = rng() < 0.16 ? 0.85 : LIT_SHARE[name] * (0.5 + rng() * 0.8);
      for (let bx = 0; bx < 8; bx++) {
        const together = rng() < floorLit;
        for (const [rx, ry, rw, rh] of rects) {
          if (!together && rng() > 0.08) continue;
          const x = bx * CELL + rx;
          const y = by * CELL + ry;
          const g = e.ctx.createLinearGradient(0, y, 0, y + rh);
          const c = LIT[Math.floor(rng() * LIT.length)];
          e.ctx.globalAlpha = 0.45 + rng() * 0.5;
          g.addColorStop(0, c);
          g.addColorStop(1, "#5a3d1c");
          e.ctx.fillStyle = g;
          e.ctx.fillRect(x, y, rw, rh);
          e.ctx.globalAlpha = 1;
          e.ctx.fillStyle = "rgba(0,0,0,0.55)";
          if (rng() < 0.4) e.ctx.fillRect(x + rng() * rw * 0.7, y + rh * 0.55, rw * 0.28, rh * 0.45);
          if (name === "mill") {
            for (let k = 1; k < 4; k++) {
              e.ctx.fillRect(x + (rw * k) / 4 - 2, y, 4, rh);
              e.ctx.fillRect(x, y + (rh * k) / 4 - 2, rw, 4);
            }
          }
        }
      }
    }
    return { color: s.c, data: d.c, glow: e.c };
}

export function front(name) {
    const rng = mulberry32(hashString(`front:${name}`));
    const B = 256;
    const s = surface(B * 4, B);
    const d = surface(B * 4, B);
    const e = surface(B * 4, B);
    const { ctx } = s;
    const D = d.ctx;
    const E = e.ctx;
    E.fillStyle = "#000";
    E.fillRect(0, 0, e.w, e.h);
    ctx.fillStyle = name === "loading" ? "#8e8c86" : "#3a3f44";
    ctx.fillRect(0, 0, s.w, s.h);
    D.fillStyle = pack(0.7, 0.8, 0);
    D.fillRect(0, 0, d.w, d.h);

    const glass = (x, y, w, h, warm) => {
      const g = ctx.createLinearGradient(0, y, 0, y + h);
      g.addColorStop(0, "#6d8494");
      g.addColorStop(0.5, "#33424d");
      g.addColorStop(1, "#232b31");
      ctx.fillStyle = g;
      ctx.fillRect(x, y, w, h);
      ctx.fillStyle = "rgba(0,0,0,0.45)";
      ctx.fillRect(x, y, w, 7);
      ctx.fillStyle = "rgba(230,240,248,0.13)";
      ctx.beginPath();
      ctx.moveTo(x + w * 0.5, y);
      ctx.lineTo(x + w * 0.85, y);
      ctx.lineTo(x + w * 0.45, y + h);
      ctx.lineTo(x + w * 0.1, y + h);
      ctx.fill();
      D.fillStyle = pack(0.15, 0.1, 0.2);
      D.fillRect(x, y, w, h);
      const eg = E.createLinearGradient(0, y, 0, y + h);
      eg.addColorStop(0, warm);
      eg.addColorStop(1, "#4a3218");
      E.fillStyle = eg;
      E.fillRect(x, y, w, h);
      for (let k = 0; k < 5; k++) {
        const pw = 8 + rng() * 26;
        const ph = 20 + rng() * h * 0.45;
        const px = x + rng() * (w - pw);
        E.fillStyle = "rgba(20,14,8,0.6)";
        E.fillRect(px, y + h - ph, pw, ph);
        ctx.fillStyle = `rgba(${120 + rng() * 90},${100 + rng() * 80},${90 + rng() * 70},0.3)`;
        ctx.fillRect(px, y + h - ph, pw, ph);
      }
    };

    const palette = ["#a8463c", "#2f6f73", "#c79a3e", "#4a5a8c"];
    for (let i = 0; i < 4; i++) {
      const x = i * B;
      if (name === "shop") {
        ctx.fillStyle = "#26292d";
        ctx.fillRect(x, 0, B, B);
        ctx.fillStyle = palette[i];
        ctx.fillRect(x + 8, 14, B - 16, 44);
        D.fillStyle = pack(0.95, 0.6, 0);
        D.fillRect(x + 8, 14, B - 16, 44);
        // Invented pictograms only: no lettering or trademarks.
        ctx.fillStyle = "#f3ecdc";
        E.fillStyle = "#e8d9b8";
        for (const c of [ctx, E]) {
          c.beginPath();
          if (i === 0) c.arc(x + 128, 36, 13, 0, Math.PI * 2);
          else if (i === 1) c.rect(x + 92, 30, 72, 12);
          else if (i === 2) {
            c.moveTo(x + 128, 21);
            c.lineTo(x + 146, 51);
            c.lineTo(x + 110, 51);
          } else for (let k = 0; k < 4; k++) c.rect(x + 86 + k * 24, 27, 12, 18);
          c.fill();
        }
        const door = i % 2 ? 160 : 20;
        glass(x + 14, 74, B - 28, 150, LIT[i % LIT.length]);
        ctx.fillStyle = "#1b1e21";
        ctx.fillRect(x + door - 6, 74, 6, 176);
        ctx.fillRect(x + door + 76, 74, 6, 176);
        glass(x + door, 74, 76, 172, LIT[(i + 2) % LIT.length]);
        ctx.fillStyle = "#c8ccd0";
        ctx.fillRect(x + door + (i % 2 ? 8 : 62), 150, 5, 44);
        ctx.fillStyle = "#15181a";
        ctx.fillRect(x + door + 36, 74, 4, 172);
        for (let k = 1; k < 3; k++) ctx.fillRect(x + 14 + ((B - 28) * k) / 3, 74, 4, 150);
        ctx.fillRect(x, 246, B, 10);
      } else if (name === "lobby") {
        ctx.fillStyle = "#4d565e";
        ctx.fillRect(x, 0, B, B);
        for (let k = 0; k < 2; k++) glass(x + 6 + k * 125, 26, 119, 222, "#fff0d0");
        ctx.fillStyle = "#cfd4d8";
        ctx.fillRect(x, 20, B, 5);
        ctx.fillRect(x + 126, 24, 4, 224);
        ctx.fillRect(x, 24, 5, 224);
        if (i === 1) {
          ctx.fillStyle = "#1c2024";
          ctx.fillRect(x + 60, 92, 136, 5);
          for (const k of [60, 126, 192]) ctx.fillRect(x + k, 92, 5, 156);
          ctx.fillStyle = "#e6e9ec";
          ctx.fillRect(x + 118, 150, 4, 50);
          ctx.fillRect(x + 134, 150, 4, 50);
        }
      } else {
        ctx.fillStyle = "#86837c";
        ctx.fillRect(x, 0, B, B);
        const dx = x + 24;
        ctx.fillStyle = "#c9a32c";
        ctx.fillRect(dx - 8, 36, 8, 220);
        ctx.fillRect(dx + 208, 36, 8, 220);
        ctx.fillStyle = "#3a3d40";
        ctx.fillRect(dx, 30, 208, 226);
        for (let y = 40; y < 256; y += 9) {
          const v = 150 + rng() * 14;
          ctx.fillStyle = `rgb(${v},${v + 4},${v + 6})`;
          ctx.fillRect(dx, y, 208, 7);
          D.fillStyle = pack(0.75, 0.5, 0.4);
          D.fillRect(dx, y, 208, 7);
          D.fillStyle = pack(0.45, 0.6, 0.3);
          D.fillRect(dx, y + 7, 208, 2);
        }
        if (i % 2 === 0) {
          for (let k = 0; k < 4; k++) {
            ctx.fillStyle = "#26323a";
            ctx.fillRect(dx + 16 + k * 46, 92, 34, 18);
            E.fillStyle = "#c98c48";
            E.fillRect(dx + 16 + k * 46, 92, 34, 18);
          }
        }
        ctx.save();
        ctx.beginPath();
        ctx.rect(dx, 238, 208, 18);
        ctx.clip();
        for (let k = -1; k < 14; k++) {
          ctx.fillStyle = k % 2 ? "#1c1c1c" : "#d9ae2f";
          ctx.beginPath();
          ctx.moveTo(dx + k * 18, 256);
          ctx.lineTo(dx + k * 18 + 18, 256);
          ctx.lineTo(dx + k * 18 + 36, 238);
          ctx.lineTo(dx + k * 18 + 18, 238);
          ctx.fill();
        }
        ctx.restore();
      }
    }
    streaks(ctx, s.w, s.h, 60, "20,18,16", 0.3, rng);
    grain(s, 6, rng);
    return { color: s.c, data: d.c, glow: e.c };
}

export function corrugated() {
    const rng = mulberry32(77);
    const s = surface(512);
    const d = surface(512);
    s.ctx.fillStyle = "#c3c7c8";
    s.ctx.fillRect(0, 0, 512, 512);
    for (let x = 0; x < 512; x += 16) {
      const g = s.ctx.createLinearGradient(x, 0, x + 16, 0);
      g.addColorStop(0, "rgba(20,24,28,0.42)");
      g.addColorStop(0.3, "rgba(255,255,255,0.22)");
      g.addColorStop(0.65, "rgba(255,255,255,0.04)");
      g.addColorStop(1, "rgba(20,24,28,0.42)");
      s.ctx.fillStyle = g;
      s.ctx.fillRect(x, 0, 16, 512);
      const b = d.ctx.createLinearGradient(x, 0, x + 16, 0);
      b.addColorStop(0, pack(0.2, 0.62, 0.35));
      b.addColorStop(0.35, pack(0.95, 0.5, 0.35));
      b.addColorStop(0.65, pack(0.95, 0.5, 0.35));
      b.addColorStop(1, pack(0.2, 0.62, 0.35));
      d.ctx.fillStyle = b;
      d.ctx.fillRect(x, 0, 16, 512);
    }
    for (const y of [0, 256]) {
      s.ctx.fillStyle = "rgba(20,22,24,0.5)";
      s.ctx.fillRect(0, y, 512, 3);
      s.ctx.fillStyle = "rgba(60,60,60,0.5)";
      for (let x = 8; x < 512; x += 32) s.ctx.fillRect(x - 1, y + 8, 3, 3);
    }
    streaks(s.ctx, 512, 512, 60, "118,62,28", 0.5, rng);
    blotches(s.ctx, 512, 512, 18, "104,60,34", 0.14, 50, rng);
    grain(s, 6, rng);
    return { color: s.c, data: d.c };
}

export function signs() {
    const s = surface(1024, 1024, 1);
    const { ctx } = s;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    const checks = (x, y, w, h, n) => {
      const size = h / n;
      for (let r = 0; r < n; r++) {
        for (let c = 0; c * size < w; c++) {
          ctx.fillStyle = (r + c) % 2 ? "#15171a" : "#f2f2f0";
          ctx.fillRect(x + c * size, y + r * size, Math.min(size, w - c * size), size);
        }
      }
    };
    const banner = (rect, bg, text, ends) => {
      const [x, y, w, h] = rect;
      ctx.fillStyle = bg;
      ctx.fillRect(x, y, w, h);
      if (ends === "checks") {
        checks(x, y, 160, h, 4);
        checks(x + w - 160, y, 160, h, 4);
      } else if (ends) {
        ctx.fillStyle = "#ffffff";
        for (const side of [0, 1]) {
          for (let k = 0; k < 3; k++) {
            const cx = side ? x + w - 60 - k * 46 : x + 60 + k * 46;
            const dir = side ? -1 : 1;
            ctx.beginPath();
            ctx.moveTo(cx - 18 * dir, y + 28);
            ctx.lineTo(cx + 2 * dir, y + 28);
            ctx.lineTo(cx + 26 * dir, y + 64);
            ctx.lineTo(cx + 2 * dir, y + 100);
            ctx.lineTo(cx - 18 * dir, y + 100);
            ctx.lineTo(cx + 6 * dir, y + 64);
            ctx.fill();
          }
        }
      }
      ctx.fillStyle = "#ffffff";
      ctx.font = "800 84px system-ui, Arial, sans-serif";
      ctx.fillText(text, x + w / 2, y + h / 2 + 5, w - (ends ? 380 : 60));
    };
    banner(SIGN_RECTS.startFinish, "#c4232f", "START / FINISH", "checks");
    banner(SIGN_RECTS.start, "#c4232f", "START", "checks");
    banner(SIGN_RECTS.finish, "#1b1e23", "FINISH", "checks");
    banner(SIGN_RECTS.checkpoint, "#0f5fa8", "CHECKPOINT", "arrows");
    banner(SIGN_RECTS.garage, "#1c2836", "GARAGE", null);
    checks(...SIGN_RECTS.checker, 4);

    const arrowHead = (x, y, color) => {
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.moveTo(x + 70, y + 28);
      ctx.lineTo(x + 130, y + 28);
      ctx.lineTo(x + 206, y + 128);
      ctx.lineTo(x + 130, y + 228);
      ctx.lineTo(x + 70, y + 228);
      ctx.lineTo(x + 146, y + 128);
      ctx.fill();
    };
    ctx.fillStyle = "#c4232f";
    ctx.fillRect(0, 640, 256, 256);
    arrowHead(0, 640, "#f6f4ee");
    ctx.fillStyle = "#e8b72a";
    ctx.fillRect(256, 640, 256, 256);
    ctx.strokeStyle = "#17181a";
    ctx.lineWidth = 8;
    ctx.strokeRect(270, 654, 228, 228);
    ctx.lineWidth = 26;
    ctx.beginPath();
    ctx.moveTo(344, 850);
    ctx.lineTo(344, 790);
    ctx.quadraticCurveTo(344, 740, 400, 740);
    ctx.stroke();
    ctx.fillStyle = "#17181a";
    ctx.beginPath();
    ctx.moveTo(396, 702);
    ctx.lineTo(456, 740);
    ctx.lineTo(396, 778);
    ctx.fill();
    ctx.save();
    ctx.beginPath();
    ctx.rect(512, 640, 256, 256);
    ctx.clip();
    for (let k = -5; k < 6; k++) {
      ctx.fillStyle = k % 2 ? "#1a1a1a" : "#e2b12c";
      ctx.beginPath();
      ctx.moveTo(512 + k * 64, 896);
      ctx.lineTo(576 + k * 64, 896);
      ctx.lineTo(832 + k * 64, 640);
      ctx.lineTo(768 + k * 64, 640);
      ctx.fill();
    }
    ctx.restore();
    ctx.fillStyle = "#1f5c46";
    ctx.fillRect(768, 640, 256, 256);
    ctx.fillStyle = "#f4f3ee";
    ctx.beginPath();
    ctx.moveTo(896, 676);
    ctx.lineTo(960, 756);
    ctx.lineTo(916, 756);
    ctx.lineTo(916, 860);
    ctx.lineTo(876, 860);
    ctx.lineTo(876, 756);
    ctx.lineTo(832, 756);
    ctx.fill();

    const dusk = ctx.createLinearGradient(0, 896, 0, 1024);
    dusk.addColorStop(0, "#20325f");
    dusk.addColorStop(1, "#ef8a4c");
    ctx.fillStyle = dusk;
    ctx.fillRect(0, 896, 512, 128);
    ctx.fillStyle = "#ffe2ad";
    ctx.beginPath();
    ctx.arc(360, 980, 34, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#141c30";
    for (let k = 0; k < 14; k++) ctx.fillRect(k * 38, 966 + ((k * 37) % 30), 30, 60);
    ctx.fillStyle = "#e9e4d6";
    ctx.fillRect(512, 896, 512, 128);
    const stripes = ["#c4232f", "#e8b72a", "#1f7f8c"];
    stripes.forEach((c, k) => {
      ctx.fillStyle = c;
      ctx.beginPath();
      ctx.moveTo(560 + k * 90, 1024);
      ctx.lineTo(620 + k * 90, 1024);
      ctx.lineTo(720 + k * 90, 896);
      ctx.lineTo(660 + k * 90, 896);
      ctx.fill();
    });
    return { color: s.c };
}

export function tiles() {
  const rng = mulberry32(hashString("tiles"));
  const s = surface(512);
  const d = surface(512);
  s.ctx.fillStyle = "#6e4a3c";
  s.ctx.fillRect(0, 0, 512, 512);
  d.ctx.fillStyle = pack(0.1, 0.95, 0);
  d.ctx.fillRect(0, 0, 512, 512);
  const n = 20;
  const tw = 512 / n;
  for (let row = 0; row < 16; row++) {
    const y = row * 32;
    const shades = Array.from({ length: n }, () => [0.75 + rng() * 0.4, rng()]);
    for (let i = -1; i < n; i++) {
      const [v, lift] = shades[(i + n) % n];
      const x = i * tw + (row % 2) * (tw / 2);
      const g = s.ctx.createLinearGradient(0, y, 0, y + 32);
      g.addColorStop(0, `rgb(${150 * v},${142 * v},${138 * v})`);
      g.addColorStop(0.8, `rgb(${222 * v},${213 * v},${207 * v})`);
      g.addColorStop(1, `rgb(${176 * v},${164 * v},${156 * v})`);
      s.ctx.fillStyle = g;
      s.ctx.fillRect(x, y, tw - 1, 31);
      const e = d.ctx.createLinearGradient(0, y, 0, y + 32);
      e.addColorStop(0, pack(0.25, 0.9, 0));
      e.addColorStop(1, pack(0.75 + lift * 0.2, 0.78, 0));
      d.ctx.fillStyle = e;
      d.ctx.fillRect(x, y, tw - 1, 31);
    }
  }
  grain(s, 8, rng);
  return { color: s.c, data: d.c };
}

export function barrier() {
  const rng = mulberry32(hashString("barrier"));
  const s = surface(512);
  const d = surface(512);
  const { ctx, w, h } = s;
  ctx.fillStyle = "#c4c2bc";
  ctx.fillRect(0, 0, w, h);
  d.ctx.fillStyle = pack(0.7, 0.88, 0);
  d.ctx.fillRect(0, 0, w, h);
  blotches(ctx, w, h, 30, "84,80,72", 0.2, 60, rng);
  // Tyre and paint scrapes sit at bumper height.
  for (let k = 0; k < 22; k++) {
    ctx.fillStyle = `rgba(28,26,26,${0.1 + rng() * 0.25})`;
    ctx.fillRect(rng() * w * 0.7, h * 0.84 + rng() * h * 0.1, 40 + rng() * 160, 1 + rng() * 3);
  }
  // Casting joint, and form-tie holes.
  ctx.fillStyle = "rgba(30,28,26,0.85)";
  ctx.fillRect(0, 0, 4, h);
  d.ctx.fillStyle = pack(0.2, 0.95, 0);
  d.ctx.fillRect(0, 0, 4, h);
  for (const x of [128, 256, 384]) {
    for (const y of [448, 480]) {
      ctx.fillStyle = "rgba(40,38,34,0.7)";
      d.ctx.fillStyle = pack(0.35, 0.95, 0);
      for (const c of [ctx, d.ctx]) {
        c.beginPath();
        c.arc(x, y, 2.4, 0, Math.PI * 2);
        c.fill();
      }
    }
  }
  streaks(ctx, w, h, 40, "50,46,40", 0.3, rng);
  grain(s, 10, rng);
  return { color: s.c, data: d.c };
}
