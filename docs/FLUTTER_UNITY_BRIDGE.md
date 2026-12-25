# Game Session API (Flutter ↔ Racing Runtime)

The product spec names this the Flutter–Unity bridge. The contract is **runtime-agnostic**. Version 1 is implemented against the WebGL2 runtime. A future Unity 6 player must speak the same messages.

Flutter screens never reference Three.js objects, Unity `GameObject`s, or scene names.

## Transport

- Contract version: `1`
- Envelope:

```json
{
  "v": 1,
  "type": "session.launch",
  "id": "msg-uuid",
  "payload": {}
}
```

- Mobile: JavaScript channel `StreetRushBridge`
- Web: `window.postMessage`
- Unknown `type` is ignored and reported as `session.error`

## Commands (Flutter → runtime)

| Type | Purpose |
|---|---|
| `session.launch` | Car, city, track, race, loadout, settings |
| `session.selectCar` | Showroom / free-drive car swap |
| `session.selectCity` | Load city |
| `session.selectTrack` | Bind track |
| `session.start` | Leave GridReady into Countdown |
| `session.pause` | Pause |
| `session.resume` | Resume |
| `session.restart` | Reload current race, new sessionId |
| `session.exit` | Tear down, return to Flutter |
| `session.setCamera` | Chase / hood / cockpit / cinematic |
| `session.setControls` | Scheme, sensitivity, dead-zone |
| `session.showroom` | Garage turntable, no race |
| `session.setLook` | Change the showroom car or its look (`carId`, `customization`) without reloading |

## Events (runtime → Flutter)

| Type | Purpose |
|---|---|
| `session.ready` | Runtime booted |
| `session.loaded` | World ready, GridReady |
| `session.started` | GO |
| `session.paused` | Ack pause |
| `session.telemetry` | Position, speed, lap, place |
| `session.raceCompleted` | Results + `resultId` |
| `session.raceFailed` | DNF / abort |
| `session.carUnlocked` | Optional runtime flourish; Flutter remains authority |
| `session.rankUpdated` | Optional; Flutter remains authority |
| `session.resumed` | Ack resume |
| `session.quit` | Player chose QUIT RACE; Flutter leaves the screen, no reward |
| `session.token` | Free-drive token collected (`id`) |
| `session.saved` | Runtime does not save career; reserved |
| `session.error` | Recoverable or fatal |

## Launch payload (minimum)

`sessionId`, `mode` (`race` \| `freedrive` \| `showroom`), `cityId`, `trackId`, `raceId`, `car` (resolved stats after upgrades), `opponents[]`, `weather`, `laps`, `graphicsPreset`, `handlingPreset`, `controls`, `assists`.

Optional: `units` (`kmh` \| `mph`), `hudScale` (0.8–1.3), `cameraDistance` (0.75–1.5).

## Completion payload (minimum)

`sessionId`, `resultId`, `raceId`, `finished`, `position`, `timeMs`, `bestLapMs`, `driftScore`, `topSpeed`, `collisions`, `medal`.

## Rules

1. Flutter is the source of truth for career, credits, unlocks, and saves.
2. Runtime is the source of truth for driving outcomes.
3. Mock runtime responses may be used in widget tests only. They are **not** evidence that the 3D runtime works.
4. A race reward requires a real `session.raceCompleted` from the active runtime host.
5. Contract version mismatch fails closed.

## Unity upgrade path

Export Unity 6 as a library, host it with `flutter_unity_widget_2` (or successor), and map the same JSON types onto Unity `SendMessage` / Flutter messages. Do not rewrite garage or career screens.
