# Vehicle Asset Bible

All vehicles are original fictional marques. Meshes are procedural low-poly bodies generated at runtime from category silhouettes. No licensed manufacturer shapes, badges, or liveries.

## Shared construction

- Body: extruded cabin + hood + deck, category-specific length/width/height
- Cabin glass: darker transparent material
- Wheels: 4 cylinders, radius from class
- Lights: emissive planes (head/tail), color from customization
- Optional: spoiler, splitter, skirts, hood scoop, neon underglow, plate quad
- Collision: oriented box, length × width from class

## Categories

| Category | Length | Stance | Visual cues |
|---|---|---|---|
| Starter | short | tall hatch | compact cabin, small wheels |
| Sport | medium | low coupe | longer hood, modest wing |
| Super | long | wide | side intakes, larger wing |
| Hyper | longest | widest | aggressive splitter, dual exhaust glow |
| Off-Road | medium | lifted | big tires, roof bar, flares |
| Drift | medium | slammed | wide rear, modest camber cue |

## Roster IDs

`city_hatch`, `street_mini`, `compact_racer`, `urban_sprint`, `falcon_gt`, `velocity_s`, `apex_r`, `storm_coupe`, `phantom_x`, `vortex_gt`, `eclipse_r`, `thunder_s`, `titan_x`, `nova_hyper`, `inferno_v12`, `velocity_one`, `trail_beast`, `desert_runner`, `mountain_x`, `dune_raider`, `slide_king`, `drift_v`, `sideway_r`, `turbo_slide`

## Paint

Factory palettes per car plus player RGB. Metallic look via roughness/metalness, not branded colors.

## LOD

Near: full procedural body. Far/traffic: simplified box + cabin. AI opponents use the same generator with rival paint.

## Verification

Each car id in `cars.json` must resolve a silhouette. Missing id falls back to City Hatch and logs `session.error` warning.
