# Technical Architecture — STREET RUSH 3D

## 1. Decision

Playable stack: **Flutter 3.x + Three.js r170 / WebGL2**.

Unity 6 + Flutter remains the preferred native architecture in the product spec. The Stage 0 audit rejected it for this delivery because the repository contains no Unity project, this environment cannot license or export Unity 6, and Flutter–Unity widgets refuse to build without exported player libraries. See `PROJECT_MASTER_PLAN.md`.

Godot 4 was rejected: no existing project, weaker Flutter embedding story, and no toolchain on the build VM.

The 3D world is **not** implemented as Flutter widgets.

## 2. Layering

| Layer | Technology | Responsibility |
|---|---|---|
| Presentation | Flutter + Riverpod | Splash, menus, garage, career, settings, save UI |
| Domain | Dart | Catalog, economy, career, upgrades, reward guards, save validation |
| Persistence | Dart `dart:io` / web local storage adapter | Versioned atomic saves |
| Session bridge | JSON contract v1 | Launch/pause/results; no scene-graph coupling |
| Runtime host | WebView (mobile) / iframe (web) | Isolates the racing process |
| Racing runtime | Three.js WebGL2 | Physics, AI, race SM, world, camera, HUD, audio, VFX |
| Content | JSON in `assets/data/` | Cars, cities, tracks, races, rivals, economy tables |

## 3. Folder map

```text
lib/
  main.dart
  app_state.dart        Riverpod game controller
  app/                  design tokens and names
  ui/                   shared widgets, car, city and track pictures
  data/                 models, catalog loader, save repository
  domain/               career, economy, upgrades, performance figures
  bridge/               typed session messages + runtime host
  features/             screens, one folder per area
assets/
  data/                 structured game JSON
  images/               rendered car and city pictures
  bibles/               asset bibles
  runtime/              WebGL racing runtime + vendored Three.js
  branding/             Lazy Bear Club badge
docs/                   design and engineering docs
test/                   Dart unit/widget tests
tool/                   Node simulation tests
```

Existing platform folders (`android/`, `ios/`, `web/`, desktop) are preserved and retargeted to STREET RUSH 3D.

## 4. Runtime loop

1. Flutter sends `session.launch` with car loadout, city, track, race, assists, graphics preset, control scheme.
2. Runtime loads catalog JSON, builds the city chunk ring, spawns grid, enters `Loading` → `GridReady`.
3. Fixed-step simulation (60 Hz accumulator) independent of render FPS.
4. Runtime emits `session.telemetry` (position, lap, speed) at a throttled rate.
5. On finish, runtime emits `session.raceCompleted` with a unique `resultId`.
6. Flutter validates `resultId`, applies credits/reputation once, persists save, shows rewards.

### Rendering (`assets/runtime/js/render/`)

| Feature | File | Presets |
|---|---|---|
| Modular buildings (instanced wall, window, shop and roof pieces) | `modular.js` | all |
| Global illumination (irradiance probe volume, re-baked as the sun moves) | `gi.js` | all, probe count varies |
| Day/night cycle (24 h in 5 minutes) | `lighting.js` | all |
| Baked surfaces: colour, normal, occlusion/roughness/metalness | `baked.js`, `surfaces.js` | all, half size on low and medium |
| Emissive windows, shops and lane paint | `surfaces.js` | all |
| Clear coat paint | `vehicles.js` | all |
| Screen space reflections, motion blur | `effects.js`, `post.js` | not low |

Simulation modules without graphics: `traffic.js` (cars on offset splines), `crowd.js` (steering behaviours), `road_profile.js`.

## 5. Data flow for physics

Car base stats (JSON)  
→ upgrade modifiers  
→ customization mass/aero deltas  
→ handling preset  
→ assists  
→ runtime `VehicleConfig`  
→ per-step forces, grip, gears, nitro, damage.

No visual-only stats.

## 6. Offline-first rules

- No authentication.
- No gameplay HTTP APIs.
- Three.js is vendored; catalogs are bundled.
- Saves stay on device.
- Credits are virtual only.

## 7. Platform notes

- **Mobile host:** `RuntimeAssetServer` serves `assets/runtime/` on `127.0.0.1` with a random port, because ES modules and `fetch` do not load from `file://`. Flutter launches only after `session.ready`.
- **Android:** WebView; cleartext is allowed for the loopback page and friends-race sockets. JavaScript enabled. Landscape preferred in race.
- **iOS:** WKWebView, same asset. Motion permission string for tilt controls.
- **Web:** iframe host so the same runtime is playable in Chrome during CI.
- **Unity upgrade path:** replace the runtime host with an exported Unity player that speaks contract v1. Flutter screens stay.

## 8. Failure handling

- Missing catalog file: Flutter shows a recovery screen; race cannot launch.
- Runtime crash / WebView error: session fails closed; no rewards.
- Corrupt save: restore backup; if backup fails, new career with notice.
- Duplicate `resultId`: ignored.
