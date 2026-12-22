# AGENTS.md — Instructions for Follow-Up Sessions

## Project Overview

**GeoCopter** is a browser-based, top-down geography flight game inspired by the 1984 Commodore 64 classic *Topografie Europa* (Cees Kramer / RadarSoft). Players pilot an aircraft over interactive maps to locate cities and natural features before a 120-second timer expires.

- **Live site:** https://geocopter.dekker.dev
- **Repository:** https://github.com/wdekker/geocopter
- **Architecture:** [ARCHITECTURE.md](ARCHITECTURE.md)
- **Prioritized roadmap & tech debt:** [IMPROVEMENT_PLAN.md](IMPROVEMENT_PLAN.md)
- **OSM data pipeline:** [OSM_DATA_GENERATION.md](OSM_DATA_GENERATION.md)

## Commands Reference

| Command | Purpose |
| --- | --- |
| `npm run dev` | Start Vite dev server (`http://localhost:5173`) |
| `npm run lint` | Run ESLint across all `*.ts` / `*.tsx` files |
| `npm run typecheck` | Run TypeScript project-reference check (`tsc -b`) |
| `npm run check:data` | Validate regional datasets, bounds, geometries, duplicates, and i18n parity |
| `npm run check:size` | Enforce 500 KiB per-file asset budget in `dist/` |
| `npm run format` | Format repository files with Prettier |
| `npm run format:check` | Check Prettier formatting without modifying files |
| `npm test` | Run Vitest unit tests (`src/**/*.test.ts`) |
| `npm run test:coverage` | Run Vitest unit tests with V8 coverage & thresholds |
| `npm run test:e2e` | Run Playwright browser E2E tests (`e2e/*.spec.ts`) against `dist/` |
| `npm run build` | Typecheck + Vite production build into `dist/` |
| `npm run check` | **Full CI gate**: `lint` + `typecheck` + `check:data` + `test:coverage` + `format:check` + `build` + `check:size` |
| `npm run preview` | Preview production `dist/` bundle locally |
| `node scripts/fetch_osm.mjs [--dry-run] <region.ts>` | Refresh OpenStreetMap boundaries for a region file |
| `npm run generate:sounds` | Regenerate procedural `.wav` assets in `public/sounds/` |

## Tech Stack & Repository Structure

- **Runtime:** React 19, TypeScript 5.9, Vite 8, Leaflet 1.9 + React-Leaflet 5
- **Tooling:** ESLint 9 (`typescript-eslint`, `eslint-plugin-react-hooks` v7, `eslint-plugin-react-refresh`), Vitest 5 (+ V8 coverage), Playwright E2E, Prettier, CodeQL, CSS Modules, GitHub Actions -> `gh-pages`
- **No backend:** Entirely static SPA using `localStorage` and external tile layers (OpenStreetMap & ArcGIS World Imagery)

