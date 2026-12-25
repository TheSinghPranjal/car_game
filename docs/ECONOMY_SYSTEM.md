# Economy, Garage, and Saves — STREET RUSH 3D

## Currency

**Credits** only. No premium currency. No real-money IAP. No ads SDK.

Starting credits: 2,500.

Sources: race purses, medals, championships, missions, dailies, first-time collectibles.  
Sinks: car purchases, upgrades, customization.

## Prices

Defined in JSON. Purchase flow:

1. Check ownership / max level / credit balance.
2. Deduct credits.
3. Apply item.
4. Persist save atomically.
5. UI refresh.

Anti-double-purchase: the buy action is disabled while a transaction is in flight; save records owned items as a set; repeating the same purchase is a no-op if already owned (upgrades check current level).

## Garage

- Collection grid of 24 cars.
- Live 3D showroom.
- Select active car.
- Upgrade shop.
- Customization: paint, wheels, spoiler, body kit, window tint, neon, plate.

Wheels, spoilers and body kits are bought once per car, then refitted free. Paint, tint, neon and plates are free. Parts fitted before this rule count as owned.

Customization is visual except where JSON declares a tiny mass/aero delta (body kit, spoiler). Those deltas feed physics.

## Upgrades

Seven categories, five levels. Cost rises per level. Each level changes the physics config used at race launch. Level 3 needs Street Driver, level 4 Amateur Racer, level 5 Skilled Racer (`levelRanks` in `upgrades.json`). Garage figures come from `lib/domain/performance.dart`, which runs the race's straight-line physics.

## Save format (version 1)

```json
{
  "version": 1,
  "checksum": "...",
  "profile": {},
  "credits": 2500,
  "reputation": 0,
  "rankId": "rookie",
  "ownedCarIds": ["city_hatch"],
  "activeCarId": "city_hatch",
  "upgrades": {},
  "customization": {},
  "unlockedCityIds": ["neon_bay"],
  "raceRecords": {},
  "championships": {},
  "missions": {},
  "achievements": [],
  "claimedResultIds": [],
  "settings": {},
  "collectibles": []
}
```

## Persistence rules

- Write to `save_v1.json.tmp`, fsync/flush, then rename over `save_v1.json`.
- Keep `save_v1.bak.json` of the last good save.
- Checksum over canonical payload (excluding checksum field).
- On load: verify checksum → else try backup → else new career + recovery flag.
- Migration: version field; v1 is current. Future versions add migrators.
- Web uses `localStorage` with the same schema and backup key.

## Settings

Audio volumes, graphics preset, controls, camera, units, assists. Stored in the same save.
