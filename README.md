# Endless Bike World

A relaxing open-world endless 3D motorcycle riding experience built with Three.js, procedural terrain generation, dynamic weather, welcome presets, rivers, towns, and hill roads.

## Run locally

```bash
npm install
npm run dev
```

Open the local Vite URL in a desktop or mobile browser on the same network.

## Production build

```bash
npm run build
npm run preview
```

## Features

- Welcome screen with route, weather, graphics, and traffic presets
- User-selectable or random route types: hill road, river run, town cruise, open highway
- Dynamic day/night and weather transitions
- Motorcycle with rider character
- Best time and distance records saved in localStorage
- Return-to-road recovery and restart run actions

## Controls

- `W` / `ArrowUp`: accelerate harder
- `S` / `ArrowDown`: brake
- `A D` / `ArrowLeft ArrowRight`: steer
- Mouse move: steering assist
- `Shift`: nitro
- `Space`: drift
- `C`: switch camera
- `R`: switch weather
- `Q`: graphics quality
- `P`: pause
- `T`: return to road
- `Y`: restart run
- `M` / `Esc`: open or close menu

On mobile, use drag steering plus the on-screen `Accel`, `Brake`, `Nitro`, `Road`, and steering buttons.
