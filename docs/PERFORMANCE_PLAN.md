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
- Geometry: procedural low-poly; one merged mesh per material for everything that never moves.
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
| Day cycle, clouds, horizon skyline, neon, instanced street trees | yes | yes | yes | yes | `lighting.js`, `modular.js`, `scenery.js` |
| Parks | – | yes | yes | yes | `scenery.js` |
| Sun shadows and passing cloud shadows | – | yes | yes | yes | `lighting.js`, `gi.js` |
| Bloom, motion blur, colour grade | – | yes | yes | yes | `post.js`, `grade.js` |
| Wet roads, pavements and plazas after dark | yes | yes | yes | yes | `reflection.js` |
| Planar road reflection (only while the road is wet) | – | – | 0.4 scale | 0.6 scale | `reflection.js` |
| Volumetric sun, lamp and headlight light, ground mist | – | – | 12 steps | 20 steps | `volumetric.js` |

When the frame rate stays under 50, `adaptResolution` in `main.js` gives up one step at a time: resolution, reflection size, volumetric light, reflections, then more resolution.

## How drawing is kept cheap

| Technique | What it does here | File in `render/` |
|---|---|---|
| Frustum and occlusion culling | Tests every building, prop, tree, car and spectator against the view and against a skyline built from nearer buildings | `visibility.js` |
| Batching | Buildings, lamp posts and street furniture share one mesh per material; only the triangles of visible items are in its index buffer, nearest first | `static_batch.js` |
| Shadow casters | One mesh of plain boxes stands in for all walls while the shadow map is drawn | `static_batch.js` |
| Billboard impostors | Trees and rocks past 72 m are flat pictures in a single draw call, photographed from the real models while loading | `trees.js` |
| Level of detail | Awnings, balconies and roof plant go past 150 m, benches and bins past 170 m, spectators turn into simple figures past 42 m, plates and calipers go past 40 m | `static_batch.js`, `scenery.js`, `movers.js` |
| Baked light | Every street lamp is baked into one light map; bounce light is baked into probes and refreshed 0.5 ms a frame | `lamplight.js`, `gi.js` |
| Object pooling | Particles are a fixed ring that allocates nothing, and is neither uploaded nor drawn while empty | `../particles.js` |

`node --test tool/visibility_test.mjs` checks culling against brute-force sight lines. Run it after touching `visibility.js`.

## Rules that keep frames even

- Things that never move go into the world's `StaticBatch` (`batch.prop`, or `batch.item` and `batch.add`), trees into its `TreeField`. Do not add them to the scene as meshes of their own.

- Instanced meshes go through `separateInstanced` (`geo.js`). Sharing a material or geometry object with other meshes makes three.js look shaders up and rebind buffers on every draw.
- Never render the scene from inside another render (`onBeforeRender`); see `reflectWater`.
- `warmUp` draws everything once behind the loading screen, so new objects must exist by then. Anything a per-frame update hides must check `warming`, or its shader compiles at first use (nitro flames and brake lights once cost 80–95 ms each this way).

## Measured, December 2026

`node tool/profile_runtime.mjs bench` on an M1 Pro in Chrome, 1280×720, frame cap off, Neon Bay downtown, High:

| | Mean | 99th percentile | Worst |
|---|---|---|---|
| Day, before | 9.2 ms | 29.7 ms | 46 ms |
| Day, after | 4.5 ms | 7.9 ms | 9 ms |
| Night, before | 8.9 ms | 23.5 ms | 123 ms |
| Night, after | 8.0 ms | 13.0 ms | 14.5 ms |

After the culling, batching and lamp bake, against the version just before (same machine and track; the last two rows add `cpu=6`, a processor slowed six times to stand in for a phone):

| | Mean before | Mean after | 99th percentile before | after |
|---|---|---|---|---|
| Day | 4.5 ms | 4.1 ms | 8.0 ms | 6.1 ms |
| Night | 8.2 ms | 5.8 ms | 14.2 ms | 10.1 ms |
| Day, slowed | 33.0 ms | 17.3 ms | 63.1 ms | 35.1 ms |
| Night, slowed | 41.2 ms | 19.9 ms | 66.6 ms | 35.2 ms |

In the slowed runs the old version had also dropped to 72% resolution; the new one kept 100%.

No phone has been measured yet.
