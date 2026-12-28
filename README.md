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
node --test tool/runtime_sim_test.mjs tool/runtime_world_test.mjs tool/baked_textures_test.mjs
```

## Artwork

World textures and menu pictures are generated, then committed. Both need Google Chrome.

```bash
node tool/bake_textures.mjs          # assets/runtime/textures, after editing tool/bake/
node tool/render_art.mjs             # car and city pictures, after changing how the game looks
```

## Frame rate

```bash
node tool/profile_runtime.mjs bench graphics=high times=day,night   # frame times and draw calls
node tool/profile_runtime.mjs shots /tmp/rush times=6.4,noon,evening # pictures; a number is a clock hour
```

## Android / iOS

```bash
flutter build apk
flutter build ios
```

iOS builds require macOS and Xcode. Device FPS profiling is a local follow-up.

## Content

Original fictional cars, cities, and procedural audio. No real-money IAP, login, or remote gameplay APIs.
