# STREET RUSH 3D — Project Master Plan

**Working title:** STREET RUSH 3D  
**Studio branding:** by "The Lazy Bear Club"  
**Repository:** `TheSinghPranjal/car_game`  
**Package name (preserved):** `car_race`  
**Document status:** Phase 1 complete; implementation follows this plan.

---

## 1. Repository audit (Stage 0)

Audit performed before any gameplay files were added.

| Question | Finding |
|---|---|
| Is the existing project Flutter? | Yes. Default Flutter counter application (`lib/main.dart`). |
| Existing Unity project? | No `UnityProject/`, no `.unity` scenes, no C# sources. |
| Existing Three.js implementation? | No. `web/` is the stock Flutter web shell only. |
| Existing 3D models? | None. No GLB/glTF/FBX/OBJ assets. |
| Vehicle controllers? | None. |
| Maps or terrain assets? | None. |
| Rendering technologies configured? | Flutter Material widgets only. |
| Flutter / Dart versions | Project constraint: Dart SDK `^3.11.3`. CI/VM installed Flutter **3.50.4** / Dart **3.14.4** (compatible). Project `.metadata` records Flutter revision `2c9eb20739`. |
| Android target | `applicationId` `com.the_lazy_bear_developer.car_race`, `minSdk`/`targetSdk`/`compileSdk` inherited from Flutter, Java/Kotlin 17, AGP 8.11.1, Gradle 8.14. |
| iOS target | `IPHONEOS_DEPLOYMENT_TARGET = 13.0`, display name `Car Race`, portrait + landscape already allowed on iPhone. |
| Other platforms | `web`, `linux`, `macos`, `windows` shells exist from `flutter create`. |
| Build / asset pipelines | Standard Flutter tooling. No asset catalogs, no custom shaders, no Addressables. |
| Branding already in repo | Android/iOS/desktop identifiers use `the_lazy_bear_developer`. No Lazy Bear Club icon file is present. |
| Secrets | No keystores, `key.properties`, or service-account files. `.gitignore` did not yet list them. |

**Preserved working functionality:** Flutter project structure, platform folders, package name `car_race`, application id, and the ability to build the existing shells. The counter demo UI is replaced because it is placeholder scaffolding, not game functionality.

---

## 2. Technology evaluation

### Option A — Unity 6 + Flutter (spec default)

Unity 6 + URP is the preferred native stack for vehicle physics, city streaming, and mobile profiling.

**Blocked in this repository and environment:**

1. No Unity project exists to preserve or extend.
2. Unity 6 Editor is not installed on the Cloud Agent VM, and Unity license activation is unavailable.
3. `flutter_unity_widget` is discontinued; the maintained fork `flutter_unity_widget_2` **cannot produce a runnable app without a Unity Android/iOS export** (`android/unityLibrary`, `ios/UnityLibrary`). Adding the widget without that export fails the Flutter build.
4. iOS Unity export requires macOS + Xcode, which this Linux VM does not have.
5. Shipping a Unity C# tree that cannot be compiled here would violate the honesty standard: mock Unity responses are not integration.

Unity 6 remains the documented **native upgrade path** once a licensed local Editor can export player libraries. The Game Session API in this project is versioned so that swap can happen without rewriting Flutter screens.

### Option B — Three.js / WebGL2 (selected playable runtime)

The existing project already includes a Flutter web target. Three.js r170 can be vendored offline, run inside Flutter via WebView (Android/iOS) or an iframe (web), and execute a real simulation: vehicle physics, AI, race state machine, city streaming, cameras, weather, particles, and procedural audio.

This is **not** a Flutter-widget 3D world. Flutter owns meta-game UI. The WebGL runtime owns driving.

Tradeoff versus Unity: less mature mobile profiling, no PhysX, no native LOD/occlusion stack. Mitigations: custom vehicle model, chunk streaming, instancing, graphics presets, 60/30 FPS targets.

### Option C — Godot 4

Godot 4 is open source and capable, but:

- No Godot project exists.
- Flutter–Godot embedding is less established than either Unity widgets or a WebView runtime.
- Godot is not installed on this VM.
- Choosing Godot would add a third engine without solving the “must be playable and verifiable here” constraint better than WebGL2.

### Final decision

**Playable architecture: Flutter (meta-game) + Three.js/WebGL2 racing runtime (driving), communicating through a versioned Game Session API.**

Concrete reasons: the audit found a Flutter-only starter with no Unity content; Unity 6 cannot be exported or license-activated in this environment; embedding Unity without an export would break the Flutter build; Three.js/WebGL2 can deliver an offline, original, physics-driven racing game that CI can actually run.

