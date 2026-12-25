# Game Design Document — STREET RUSH 3D

## Fantasy

You are a rookie street racer. One borrowed hatchback, a pocket of credits, and a coastal city that never really sleeps. Every race pays. Every upgrade is felt in the wheel. Cities open when your reputation does.

## Pillars

1. **Drive first.** Menus exist to get you back on the road.
2. **Progress is physical.** A tire upgrade changes grip; weight reduction changes turn-in.
3. **Cities have identities.** Neon Bay is not a recolored Dust Valley.
4. **Original world.** Fictional marques, fictional skylines, original audio.
5. **Offline career.** The full loop works on a plane.

## Core loop

```text
Start → Create profile → Starter car → Explore / race select
  → Race AI → Credits + reputation → Upgrade / customize
  → Unlock events, cars, ranks, cities → Elite / Legend
```

## Player start

- Car: **City Hatch**
- City: **Neon Bay**
- Credits: 2,500
- Rank: Rookie
- Races: Neon Bay introductory sprint, circuit, time trial

## Cities

| City | Identity | Terrain | Signature modes |
|---|---|---|---|
| Neon Bay | Coastal metropolis, bridges, tunnels, sunset/night | Flat urban + waterfront elevation | Sprint, Circuit, Time Trial, Checkpoint, Street Duel |
| Dust Valley | Desert bowls, mesas, long straights, shortcuts | Sand, gravel, rock | Desert Sprint, Off-road, Hill Climb, Checkpoint |
| Green Hills | Forests, lakes, villages, fog | Rolling asphalt + dirt cuts | Mountain Sprint, Drift, Hill Climb, Time Trial |
| Frost Peak | Alpine town, frozen lake, ice | Snow, ice, packed asphalt | Snow Sprint, Ice Challenge, Mountain Circuit, Winter TT |
| Industrial District | Yards, warehouses, night sodium light | Tight technical asphalt | Industrial Circuit, Street Sprint, Technical, Checkpoint, Rival |

Cities unlock by rank + championship progress, not by payment.

## Cars (original)

Starter: City Hatch, Street Mini, Compact Racer, Urban Sprint  
Sport: Falcon GT, Velocity S, Apex R, Storm Coupe  
Super: Phantom X, Vortex GT, Eclipse R, Thunder S  
Hyper: Titan X, Nova Hyper, Inferno V12, Velocity One  
Off-Road: Trail Beast, Desert Runner, Mountain X, Dune Raider  
Drift: Slide King, Drift V, Sideway R, Turbo Slide  

Unlock paths: win specific races, reach ranks, or buy with credits once reputation gates open. Starter cars except City Hatch still require early wins or modest credit prices.

## Race fantasy

Grid starts, 3-2-1, readable HUD, rivals with names, finish order that matters. Time trials are lonely and precise. Drift events reward angle and speed, not just finishing. Elimination culls last place on a timer. Rival duels are personal.

## Meta systems

- Garage showroom with orbit camera (runtime preview).
- 7 upgrade lines × 5 levels.
- Visual customization: paint, wheels, aero, lights, plates, neon.
- Championships per region plus Elite City Cup.
- Missions and daily challenges seeded from local date (offline).
- Achievements.

## Tone and UI

Dark charcoal / deep navy, electric blue, racing red, amber. Condensed sport type. Splash shows **STREET RUSH 3D** and **by "The Lazy Bear Club"**.

## Out of scope for v1

- Real-money IAP
- Online multiplayer
- Licensed vehicles
- Police pursuit (explicitly optional until core is stable)
