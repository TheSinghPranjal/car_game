# Performance Plan — STREET RUSH 3D

## Targets

| Preset | FPS goal | Draw distance | Shadows | Particles | Traffic | Chunk radius |
|---|---|---|---|---|---|---|
| Low | 30 | short | off | low | 4 | 2 |
| Medium | 30–60 | medium | blob | medium | 8 | 3 |
| High | 60 | long | simple | high | 12 | 4 |
| Ultra | 60 | longest | simple+ | high | 16 | 5 |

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
