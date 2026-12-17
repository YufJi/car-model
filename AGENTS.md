# Repository Guidelines

## Project Structure & Module Organization

This is a React 18, TypeScript, Vite, Three.js, and Rapier application with a static 3D showroom and an on-demand driving simulator.

- `src/App.tsx` and `src/ShowroomExperience.tsx` define the application shell and default showroom.
- `src/components/` contains showroom UI and scene components; `src/kit/` handles configuration rules, materials, and vehicle assembly.
- `src/game/` contains driving components, maps, physics surfaces, tracks, and sound. `src/engine/` is framework-independent simulation code and the Web Worker protocol.
- `public/` holds runtime models, textures, decoders, and level assets. Do not hand-edit generated compressed assets.
- `scripts/` contains Node utilities; `README.md` documents features and asset formats.

## Build, Test, and Development Commands

Use Node.js 20+ and npm; CI uses Node.js 22 with `npm ci`.

```bash
npm run dev                      # start Vite at http://localhost:5173
npm run build                    # run strict TypeScript checks, then build dist/
npm run preview                  # serve the production build
npm run optimize:assets          # simplify/compress circuit models
npm run create:sample-level      # regenerate the sample GLB level
```

There is no automated test suite or dedicated lint script. Before submitting, run `npm run build` and manually verify affected flows in the browser: showroom changes, lazy driving-mode loading, driving controls, and `localStorage` persistence.

## Coding Style & Naming Conventions

Use two-space indentation, single quotes, no semicolons, and strict TypeScript types. Name React components and types in `PascalCase` (`DrivingVehicle.tsx`, `QualityPresetSpec`); use `camelCase` for functions and variables. Keep pure simulation logic in `src/engine/` independent of React and Three.js. No formatter or linter is configured, so preserve surrounding style and avoid unrelated reformatting.

## Asset & Configuration Guidelines

Keep runtime assets under `public/` and load them through the existing public-asset helpers so relative Vite builds continue to work. Preserve object-name prefixes required by `public/assets/levels/README.md`. Update the README when levels, models, configuration fields, or controls change.

## Commit & Pull Request Guidelines

Recent commits generally use a concise conventional prefix, often with a Chinese subject, such as `feat: 默认进入静态展厅`. Prefer `feat:`, `fix:`, or `docs:` with a short, imperative description.

Pull requests should explain the user-visible change, list verification steps, and link related issues when available. Include screenshots or a short recording for visual, animation, or performance changes; note any asset-size or frame-rate impact.
