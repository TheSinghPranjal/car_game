# Screen Map — STREET RUSH 3D

Landscape only. Screens live in `lib/features/`, shared widgets in `lib/ui/`, colours and type in `lib/app/theme.dart`.

| Screen | File | What it holds |
|---|---|---|
| Splash | `onboarding/onboarding.dart` | Loading, retry when game data fails |
| New career | same | Driver name, first car and colour |
| How to play | same | Controls and goals; again from Settings › About |
| Home | `home/home_screen.dart` | Your car, the next race with its rules and rewards, rank, credits, five captioned sections |
| World map | `world/world_screen.dart` | Eight cities, share won, rank needed |
| City | `world/city_screen.dart` | Events by type, best results, locks, free drive by track |
| Event | `world/event_screen.dart` | Route map, rules, purse, rival, prize car, time of day, car change |
| Race | `race/race_screen.dart` | Loading, the 3D runtime, errors with retry |
| Results | `race/results_view.dart` | Place, time against best, earnings, unlocks, race again |
| Garage › Car | `garage/garage_screen.dart` | Live 3D car (drag, pinch), all 24 cars, stats, buy or drive |
| Garage › Upgrades | same | Seven parts, before and after figures, rank gate, confirm |
| Garage › Style | same | Paint, wheels, spoiler, kit, tint, neon, plate; try before buying |
| Shop | `garage/shop_screen.dart` | Cars for sale by class and price |
| Career | `career/career_screen.dart` | Overview, championships, rivals, missions and dailies, ranks, awards |
| Settings | `settings/settings_screen.dart` | Graphics, controls, driving and view, sound, saved career, about |
| Friends race | `lan_race/lan_screens.dart` | Host lobby, find or type a host, waiting room |

The race HUD, mini-map, countdown, combo and pause panel belong to the runtime (`assets/runtime/index.html`).

## Pictures

`node tool/render_art.mjs` renders cars and cities from the game's own models. Each car has two layers, the body and the paint light, so every picture shows the player's colour.

## Web note

An iframe takes all clicks above it. Keep Flutter controls beside the 3D view, not over it. Dialogs are handled: `runtime_host_web.dart` lets clicks through while one is open.

## Not built

Language choice, stripes and decals, police pursuit, player-to-player trading.
