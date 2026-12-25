# Vehicle Physics — STREET RUSH 3D

## Model

Arcade-simulation hybrid designed for 60 Hz mobile:

- Longitudinal rigid body along heading, with lateral slip.
- Bicycle steering with speed-sensitive lock.
- Per-surface peak friction.
- Automatic or manual gears with ratio and shift time.
- Aero drag quadratic in speed; downforce raises available grip at speed.
- Weight, wheelbase, and center-of-mass bias affect turn-in and traction.
- Nitro is an NFS-style boost tank. Races start full. Holding boost drains 20% per second; the tank refills 10% per second when not boosting. Boost only applies with throttle.
- Collision impulse reduces speed and adds a short damage penalty.
- Drift: the handbrake with steering starts a slide. Throttle and steering into the bend hold it, easing off ends it, and the angle is limited so a held slide does not spin. `driftBias` and the Drift preset make slides longer.

This is not PhysX. It is a deterministic gameplay model whose inputs are the car JSON stats and upgrade levels.

## Suspension

Four spring-damper corners follow the ground under each wheel. Acceleration loads the rear, braking the front and cornering the outside, so the body squats, dives and rolls.

## Stat mapping

| Stat (JSON) | Physics effect |
|---|---|
| `powerHp` | Peak engine force |
| `torqueNm` | Low-speed force / launch |
| `massKg` | Acceleration, braking distance, collision response |
| `dragCd` | Top-speed limiter |
| `downforce` | High-speed grip |
| `grip` | Base tire friction |
| `brakePower` | Deceleration cap |
| `steerSpeed` | Yaw response |
| `wheelbase` | Turn radius |
| `weightFront` | Understeer/oversteer bias |
| `gearRatios` / `finalDrive` | RPM, shift points, accel curve |
| `nitroCapacity` | Boost duration |
| `offroad` | Penalty reduction on sand/gravel/snow |
| `driftBias` | Rear grip scale in drift |

## Upgrades (each level 1–5)

| Line | Effect per level |
|---|---|
| Engine | +power, +torque |
| Transmission | shorter shift time, slightly better ratios |
| Tires | +grip, +drift control |
| Brakes | +brakePower, less fade |
| Suspension | +grip on rough surfaces, less off-road penalty |
| Nitro | +capacity, +boost |
| Weight | −massKg |

## Surfaces

| Surface | Grip mul | Rolling | Notes |
|---|---|---|---|
| asphalt | 1.00 | low | default city roads |
| wet | 0.78 | low | Neon Bay rain |
| sand | 0.62 | high | Dust Valley |
| gravel | 0.70 | med | shortcuts |
| snow | 0.58 | med | Frost Peak |
| ice | 0.38 | low | frozen lake |
| dirt | 0.74 | med | Green Hills cuts |

Off-road cars multiply off-surface grip. Street cars suffer extra rolling resistance off asphalt.

## Handling presets

Beginner, Balanced, Sport, Drift, Off-road, Professional modify steer assist, stability control, ABS, traction control, and drift forgiveness.

## Controls

- On-screen buttons
- Virtual steering wheel
- Tilt (device orientation) with sensitivity and dead-zone
- Keyboard for web/desktop preview
- Assists: ABS, TCS, steering help, auto/manual transmission

## Integration step (60 Hz)

1. Read input (smoothed).
2. Resolve surface under car.
3. Compute engine/brake/drag/rolling forces.
4. Integrate speed.
5. Compute desired yaw from steer and wheelbase.
6. Clamp yaw by available lateral grip (surface × tires × downforce × preset).
7. Accumulate slip; if over threshold, enter drift state.
8. Integrate pose; collide with barriers and other cars.
9. Update visual wheels, suspension bob, particles.

## Damage feedback

Hard impacts flash HUD, cut power for ~1s scaled by impulse, and can scrape barriers. There is no permanent career damage in v1; session damage resets each race.

## Verification

Node tests assert: higher power shortens 0–100 time; tire upgrades raise corner speed; ice grip < asphalt; weight reduction improves acceleration; nitro increases speed; stats are not ignored.
