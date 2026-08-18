# ArduBridge

**Browser-based ground station for ArduPilot.**  
Connect a flight controller over USB, watch live telemetry, tune parameters, and plan missions — without installing Mission Planner or QGroundControl.

[![Next.js](https://img.shields.io/badge/Next.js-15-black?logo=nextdotjs)](https://nextjs.org/)
[![TypeScript](https://img.shields.io/badge/TypeScript-5-3178C6?logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![MAVLink 2](https://img.shields.io/badge/MAVLink-2-22c55e)](https://mavlink.io/)
[![Web Serial](https://img.shields.io/badge/Web_Serial-Chrome%20%2F%20Edge-4285F4?logo=googlechrome&logoColor=white)](https://developer.mozilla.org/en-US/docs/Web/API/Web_Serial_API)

Open [http://localhost:3000](http://localhost:3000) after `npm run dev`. Serial access needs **Chrome** or **Edge**.

---

## Why ArduBridge

ArduBridge runs entirely in the browser. MAVLink 2 is parsed and packed in TypeScript, the serial link uses the Web Serial API, and the mission planner talks the same waypoint protocol as Mission Planner (`.waypoints` / WPL).

Built for **ArduCopter** (quad) first. Plane and rover models are prepared in the 3D view.

---

## Features

### Dashboard

- Attitude indicator, HUD, RC channel bars, and sensor health
- Live map with vehicle track
- 3D copter model that matches the mission view
- Telemetry grid for altitude, speeds, heading, GPS, and battery

### Connect

- Web Serial port picker with vendor labels (Holybro, CubePilot, FTDI, CH340, …)
- Auto baud detection across common ArduPilot rates (`57600`, `115200`, …)
- RX monitor and serial diagnostics

### Settings

Flight-controller setup with staged writes (changes stay local until you write):

| Tab | What you configure |
| --- | --- |
| Frame | Airframe / motor layout |
| Motors | Motor test and output |
| RC Input | Channel mapping |
| Ports | Serial / telemetry ports |
| PID Tuning | Rate, loiter, **WPNAV** speeds |
| OSD | On-screen display layout |
| EKF | Estimator options |
| Other | Remaining grouped params |

### Parameters

- Full parameter download over MAVLink
- Search, grouped tree, and ArduPilot documentation (units, ranges, value lists)
- Draft / write / refresh flow

### Mission planner

The main workspace for building and uploading flights.

**Map & 3D**

- 2D satellite / streets map and a 3D scene with terrain
- Same X-quad icon as the dashboard, plus a green heading arrow
- Undo / redo, layers, export

**Follow modes** (toolbar compass)

| Mode | Icon | Behaviour |
| --- | --- | --- |
| **North up** | Needle points up | Lock on the vehicle, map stays north-up |
| **Vehicle** | Dot in the circle | Lock on the vehicle, map rotates with heading |
| **Unlocked** | Empty circle | Free pan — zoom always stays available |

**Planning**

- Manual waypoints: takeoff, WP / spline, loiter, land, RTL, gimbal, camera, POIs
- Survey generator with live grid preview (spacing, angle, overshoot, altitude)
- Turn fillets use **WPNAV_RADIUS** — including Home and Takeoff, same as normal waypoints
- Import / export Mission Planner `.waypoints` files

**Firmware sync**

When a vehicle is connected, mission defaults load from the flight controller:

| Mission setting | Parameter |
| --- | --- |
| Cruise / climb / descend | `WPNAV_SPEED`, `WPNAV_SPEED_UP`, `WPNAV_SPEED_DN` |
| Turn radius | `WPNAV_RADIUS` / `WP_RADIUS_M` |
| Yaw mode | `WP_YAW_BEHAVIOR` |

Slider changes write back (debounced). **Write Defaults to Firmware** pushes the current set in one go and shows parameter-download progress on the button.

**Upload**

The green play button writes the mission to the flight controller (not a local sim start). A lightweight route preview can still be played in the sim bar.

---

## Quick start

```bash
git clone https://github.com/HonklerOfColor/ArduBridge.git
cd ArduBridge
npm install
npm run dev
```

Then open [http://localhost:3000](http://localhost:3000) in Chrome or Edge.

### Connect a flight controller

1. Plug in USB (or a telemetry radio that enumerates as serial).
2. Open **Connect** → pick the port.
3. Leave baud on auto, or set **57600** / **115200**.
4. Wait until the status bar shows **connected** and parameters start loading.

Web Serial is a user-gesture API: the browser will ask you to allow the port.

---

## Project layout

```
src/
  app/(app)/          Dashboard, Connect, Settings, Parameters, Mission
  app/api/tiles/      Map tile proxy
  components/         UI: dashboard, mission, settings, layout
  lib/
    mavlink/          MAVLink 2 parse / pack / session / params
    mission/          Geometry, survey, sim, WPL, WPNAV sync
    serial/           Web Serial manager + baud probe
    stores/           Zustand: connection, telemetry, params, mission
docker/               Unraid container entrypoint
deploy/unraid/        Unraid Docker template
scripts/sync-unraid.sh
```

```mermaid
flowchart LR
  FC[Flight controller] -->|USB / radio| Serial[Web Serial]
  Serial --> Parser[MAVLink 2 parser]
  Parser --> Telemetry[Telemetry store]
  Parser --> Params[Parameter store]
  Parser --> MissionProto[Mission protocol]
  UI[Next.js UI] --> Telemetry
  UI --> Params
  UI --> MissionStore[Mission store]
  MissionStore --> MissionProto
  UI -->|PARAM_SET / WPNAV| Serial
```

---

## Unraid Docker

ArduBridge can run as an Unraid container, same idea as BitgetBotMonitor: the live copy lives in appdata, and every local change is copied there.

| Where | Path |
| --- | --- |
| Mac (mounted share) | `/Volumes/appdata/ArduBridge` |
| Unraid host | `/mnt/user/appdata/ArduBridge` |

```bash
npm run sync:unraid          # copy current files to appdata
npm run unraid:watch         # keep copying while you edit
```

Git `post-commit` / `post-merge` hooks do the same copy (`npm install` sets `core.hooksPath`). Cursor agents run the sync after file changes.

On Unraid, from the appdata folder:

```bash
cd /mnt/user/appdata/ArduBridge
docker compose up -d --build
```

Or add the template `deploy/unraid/ArduBridge.xml` in Docker. The container bind-mounts that folder as `/app`, installs dependencies, and rebuilds only when source is newer. Restart **ArduBridge** after a sync so a new build can run.

The UI is published on the Unraid LAN address **`http://192.168.1.1:3000`** (other devices on the network can open that URL).

Debug logs are on (`ARDUBRIDGE_DEBUG=1`): Unraid Docker → ArduBridge → Logs, or `docker logs -f ArduBridge`. Set the variable to `0` to quiet them. Web Serial only works in a [secure context](https://developer.mozilla.org/en-US/docs/Web/API/Web_Serial_API) (HTTPS or localhost). For USB from another PC, put the UI behind Nginx Proxy Manager / SWAG with HTTPS.

Do not port-forward this to the internet: there is no login. LAN access is enough.

### SITL (simulated copter)

`docker compose up -d` also starts **ArduBridge-SITL** (ArduCopter quad, MAVLink TCP `192.168.1.1:5760`). In Connect, click **SITL** — no USB, no Web Serial.

On the Mac, either use Unraid’s SITL (`SITL_HOST=192.168.1.1 npm run dev`) or run a local instance:

```bash
npm run sitl
```

Apple Silicon uses the amd64 image via QEMU (slower). Prefer the Unraid SITL.

## Scripts

| Command | Purpose |
| --- | --- |
| `npm run dev` | Dev server with Turbopack |
| `npm run build` | Production build |
| `npm run start` | Serve the production build |
| `npm run lint` | ESLint |
| `npm run sync:unraid` | Copy the repo to Unraid appdata |
| `npm run unraid:watch` | Sync to appdata whenever files change |
| `npm run sitl` | Local ArduCopter SITL (Docker, TCP 5760) |

Parameter docs can be rebuilt from the official ArduPilot Copter/Plane metadata:

```bash
node scripts/build-param-docs.mjs
```

---

## Stack

- **Next.js 15** App Router, React 19, TypeScript
- **Tailwind CSS v4** + shadcn/ui
- **Zustand** for live state
- **Leaflet** (2D) and **Three.js** (3D)
- Custom **MAVLink 2** codec (wire order, CRC extra)
- **Web Serial** — no native helper app

---

## Roadmap

- [x] Serial link, telemetry dashboard, 3D vehicle
- [x] Parameter editor and setup tabs
- [x] Mission planner (2D / 3D, survey, POIs, WPNAV sync)
- [x] Unraid Docker container + appdata sync
- [x] SITL ArduCopter (TCP 5760 + Connect → SITL)
- [ ] Firmware flash from the browser
- [ ] DataFlash log download and replay

---

## Requirements

- Node.js 20+
- Chrome or Edge (Web Serial)
- An ArduPilot flight controller (ArduCopter recommended)

---

## License

No license file is attached yet. The repository is public for viewing and collaboration.