Do **not** run the 3D world as Flutter widgets.

---

## 3. System architecture

```text
Flutter Application  (Riverpod)
        |
        | Game Session API  (contract v1, JSON messages)
        |
Racing Runtime Host
   - Android/iOS: WebView
   - Web/desktop preview: iframe / same runtime
        |
        | Commands / Events
        |
WebGL2 Racing Runtime  (Three.js, vendored)
        |
        | Gameplay State
        |
Vehicle / Track / Race / AI / World Systems
```

Flutter never touches Three.js scene objects. The runtime never writes the career save. Race results cross the bridge; Flutter applies rewards with duplicate-reward guards.

Shared structured JSON under `assets/data/` is the single source of truth for cars, cities, tracks, races, rivals, championships, upgrades, customization, achievements, and missions. Both Flutter and the runtime load the same files.

---

## 4. Development phases

### Phase 1 — Architecture and documentation (this plan + `docs/`)

All required documents:

- `PROJECT_MASTER_PLAN.md`
- `docs/GAME_DESIGN_DOCUMENT.md`
- `docs/TECHNICAL_ARCHITECTURE.md`
- `docs/VEHICLE_PHYSICS.md`
- `docs/WORLD_STREAMING.md`
- `docs/RACE_SYSTEM.md`
- `docs/AI_SYSTEM.md`
- `docs/CAREER_PROGRESSION.md`
- `docs/ECONOMY_SYSTEM.md`
- `docs/FLUTTER_UNITY_BRIDGE.md` (Game Session API; runtime-agnostic contract)
- `docs/PERFORMANCE_PLAN.md`
- `docs/SCREEN_MAP.md`
- `docs/TEST_PLAN.md`

### Phase 2 — Asset bibles and original assets

- `assets/bibles/` vehicle, city, terrain, road, environment, UI, audio, effects
- Procedural original meshes, palettes, and Web Audio — no third-party copyrighted cars, logos, maps, or music
- Branding badge for The Lazy Bear Club

### Phase 3 — Implementation

1. WebGL racing runtime, rendering, vehicle physics, cameras  
2. Roads, terrain, city streaming  
3. Race engine, AI, race types  
4. Career, unlocks, garage, upgrades, economy  
5. Flutter screens and Game Session API host  
6. Versioned atomic saves  
7. Audio, effects, graphics presets  
8. Tests and honest QA reporting  

---

## 5. Game content targets

- **Cities:** Neon Bay, Dust Valley, Green Hills, Frost Peak, Industrial District  
- **Cars:** 24 original models across Starter, Sport, Super, Hyper, Off-Road, Drift  
- **Ranks:** Rookie → Legend (8 ranks)  
- **Race modes:** Sprint, Circuit, Time Trial, Drift Challenge, Checkpoint, Elimination, Rival Duel, Off-Road  
- **Upgrades:** Engine, Transmission, Tires, Brakes, Suspension, Nitro, Weight × 5 levels, all mapped into physics  
- **Economy:** Credits only. No login, no remote API, no real-money IAP  

---

## 6. Performance and platform targets

| Target | Goal |
|---|---|
| High/Ultra | 60 FPS capable on mid/high mobile |
| Low | 30 FPS fallback |
| First playable city | Neon Bay unlocked at start |
| Offline | Full career without network |
| Save | Versioned, atomic, checksum, backup recovery |

---

## 7. Honesty / verification boundary

Verified in this Cloud Agent VM when the work is complete:

- `flutter analyze`
- `flutter test`
- Node tests of the racing runtime simulation
- Flutter web build and in-browser play of menus + 3D runtime (Chrome)

Not claimed unless actually done:

- Unity 6 Editor export
- Android APK/AAB on a device (Android SDK was absent at audit; install attempted separately if possible)
- iOS archive (requires macOS)
- Physical-device thermal/FPS profiling

---

## 8. Next steps after this PR

1. Local Android: install SDK, `flutter build apk`, play on device, profile FPS.  
2. Local iOS: macOS + Xcode, `flutter build ios`, play on device.  
3. Optional native upgrade: create Unity 6 URP project, implement the same Game Session API, export libraries, replace the WebView host without rewriting Flutter career screens.

## Update, December 2026: app layer rebuilt

A second audit ran on a Mac. Unity, Unity Hub and Godot are not installed, there is no Unity project or licence, and about 16 GB of disk is free. The WebGL runtime works on iOS, Android and web, so the engine decision stands. All Flutter screens were replaced; the save format, career rules and session contract were kept. See `docs/SCREEN_MAP.md` for the screens and for what is not built.
