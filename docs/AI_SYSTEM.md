# AI Opponent System — STREET RUSH 3D

## Requirements

Opponents drive the track. They steer toward a racing line, brake for curvature, avoid collisions, recover when lost, and overtake. Difficulty and personality change those behaviors. Named rivals persist across career events.

## Perception

Each AI reads:

- Closest point and tangent on the racing spline
- Curvature ahead (lookahead scales with speed)
- Distance to car ahead / player
- Lateral offset of neighbors
- Surface grip estimate
- Own speed and yaw

No rubber-band teleport cheats. A mild catch-up multiplier (max ±8%) may apply on Beginner/Amateur so races stay close; Expert does not rubber-band in the player's favor.

## Steering

Pure-pursuit: target a lookahead point on the racing line plus a personality lateral bias. Steer command is clamped by the same vehicle physics as the player.

## Braking

If predicted corner speed exceeds `sqrt(grip * curvatureRadius) * skill`, brake. Skill is 0.55–0.98 by difficulty.

## Collision avoidance

If a car occupies the racing line within a time-gap, offset laterally if space exists; otherwise lift throttle. Aggressive personalities accept smaller gaps.

## Recovery

If off-track or heading error is large: slow down, steer back to the nearest spline point, then rejoin. If stuck > 4 s, respawn at last valid progress with a time penalty (AI only).

## Overtaking

When closing on a slower car and a passing lane is free, shift lookahead laterally, commit, then return to the line.

## Nitro

AI cars carry the same rechargeable nitro tank as the player. They spend it on straights to overtake, catch the player, or defend a pass. They hold nitro through tight corners. Personality changes timing: aggressive cars burn earlier, technical cars wait for long straights, defensive cars answer a pass.

## Difficulty

| Tier | Skill | Mistake rate | Lookahead |
|---|---|---|---|
| Beginner | 0.55 | high | short |
| Amateur | 0.68 | medium | medium |
| Pro | 0.80 | low | long |
| Elite | 0.90 | rare | long |
| Expert | 0.97 | very rare | longest |

## Personalities

| Personality | Behavior |
|---|---|
| Aggressive | Late braking, tight gaps, dive-bombs |
| Defensive | Holds line, blocks mildly by not yielding early |
| Technical | Smooth, high apex accuracy, conservative passes |
| Balanced | Mix |
| Beginner | Early braking, wide lines, frequent lifts |

## Rivals

`assets/data/rivals.json` defines name, city, preferred car, personality, difficulty, and bark lines. Rival Duel races pin that driver to the grid.

## Verification

Node tests: AI stays within corridor on a straight and a 90° corner; higher difficulty posts faster lap times on the same car; recovery returns to the spline.
