# World and Streaming — STREET RUSH 3D

## Goals

Each city is a distinct, data-driven open space with a road graph, terrain height function, landmarks, race gates, and pooled props. The runtime streams nearby chunks so mobile GPUs are not asked to draw the whole map.

## City identity

Defined in `assets/data/cities.json`:

- palette, fog, sun, weather weights
- height function id
- road graph (nodes + spline edges)
- surface default and off-road surface
- prop sets (buildings, trees, lamps, containers, pines, cacti)
- water / ice planes
- race start poses

## Road system

Reusable spline roads:

- Centerline samples with width, banking hint, surface override
- Lane markings generated along the spline
- Barriers or runoff depending on city
- Intersections as graph nodes
- Shortcuts as alternate edges with worse surface

Grip comes from the surface under the vehicle, not from a global constant.

## Terrain

Height is an analytic function per city (cheap, deterministic, streamable):

- Neon Bay: mostly flat, waterfront drop, bridge decks
- Dust Valley: dunes + mesa plateaus
- Green Hills: rolling fBm-like layered sines
- Frost Peak: ridged alpine + frozen lake basin
- Industrial: flat yards with canal cuts

Roads sample terrain and sit slightly above it.

## Chunk streaming

- World divided into square chunks (default 128 m).
- Each frame, compute player chunk.
- Keep a ring of radius `R` (preset: Low 2, Medium 3, High 4, Ultra 5).
- Load: terrain tile, road pieces, buildings, props, lights.
- Unload: dispose geometries/materials unique to the chunk; shared materials stay.
- Object pooling for traffic, particles, and repeated props.

## LOD and culling

- Buildings: box impostors beyond LOD distance; detailed meshes nearby.
- Trees/props: instance meshes; hide beyond fog.
- Traffic: simple bodies far away.
- Frustum culling via Three.js; fog hides pop-in.
- Occlusion: cheap — large buildings skip props fully behind them on Low/Medium by distance bands rather than GPU queries.

## Free drive

Unlocked cities can be driven without a race. Event markers, garage landmark, viewpoints, and collectible tokens sit on the road graph. Collectibles grant a small one-time credit cache stored in the save.

## Traffic

Kinematic cars follow lanes, brake for the player, recycle when far. Density scales with graphics preset. Traffic is not a full simulation.

## Weather

Per city: clear, sunset, night, rain, fog, snow. Weather changes grip (wet/snow) and visuals (spray particles, fog density). Time-of-day is chosen by race definition or free-drive setting.
