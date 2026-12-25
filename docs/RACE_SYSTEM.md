# Race System — STREET RUSH 3D

## State machine

```text
Preparing → Loading → GridReady → Countdown → Racing ⇄ Paused
                                      ↓
                         Finished / Failed → Results
```

| State | Behavior |
|---|---|
| Preparing | Validate launch payload |
| Loading | Build world, spawn cars, warm shaders |
| GridReady | Cars locked, cameras settle, HUD shows grid |
| Countdown | 3-2-1-GO; throttle ignored until GO |
| Racing | Simulation + AI + checkpoints |
| Paused | Simulation frozen; Flutter or in-race pause |
| Finished | Player completed rules |
| Failed | DNF, timeout, or player abort after start counts as fail if rules say so |
| Results | Emit `session.raceCompleted` once |

Illegal transitions are ignored and logged.

## Modes

| Mode | Win / score rule |
|---|---|
| Sprint | First across finish, point-to-point |
| Circuit | Complete N laps, best position |
| Time Trial | Solo; medal by time |
| Drift Challenge | Slip angle × speed × time, times a combo of up to 4 for long slides. A hit drops the unbanked combo. Medals at 6,500 / 4,000 / 2,000 |
| Checkpoint | Hit ordered gates before timer expires |
| Elimination | Last place removed every interval until one remains |
| Rival Duel | Beat a named rival; 1–2 opponents |
| Off-Road | Sprint/circuit rules with off-surface allowed |

Police Pursuit is deferred until core modes are stable.

## Checkpoints and laps

- Ordered gates along the racing line.
- Lap increments only after all sector gates.
- Wrong-way warning if heading opposes the spline for >1.5 s.
- Respawn to last valid gate after a long off-track or fall.

## Rewards

Runtime reports raw results only. Flutter computes credits, reputation, unlocks.

Duplicate prevention:

- Each launch gets `sessionId`.
- Each completion gets `resultId = sessionId + finish timestamp bucket`.
- Save stores `claimedResultIds`.
- Replaying the results screen cannot grant twice.
- Aborting during Loading grants nothing.

## Grid and AI count

Races define `opponentCount`, difficulty, personalities, and optional `rivalId`. Time Trial uses zero opponents.

## HUD

Speed, gear, RPM, position, lap, timer, minimap, nitro percentage bar, damage flash, wrong-way, countdown, drift score when relevant. Hold NOS / Shift / N to boost.

## Pause / restart / exit

Bridge commands: `session.pause`, `session.resume`, `session.restart`, `session.exit`. Restart creates a new `sessionId` so a previous unfinished result cannot leak.
