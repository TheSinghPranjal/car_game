import * as THREE from "three";

function canvas(size = 256) {
  const c = document.createElement("canvas");
  c.width = c.height = size;
  return { c, ctx: c.getContext("2d"), size };
}

function toTexture(c, repeat = 8) {
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeat, repeat);
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}

function noise(ctx, size, alpha = 28) {
  const img = ctx.getImageData(0, 0, size, size);
  for (let i = 0; i < img.data.length; i += 4) {
    const n = (Math.random() * 2 - 1) * alpha;
    img.data[i] = Math.max(0, Math.min(255, img.data[i] + n));
    img.data[i + 1] = Math.max(0, Math.min(255, img.data[i + 1] + n));
    img.data[i + 2] = Math.max(0, Math.min(255, img.data[i + 2] + n));
  }
  ctx.putImageData(img, 0, 0);
}

export function makeAsphaltMaps() {
  const { c, ctx, size } = canvas(256);
  ctx.fillStyle = "#6a7380";
  ctx.fillRect(0, 0, size, size);
  noise(ctx, size, 22);
  const color = toTexture(c, 18);

  const h = canvas(256);
  h.ctx.fillStyle = "#808080";
  h.ctx.fillRect(0, 0, h.size, h.size);
  noise(h.ctx, h.size, 40);
  const displacement = toTexture(h.c, 18);
  return { color, displacement };
}

export function makeGroundMaps(base = "#3d4a3a") {
  const { c, ctx, size } = canvas(256);
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, size, size);
  for (let i = 0; i < 80; i++) {
    ctx.fillStyle = `rgba(255,255,255,${Math.random() * 0.06})`;
    ctx.beginPath();
    ctx.arc(Math.random() * size, Math.random() * size, 4 + Math.random() * 18, 0, Math.PI * 2);
    ctx.fill();
  }
  noise(ctx, size, 18);
  return { color: toTexture(c, 10) };
}

export function makeBarkMaps() {
  const { c, ctx, size } = canvas(128);
  ctx.fillStyle = "#5a3a22";
  ctx.fillRect(0, 0, size, size);
  for (let x = 0; x < size; x += 6) {
    ctx.fillStyle = `rgba(30,18,10,${0.25 + Math.random() * 0.3})`;
    ctx.fillRect(x, 0, 2, size);
  }
  noise(ctx, size, 16);
  const height = canvas(128);
  height.ctx.drawImage(c, 0, 0);
  return { color: toTexture(c, 2), displacement: toTexture(height.c, 2) };
}

export function makeLeafAlpha() {
  const { c, ctx, size } = canvas(128);
  ctx.clearRect(0, 0, size, size);
  ctx.fillStyle = "#ffffff";
  for (let i = 0; i < 18; i++) {
    ctx.beginPath();
    ctx.ellipse(20 + Math.random() * 88, 20 + Math.random() * 88, 10 + Math.random() * 16, 6 + Math.random() * 10, Math.random(), 0, Math.PI * 2);
    ctx.fill();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.needsUpdate = true;
  return tex;
}

export function makeRockMaps() {
  const { c, ctx, size } = canvas(128);
  ctx.fillStyle = "#7a746c";
  ctx.fillRect(0, 0, size, size);
  noise(ctx, size, 30);
  const alpha = canvas(128);
  alpha.ctx.fillStyle = "#000";
  alpha.ctx.fillRect(0, 0, 128, 128);
  alpha.ctx.fillStyle = "#fff";
  alpha.ctx.beginPath();
  alpha.ctx.ellipse(64, 64, 54, 46, 0.3, 0, Math.PI * 2);
  alpha.ctx.fill();
  return { color: toTexture(c, 1), displacement: toTexture(c, 1), alpha: new THREE.CanvasTexture(alpha.c) };
}

export function makeFlowMap() {
  const { c, ctx, size } = canvas(128);
  const img = ctx.createImageData(size, size);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const i = (y * size + x) * 4;
      img.data[i] = 128 + Math.sin(x * 0.08) * 50;
      img.data[i + 1] = 128 + Math.cos(y * 0.07) * 50;
      img.data[i + 2] = 128;
      img.data[i + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  return toTexture(c, 4);
}

export function makeWaterNormals() {
  const { c, ctx, size } = canvas(256);
  const img = ctx.createImageData(size, size);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const i = (y * size + x) * 4;
      const nx = Math.sin(x * 0.11) * 0.5 + Math.sin((x + y) * 0.05) * 0.3;
      const ny = Math.cos(y * 0.1) * 0.5;
      img.data[i] = Math.floor((nx * 0.5 + 0.5) * 255);
      img.data[i + 1] = Math.floor((ny * 0.5 + 0.5) * 255);
      img.data[i + 2] = 255;
      img.data[i + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  const tex = toTexture(c, 4);
  return tex;
}
