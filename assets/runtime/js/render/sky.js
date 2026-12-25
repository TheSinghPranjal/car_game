import * as THREE from "three";

const VERT = `
varying vec3 vDir;
void main() {
  vDir = position;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`;

const FRAG = `
varying vec3 vDir;
uniform vec3 topColor;
uniform vec3 horizonColor;
uniform vec3 sunColor;
uniform vec3 sunDir;
uniform float night;
uniform float time;
uniform float cloudCover;

float hash(vec2 p) {
  return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
}
float noise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  float a = hash(i);
  float b = hash(i + vec2(1.0, 0.0));
  float c = hash(i + vec2(0.0, 1.0));
  float d = hash(i + vec2(1.0, 1.0));
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
}
float fbm(vec2 p) {
  float v = 0.0;
  float a = 0.5;
  for (int i = 0; i < 5; i++) {
    v += a * noise(p);
    p = p * 2.03 + 17.1;
    a *= 0.5;
  }
  return v;
}

void main() {
  vec3 dir = normalize(vDir);
  float h = dir.y;
  float horizon = pow(1.0 - clamp(h, 0.0, 1.0), 1.35);
  vec3 col = mix(topColor, horizonColor, horizon);
  float sun = max(dot(dir, normalize(sunDir)), 0.0);
  col += sunColor * pow(sun, 180.0) * (1.0 - night * 0.35);
  col += sunColor * pow(sun, 8.0) * 0.18;

  vec2 cuv = dir.xz / max(0.18, h + 0.22);
  float clouds = fbm(cuv * 1.6 + vec2(time * 0.008, time * 0.003));
  float mask = smoothstep(0.48, 0.74, clouds) * smoothstep(-0.02, 0.18, h) * cloudCover;
  vec3 cloudCol = mix(vec3(0.92, 0.94, 0.97), horizonColor, 0.35);
  col = mix(col, cloudCol, mask * (1.0 - night * 0.55));

  if (night > 0.4 && h > 0.02) {
    float stars = step(0.993, hash(floor(dir.xz * 180.0 + dir.y * 90.0)));
    col += vec3(stars) * (0.55 + 0.45 * hash(dir.xy * 40.0));
  }
  gl_FragColor = vec4(col, 1.0);
}
`;

export function buildSky(scene, time) {
  const sun = new THREE.Vector3(...time.sunPos).normalize();
  const uniforms = {
    topColor: { value: new THREE.Color(time.skyTop) },
    horizonColor: { value: new THREE.Color(time.skyBottom) },
    sunColor: { value: new THREE.Color(time.sunColor) },
    sunDir: { value: sun },
    night: { value: time.id === "night" ? 1 : time.id === "evening" ? 0.25 : 0 },
    time: { value: 0 },
    cloudCover: { value: time.id === "noon" ? 0.35 : time.id === "night" ? 0.2 : 0.7 },
  };
  const mesh = new THREE.Mesh(
    new THREE.SphereGeometry(480, 32, 20),
    new THREE.ShaderMaterial({
      uniforms,
      vertexShader: VERT,
      fragmentShader: FRAG,
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
    }),
  );
  mesh.frustumCulled = false;
  mesh.renderOrder = -10;
  scene.add(mesh);
  scene.background = null;
  return { mesh, uniforms };
}

export function updateSky(sky, dt, x, z) {
  if (!sky) return;
  sky.uniforms.time.value += dt;
  sky.mesh.position.set(x, 0, z);
}

export function makeSkyEnvironment(time) {
  const w = 256;
  const h = 128;
  const data = new Uint8Array(w * h * 4);
  const top = new THREE.Color(time.skyTop);
  const bot = new THREE.Color(time.skyBottom);
  const sun = new THREE.Vector3(...time.sunPos).normalize();
  for (let y = 0; y < h; y++) {
    const v = y / (h - 1);
    const el = (0.5 - v) * Math.PI;
    for (let x = 0; x < w; x++) {
      const az = (x / w) * Math.PI * 2;
      const dir = new THREE.Vector3(Math.cos(el) * Math.sin(az), Math.sin(el), Math.cos(el) * Math.cos(az));
      const t = THREE.MathUtils.clamp(dir.y * 0.5 + 0.5, 0, 1);
      const col = bot.clone().lerp(top, Math.pow(t, 0.85));
      const glow = Math.pow(Math.max(0, dir.dot(sun)), 24);
      col.r = Math.min(1, col.r + glow * 0.8);
      col.g = Math.min(1, col.g + glow * 0.7);
      col.b = Math.min(1, col.b + glow * 0.45);
      const i = (y * w + x) * 4;
      data[i] = Math.round(col.r * 255);
      data[i + 1] = Math.round(col.g * 255);
      data[i + 2] = Math.round(col.b * 255);
      data[i + 3] = 255;
    }
  }
  const tex = new THREE.DataTexture(data, w, h, THREE.RGBAFormat);
  tex.mapping = THREE.EquirectangularReflectionMapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}
