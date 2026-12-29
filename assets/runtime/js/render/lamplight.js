import * as THREE from "three";

/**
 * Street lamps, baked. Lamps never move, so the light they throw is worked out once, while loading,
 * into a map of the whole city: how much arrives at each spot of ground and from which way. Every surface
 * reads it with one texture lookup, however many lamps there are, in place of a handful of live lights.
 */
const SIZE = 512;
/** Same lamp the live lights used: candela, reach in metres and falloff. */
const POWER = 26;
const REACH = 24;
const DECAY = 1.6;
/** Lamp height above the road. */
export const LAMP_HEIGHT = 4.8;

/** Returns {data, size}: four floats a texel, the light's direction times its strength, then the height of the lamps. */
export function bakeLamps(lamps, extent, heightAt, size = SIZE) {
  const data = new Float32Array(size * size * 4);
  const weight = new Float32Array(size * size);
  const cell = (extent * 2) / size;
  const heights = new Map();
  for (const lamp of lamps) {
    const x0 = Math.max(0, Math.floor((lamp.x - REACH + extent) / cell));
    const x1 = Math.min(size - 1, Math.ceil((lamp.x + REACH + extent) / cell));
    const z0 = Math.max(0, Math.floor((lamp.z - REACH + extent) / cell));
    const z1 = Math.min(size - 1, Math.ceil((lamp.z + REACH + extent) / cell));
    for (let iz = z0; iz <= z1; iz++) {
      for (let ix = x0; ix <= x1; ix++) {
        const x = (ix + 0.5) * cell - extent;
        const z = (iz + 0.5) * cell - extent;
        const i = iz * size + ix;
        if (!heights.has(i)) heights.set(i, heightAt(x, z));
        const dx = lamp.x - x;
        const dy = Math.max(1, lamp.y - heights.get(i));
        const dz = lamp.z - z;
        const d = Math.hypot(dx, dy, dz);
        if (d >= REACH) continue;
        const e = POWER * d ** -DECAY * (1 - (d / REACH) ** 4) ** 2;
        data[i * 4] += (e * dx) / d;
        data[i * 4 + 1] += (e * dy) / d;
        data[i * 4 + 2] += (e * dz) / d;
        data[i * 4 + 3] += e * lamp.y;
        weight[i] += e;
      }
    }
  }
  for (let i = 0; i < weight.length; i++) if (weight[i]) data[i * 4 + 3] /= weight[i];
  // The height is meaningless where no light falls; copy it outwards so blending at the rim stays sound.
  for (let pass = 0; pass < 2; pass++) {
    const fill = [];
    for (let i = size; i < weight.length - size; i++) {
      if (weight[i]) continue;
      const from = [i - 1, i + 1, i - size, i + size].find((k) => weight[k] > 0);
      if (from !== undefined) fill.push([i, data[from * 4 + 3]]);
    }
    for (const [i, h] of fill) {
      data[i * 4 + 3] = h;
      weight[i] = 1e-9;
    }
  }
  return { data, size };
}

export function lampTexture(lamps, extent, heightAt) {
  const { data, size } = bakeLamps(lamps, extent, heightAt);
  const half = new Uint16Array(data.length);
  for (let i = 0; i < data.length; i++) if (data[i]) half[i] = THREE.DataUtils.toHalfFloat(data[i]);
  const t = new THREE.DataTexture(half, size, size, THREE.RGBAFormat, THREE.HalfFloatType);
  t.minFilter = t.magFilter = THREE.LinearFilter;
  t.needsUpdate = true;
  return t;
}
