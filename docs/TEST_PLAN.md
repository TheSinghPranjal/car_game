# Test Plan — STREET RUSH 3D

## Automated — Dart (`flutter test`)

- Catalog loads every JSON file and 24 cars / 10 cities.
- Upgrade math changes power, mass, grip, brakes, nitro.
- Customization aero/mass deltas apply.
- Economy: purchase succeeds, insufficient funds fail, double purchase is safe.
- Rewards: first claim pays; second claim of same `resultId` pays zero.
- Rank thresholds and city unlocks.
- Save: round-trip, checksum fail → backup, corrupt both → new career.
- Bridge message encode/decode and version reject.
- Widget: splash shows STREET RUSH 3D and The Lazy Bear Club.
- Widget: main menu navigation smoke.

## Automated — Node (`node --test tool/runtime_sim_test.mjs`)

Headless simulation (no WebGL):

- Physics: power, tires, ice vs asphalt, nitro, weight.
- Race SM: legal transitions, countdown lock, finish once.
- Duplicate result emission guard.
- AI follows a corner and finishes a short spline.
- Difficulty lap-time ordering on a stub track.

## Manual / CI browser

- Flutter web: splash → profile → menu → garage → launch Neon Bay race.
- Drive with keyboard, pause, finish or exit.
- Confirm WebGL canvas renders cars and city, not a blank view.

## Out of scope on this VM unless toolchain appears

- `flutter build apk` if Android SDK cannot be installed.
- iOS build.
- Unity Editor tests.
- Device FPS.

## Honesty

A green widget test of the results screen is not a physics test. A mock `raceCompleted` is not runtime integration. Device profiling is not claimed without a device.
