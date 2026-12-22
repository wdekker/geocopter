# GeoCopter Architecture

## Overview

GeoCopter is a **zero-backend, static client-side single-page application (SPA)** built with React 19, TypeScript, Vite, and Leaflet. All game logic, physics, geospatial collision detection, audio playback, localization, and persistence run directly in the browser.

External runtime dependencies are limited to:
- **Map raster tiles:** OpenStreetMap standard tiles (Normal mode) and Esri ArcGIS World Imagery tiles (Hardcore mode).
- **Analytics:** GoatCounter script in `index.html` reporting page views under `geocopter.dekker.dev`.

## System Diagram

```mermaid
flowchart TD
    Main["main.tsx"] --> App["App.tsx"]
    App --> LangCtx["LanguageContext.tsx (i18n)"]
    LangCtx --> GameMap["Map.tsx (Game State Machine)"]

    GameMap --> StartScreen["StartScreen.tsx"]
    GameMap --> HUD["HUD.tsx"]
    GameMap --> GameOverScreen["GameOverScreen.tsx"]
    GameMap --> MapContainer["Leaflet MapContainer"]

    MapContainer --> TileLayer["TileLayer (OSM / ArcGIS)"]
    MapContainer --> TargetLayer["Target Overlay (Marker / Polygon / Polyline)"]
    MapContainer --> Helicopter["Helicopter.tsx (rAF Loop)"]

    Helicopter --> UseControls["useControls.ts (Keyboard)"]
    GameMap --> UseGameSession["useGameSession.ts (State/Timer/Score)"]
    GameMap --> UseTargetTracking["useTargetTracking.ts (Target/Collision)"]
    UseGameSession --> UseAudio["useAudio.ts (Audio)"]
    UseGameSession --> UseHighScores["useHighScores.ts (Scores)"]
    UseTargetTracking --> Distance["utils/distance.ts (Geo Math)"]
    UseTargetTracking --> TargetSel["utils/targetSelection.ts"]
    UseHighScores --> HighScoreUtil["utils/highScores.ts"]

    UseGameSession --> RegionsData["data/cities.ts + lazy regions/*.ts"]
    GameMap --> Unlockables["data/unlockables.ts"]
    LangCtx --> Translations["i18n/translations.ts"]

    UseAudio --> SoundFiles["public/sounds/*"]
    UseHighScores --> LocalStorage[("localStorage")]
    LangCtx --> LocalStorage
    UseGameSession --> LocalStorage
    TileLayer --> ExternalTiles["External Tile CDNs"]
```

## Subsystems

### 1. Game State Machine & Target Tracking (`src/hooks/useGameSession.ts`, `src/hooks/useTargetTracking.ts`, `src/components/Map.tsx`)

`GameMap` is a concise orchestration component combining two focused hooks, with styling via CSS Modules (`*.module.css`) and dynamic tile-provider attribution/error handling:

- **`useGameSession`:** Manages `MENU` / `PLAYING` / `GAME_OVER`, persisted `hardcoreMode` and sanitized `categories`, async region loading (`isLoadingRegion`), lazy audio preloading, a single stable 120-second countdown interval, score tracking, high score saving, and feedback banner timeouts.
- **`useTargetTracking`:** Manages `helicopterPos`, `currentTarget`, `lastTargetKeyRef`, event-driven collision detection via `evaluateTargetHit`, and render-time derivation of `bearing`, `showTarget`, `signalStrength`, and antimeridian-normalized display overlays (`displayTargetPos`, `displayTargetArea`, `displayTargetLine`).
- **Tile layers (`Map.tsx`):** Switches dynamically between OpenStreetMap (Normal) and Esri ArcGIS World Imagery (Hardcore) with accurate per-provider attribution and a `tileerror` status banner.

### 2. Flight & Control Loop (`src/components/Helicopter.tsx`, `src/hooks/useControls.ts`)

