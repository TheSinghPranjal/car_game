# Friends Race (LAN / hotspot)

Friends Race is a separate lobby from career. It reuses the same maps, cars, and WebGL runtime.

## Flow

1. Host enables a mobile hotspot.
2. Friends join that hotspot.
3. Host opens Friends Race → Host. The phone starts a local WebSocket server on port 17890 and broadcasts discovery beacons.
4. Friends open Join, pick the discovered host or type the host IP.
5. Host selects the map and time of day, then starts.
6. Each phone simulates its own car and shares pose over the LAN socket.

## Capacity

- Default: 6 racers total
- Settings can raise the cap up to 10
- Career progression and credits are not awarded from Friends Race

## Platform notes

Android and iOS can host. A browser build can open the lobby UI, but hosting needs the mobile app on a shared hotspot. Phones cannot always toggle the system hotspot from the app; the host enables it in system settings.