```text
.
├── .github/
│   ├── dependabot.yml                # Weekly npm & GitHub Actions updates
│   └── workflows/
│       ├── ci-deploy.yml             # Audit, lint, typecheck, data, coverage, E2E & deploy
│       ├── codeql.yml                # Weekly & push/PR CodeQL SAST analysis
│       └── dependency-review.yml     # PR dependency vulnerability gate
├── e2e/
│   └── game.spec.ts                  # Playwright browser E2E suite
├── docs/
│   └── screenshot.png                # README screenshot (kept out of dist/)
├── public/
│   ├── CNAME                         # Custom domain (geocopter.dekker.dev) — DO NOT DELETE
│   ├── favicon.svg
│   ├── manifest.webmanifest          # PWA manifest
│   ├── sw.js                         # Same-origin shell/asset service worker
│   └── sounds/                       # Pre-built audio loops and SFX
├── scripts/
│   ├── check-bundle-size.mjs         # 500 KiB per-file dist/ asset budget check
│   ├── check-data.mjs                # Dataset & translation validation script
│   ├── fetch_osm.mjs                 # Nominatim geometry fetcher & simplifier (--dry-run, retry)
│   └── generate-sounds.mjs           # Procedural audio generator (uses wavefile devDep)
├── src/
│   ├── App.tsx / App.module.css      # Root shell & LanguageProvider
│   ├── main.tsx                      # React mount point
│   ├── index.css                     # Global base styles & shared keyframes
│   ├── components/
│   │   ├── Map.tsx / .module.css     # Thin orchestration shell, MapContainer, tile error banner
│   │   ├── Helicopter.tsx / .module.css # rAF flight loop, keyboard/pointer/touch input, sprite
│   │   ├── HUD.tsx / .module.css     # In-game target, signal radar, compass, timer, score
│   │   ├── StartScreen.tsx / .module.css # Menu & settings views (region, aircraft, categories, i18n)
│   │   └── GameOverScreen.tsx / .module.css # End-of-round summary & new high score badge
│   ├── contexts/
│   │   └── LanguageContext.tsx       # i18n context, lazy detection, lang/dir (RTL) sync
│   ├── data/
│   │   ├── types.ts                  # City, RegionMeta, Region, RegionId interfaces
│   │   ├── cities.ts                 # Lightweight region metadata & lazy loadRegionCities()
│   │   ├── unlockables.ts            # Aircraft sprites, score thresholds, sound IDs
│   │   └── regions/*.ts              # Lazy-loaded regional datasets
│   ├── hooks/
│   │   ├── useAudio.ts               # Lazily loads & plays SFX / looping aircraft audio
│   │   ├── useControls.ts            # Ref-based WASD / Arrow key state hook
│   │   ├── useGameSession.ts         # Game state machine, countdown timer, score, persistence
│   │   ├── useHighScores.ts          # Per-(region, mode) localStorage high score persistence
│   │   └── useTargetTracking.ts      # Position, target assignment, collision, proximity derivation
│   ├── i18n/
│   │   └── translations.ts           # Complete 10-locale UI string dictionary
│   └── utils/
│       ├── distance.ts / .test.ts    # Haversine, bearing, antimeridian & nearest-point math
│       ├── highScores.ts / .test.ts  # Pure high-score parsing, updating & career totals
│       └── targetSelection.ts / .test.ts # Category sanitization, target picking & hit evaluation
└── vite.config.ts
```

## Coding Conventions & Guardrails

1. **Strict TypeScript (`tsconfig.app.json`):**
   - `erasableSyntaxOnly` is enabled — do **not** use `enum` or parameter properties; use union types and `as const`.
   - `verbatimModuleSyntax` is enabled — always use `import type` for type-only imports.
   - `strict`, `noUnusedLocals`, and `noUnusedParameters` are enforced. Avoid `any`; type browser extensions and GeoJSON/geometry structures explicitly.
2. **React 19 & `eslint-plugin-react-hooks` v7:**
   - Initialize state from `localStorage` or `navigator` via lazy `useState(() => ...)` initializers rather than calling `setState` inside `useEffect`.
   - Avoid side effects (like `setState` on other states, `map.panTo`, or `saveScore`) inside state updater callbacks (`setFoo(prev => ...)`). Keep animation/input/timer loops ref-driven and event-based.
3. **Geospatial Coordinate Convention:**
   - **Leaflet & `src/data/regions/*.ts` use `[lat, lng]`.**
   - **GeoJSON & Nominatim API responses use `[lng, lat]`.** Always swap when converting external geometry into `src/data/regions/*.ts`.
4. **Data & i18n Rules:**
   - `worldCities` in `src/data/cities.ts` aggregates `europe`, `asia`, `africa`, `americas`, and `oceania` — it intentionally excludes `netherlands` (which is a fine-grained local map).
   - Every dataset or translation change **must** pass `npm run check:data`.
   - Every locale in `src/i18n/translations.ts` must maintain exact key parity with `en` and non-empty strings.
5. **Repository Hygiene:**
   - **Never delete `public/CNAME`** — GitHub Pages depends on it for `geocopter.dekker.dev`.
   - **Never commit `.vite/`, `dist/`, or `node_modules/`.**
   - `public/sounds/` holds lightweight audio assets (~992 KB total); `eagle.m4a` is a 10s mono AAC loop loaded lazily via `useAudio`. Keep total audio under 1 MB.

## Verification Checklist Before Finishing

1. Run `npm run check` and ensure it exits with code `0` (lint, typecheck, data validation, production build).
2. If you changed `public/` assets or Vite config, verify `dist/CNAME` is present after `npm run build`.
3. If you added or completed work tracked in `IMPROVEMENT_PLAN.md`, update its checkboxes/status so the next session has accurate state.
4. Inspect `git status -sb` to confirm no stray cache or temporary files are staged.

## Picking Next Work

Read [IMPROVEMENT_PLAN.md](IMPROVEMENT_PLAN.md) from top to bottom and work in priority order (**P0 -> P1 -> P2 -> P3**) unless the user directs otherwise. Tackle P0 gameplay correctness and React lifecycle fixes before larger refactors or new features.