- The helicopter sprite stays pinned at viewport center (`50%`, `50%`); flying moves the underlying Leaflet map via `map.panTo(newPos, { animate: false })`.
- **Keyboard input (`useControls.ts`):** Stores `w/a/s/d` and `Arrow*` key state in a `useRef` (with lowercase normalization and `window` `blur` reset) so key transitions do not trigger React re-renders or restart the `rAF` loop. Keyboard input clears any active pointer target and normalizes diagonal vectors via `Math.hypot`.
- **Pointer & touch input (`Helicopter.tsx`):** Uses React-Leaflet `useMapEvents` for mouse drag/hold plus native capture-phase `touchstart`/`touchmove`/`touchend`/`touchcancel` listeners on the map container so Leaflet does not swallow touch gestures. Pointer and position state live in component refs (`pointerActiveRef`, `targetDestinationRef`, `posRef`), surviving target-found re-renders without module globals.
- **Bounds & wrapping:**
  - Latitude is clamped to `[south, north]`.
  - For `wrapLongitude` (`world` region), longitude wraps continuously across `±180°` (shifting any active pointer destination alongside it).
  - For regional maps, longitude is clamped to `[west, east]`.
- **Speed:** Frame-rate independent `BASE_SPEED_DEG_PER_SEC = 3.0` degrees per second scaled by `activeRegion.proximityScale` and clamped `dt` (`<= 0.05s`).

### 3. Geospatial & Collision Engine (`src/utils/distance.ts`)

All coordinates in the app use Leaflet's `[lat, lng]` ordering:

- `normalizeLngToReference(lng, refLng)`: Shifts a longitude by multiples of `360°` into `[refLng - 180, refLng + 180]` for antimeridian-safe hit-testing and rendering.
- `getDistanceInKm(lat1, lon1, lat2, lon2)`: Great-circle Haversine distance (`R = 6371 km`). Used for signal strength, visibility checks, and point target collision.
- `getBearing(lat1, lon1, lat2, lon2)`: Initial forward azimuth (`0–360°`) used to rotate the compass hint arrow when signal is `Weak`.
- `isPointInPolygon(lat, lng, polygon)`: Antimeridian-safe ray-casting test used for `area` targets (lakes, seas, mountains, islands, national parks, deserts).
- `getNearestPointOnCity(lat, lng, target)`: Computes the closest point on a point, polygon (`area`), or polyline/multiline (`line`) target (returning `{ distanceKm, nearestLat, nearestLng, inside }`) with antimeridian normalization. Drives signal strength, visibility, bearing, and collision detection for all target shapes.

### 4. Geographic Dataset & OSM Pipeline

- **Schema (`src/data/types.ts`):** `City` (name, optional `state`, `country`, `lat`, `lng`, optional `type`, optional `area`, optional `line`) and `Region` (`id`, `name`, `center`, `zoom`, `bounds: [north, south, east, west]`, `proximityScale`, `cities`).
- **Registry (`src/data/cities.ts`):** Exports lightweight `REGIONS: RegionMeta[]` (7 entries: `world`, `europe`, `asia`, `africa`, `americas`, `oceania`, `netherlands`) and a cached `loadRegionCities(regionId)` loader that dynamically `import()`s each regional file as its own Vite chunk. `world` aggregates all global regions except `netherlands`.
- **Dataset counts (current):**
  - `netherlands`: 181 entries (25 areas, 19 lines)
  - `europe`: 153 entries (12 areas, 5 lines)
  - `asia`: 109 entries (15 areas, 4 lines)
  - `africa`: 101 entries (12 areas, 3 lines)
  - `americas`: 85 entries (14 areas, 4 lines)
  - `oceania`: 54 entries (14 areas, 5 lines)
- **Data generation (`scripts/fetch_osm.mjs`):** Queries OpenStreetMap Nominatim (`polygon_geojson=1`), filters to ways/relations within proximity of the seed coordinates, selects the largest bounding box, simplifies with Douglas-Peucker, swaps `[lng, lat]` -> `[lat, lng]`, and writes geometries back into `src/data/regions/*.ts`. See [OSM_DATA_GENERATION.md](OSM_DATA_GENERATION.md).
- **Validation (`scripts/check-data.mjs`):** Transpiles and loads `src/data/cities.ts` and `src/i18n/translations.ts` to verify non-empty fields, coordinate bounds (including antimeridian normalization when `east > 180`), geometry validity, per-region duplicates by `(name, country, type)`, and i18n key parity across all 10 locales.

