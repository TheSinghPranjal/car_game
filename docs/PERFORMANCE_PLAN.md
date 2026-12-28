# Performance Plan — STREET RUSH 3D

## Targets

| Preset | FPS goal | Draw distance | Shadows | Particles | Traffic | Chunk radius |
|---|---|---|---|---|---|---|
| Low | 30 | short | off | low | 4 | 2 |
| Medium | 30–60 | medium | sun and moon, 1K | medium | 8 | 3 |
| High | 60 | long | sun and moon, 2K | high | 12 | 4 |
| Ultra | 60 | longest | sun and moon, 2K, wider | high | 16 | 5 |

These are goals, not measured device results. Physical profiling is a local follow-up.

## Budgets (runtime)

- Simulation: fixed 60 Hz, max 3 catch-up steps per frame.
- Cars on track: player + ≤7 AI + traffic pool.
- Unique materials: shared city palette.
- Geometry: procedural low-poly; instanced props.
- Textures: baked WebP, 1K colour and normal maps, half-size on Low and Medium; the set stays under 12 MB.
- JS heap: avoid per-frame allocations in hot loops (reuse vectors).

## Flutter

- Race screen is a single host widget; HUD that must be native can stay in Flutter, but in-race HUD is drawn in the runtime to avoid bridge spam.
- Telemetry to Flutter ≤ 10 Hz.
- Menus use const widgets and Riverpod selectors.

## Loading

- Catalog JSON parsed once.
- City build spread across frames during `Loading`.
- Show a Flutter loading state until `session.loaded`.

## Thermal / battery

- Pause simulation when app backgrounds.
- Cap Ultra on web if `devicePixelRatio` is high: render scale 0.75–1.0 by preset.

## Profiling plan (local)

1. Chrome performance panel on Flutter web race.
2. Android GPU inspector / Flutter DevTools after SDK install.
3. iOS Instruments on a Mac.
4. Record 1% low FPS on Neon Bay circuit, 3 laps, High preset.

Do not claim these device numbers until they are measured.

## Picture effects by preset

| Effect | Low | Medium | High | Ultra | File in `render/` |
|---|---|---|---|---|---|
| Day cycle, clouds, instanced street scenery | yes | yes | yes | yes | `lighting.js`, `scenery.js` |
| Bloom, motion blur, colour grade | – | yes | yes | yes | `post.js`, `grade.js` |
| Wet roads after dark | yes | yes | yes | yes | `reflection.js` |
| Planar road reflection (only while the road is wet) | – | – | 0.4 scale | 0.6 scale | `reflection.js` |
| Volumetric sun, lamp and headlight light | – | – | 12 steps | 20 steps | `volumetric.js` |

When the frame rate stays under 50, `adaptResolution` in `main.js` gives up one step at a time: resolution, reflection size, volumetric light, reflections, then more resolution.

## Rules that keep frames even

- Instanced meshes go through `separateInstanced` (`geo.js`). Sharing a material or geometry object with other meshes makes three.js look shaders up and rebind buffers on every draw.
- Never render the scene from inside another render (`onBeforeRender`); see `reflectWater`.
- `warmUp` draws everything once behind the loading screen, so new objects must exist by then.

## Measured, December 2026

`node tool/profile_runtime.mjs bench` on an M1 Pro in Chrome, 1280×720, frame cap off, Neon Bay downtown, High:

| | Mean | 99th percentile | Worst |
|---|---|---|---|
| Day, before | 9.2 ms | 29.7 ms | 46 ms |
| Day, after | 4.3–4.9 ms | 5.6–6.3 ms | 6 ms |
| Night, before | 8.9 ms | 23.5 ms | 123 ms |
| Night, after | 7.1–8.0 ms | 11.5–13.6 ms | 12–99 ms |

Some night runs still have one long frame (57–99 ms) in 300; its cause is not known yet. No phone has been measured yet.
