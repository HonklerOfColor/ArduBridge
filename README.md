# ArduBridge

Modern, browser-based configuration and mission tool for **ArduPlane**. Inspired by [Mico Configurator](https://micoair.com/configurator/).

## Stack

- Next.js 15 (App Router) + TypeScript
- Tailwind CSS + shadcn/ui
- Zustand + TanStack Query
- Leaflet / React-Leaflet
- Web Serial API

## Getting started

```bash
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000). Web Serial requires **Chrome** or **Edge**.

## Current status

- App shell, dark theme, sidebar navigation
- Serial connection manager (port picker, baud rate, RX monitor)
- Dashboard with attitude indicator, HUD, telemetry cards and live map
- Demo telemetry while disconnected
- MAVLink 2 parser, parameter editor and setup wizards are next
