# STREET RUSH 3D

Offline-first street racing career game by **The Lazy Bear Club**.

Flutter owns menus, career, garage, economy, and saves. A vendored Three.js / WebGL2 runtime owns driving, AI, cities, and race simulation. See `PROJECT_MASTER_PLAN.md` for the technology decision.

## Run (web preview)

```bash
flutter pub get
flutter run -d chrome
```

## Tests

```bash
flutter analyze
flutter test
node --test tool/runtime_sim_test.mjs tool/runtime_world_test.mjs
```

## Android / iOS

```bash
flutter build apk
flutter build ios
```

iOS builds require macOS and Xcode. Device FPS profiling is a local follow-up.

## Content

Original fictional cars, cities, and procedural audio. No real-money IAP, login, or remote gameplay APIs.