### 5. Audio System (`src/hooks/useAudio.ts`, `generate_sounds.js`)

- `useAudio` lazily creates and caches `HTMLAudioElement` instances on first use (via `preloadSound` / `playSound` on flight start) instead of preloading all 9 files on mount:
  - One-shot SFX (`volume: 0.6`): `start.wav`, `success.wav`, `finish.wav`.
  - Looping aircraft audio (`volume: 0.3`): `chopper.wav`, `propeller.wav`, `jet.wav`, `ufo.wav`, `rocket.wav`, `eagle.m4a` (10s mono 64 kbps AAC loop, 83 KB).
- `.wav` assets are procedurally synthesized offline by `generate_sounds.js` using the `wavefile` package (devDependency). Total `public/sounds/` size is ~992 KB.

### 6. Persistence, Progression & Localization

- **Progression (`src/data/unlockables.ts`):** Defines 6 aircraft unlocked by cumulative career score (sum of best scores across all `region_mode` keys):
  - Classic Copter (`0`), Light Aircraft (`1,000`), Commercial Jet (`3,000`), UFO (`5,000`), Rocket Ship (`10,000`), Majestic Eagle (`20,000`).
- **Localization (`src/contexts/LanguageContext.tsx`, `src/i18n/translations.ts`):** All 10 locales (`en`, `nl`, `es`, `zh`, `hi`, `ar`, `fr`, `de`, `pt`, `it`) are fully localized including regions, aircraft, difficulty, tile errors, and footer strings. Syncs `document.documentElement.lang` and `dir` (`rtl` for Arabic `ar`), and uses `replaceAll` for `{param}` interpolation.
- **`localStorage` keys:**
  - `geocopter_highscores_v1` — JSON map of `${regionId}_${'hardcore' | 'normal'}` -> best integer score.
  - `geocopter_hardcore` — `'true' | 'false'`.
  - `geocopter_categories` — JSON string array of enabled target types (default `['city']`).
  - `geocopter_language` — selected `Language` code.
  - `geocopter_muted` — `'true' | 'false'` audio mute toggle.
  - `geocopter_region` — last selected `RegionId`.
  - `geocopter_aircraft` — last selected aircraft ID (validated against career score on load).

### 7. Build & Deployment Pipeline

- **Build (`vite.config.ts`):** Standard Vite + `@vitejs/plugin-react` build producing static assets in `dist/`, copying `public/` verbatim (including `public/CNAME` and `public/sounds/`).
- **CI & Publish (`.github/workflows/ci-deploy.yml`):**
  - Triggers on pushes and pull requests to `main`, plus manual `workflow_dispatch`.
  - `checks` job runs `npm ci`, `npm audit --omit=dev --audit-level=moderate`, `npm audit --audit-level=high`, `npm run lint`, `npm run typecheck`, `npm run check:data`, `npm run test:coverage` (Vitest V8 thresholds), `npm run format:check` (Prettier), `npm run build`, `npm run check:size` (500 KiB per-file budget), verifies `dist/CNAME`, installs Chromium, and runs `npm run test:e2e` (Playwright).
  - Additional security workflows: `.github/workflows/codeql.yml` (CodeQL SAST for `javascript-typescript`) and `.github/workflows/dependency-review.yml` (PR dependency review failing on `moderate`+).
  - `deploy` job runs only on `main` (non-PR) after `checks` succeeds, downloads `dist/`, and publishes to the `gh-pages` branch via `peaceiris/actions-gh-pages@v4`.
- **PWA shell:** `public/manifest.webmanifest` and `public/sw.js` (registered in production from `src/main.tsx`) provide installability and offline caching for same-origin shell assets without intercepting external map tiles or analytics.

## Status

**All P0, P1, P2, and P3 roadmap items are complete.** See [IMPROVEMENT_PLAN.md](IMPROVEMENT_PLAN.md) for the full history.
