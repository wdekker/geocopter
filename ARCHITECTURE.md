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
    GameMap --> UseAudio["useAudio.ts (Audio)"]
    GameMap --> UseHighScores["useHighScores.ts (Scores)"]
    GameMap --> Distance["utils/distance.ts (Geo Math)"]

    GameMap --> RegionsData["data/cities.ts + data/regions/*.ts"]
    GameMap --> Unlockables["data/unlockables.ts"]
    LangCtx --> Translations["i18n/translations.ts"]

    UseAudio --> SoundFiles["public/sounds/*"]
    UseHighScores --> LocalStorage[("localStorage")]
    LangCtx --> LocalStorage
    GameMap --> LocalStorage
    TileLayer --> ExternalTiles["External Tile CDNs"]
```

## Subsystems

### 1. Game State Machine & Lifecycle (`src/components/Map.tsx`)

`GameMap` owns the top-level round lifecycle with three states:

- **`MENU`:** Renders `StartScreen` over the live map centered on `activeRegion`. Allows selecting region, unlocked aircraft, language, target categories, and hardcore mode.
- **`PLAYING`:** Starts a single 120-second countdown interval (`MAX_GAME_TIME_SECONDS = 120`), mounts `HUD` and `Helicopter`, plays `'start'` SFX plus the active aircraft's looping sound, and handles collision detection in the event-driven `handleHelicopterMove` callback while deriving `bearing`, `showTarget`, and `signalStrength` during render.
  - Scoring: `+100` points per target in Normal mode, `+200` in Hardcore mode.
  - Target selection: Filters `activeRegion.cities` by active `categories` (sanitized on load, falling back to all region entries if empty) and retries up to 10 times to avoid repeating the previous target (`lastTargetKeyRef`, keyed by `${name}|${country}|${type}`).
  - Antimeridian display: Normalizes Marker, Polygon, and Polyline longitudes relative to the helicopter via `normalizeLngToReference` so Pacific and dateline targets render on the active map copy.
- **`GAME_OVER`:** Stops aircraft audio, plays `'finish'`, calls `saveScore(activeRegion.id, hardcoreMode, scoreRef.current)`, and displays `GameOverScreen`.

Thresholds scale per region via `activeRegion.proximityScale`:
- `BASE_COLLISION_THRESHOLD_KM = 50`
- `BASE_VISIBILITY_THRESHOLD_KM = 300`
- `BASE_MEDIUM_SIGNAL_THRESHOLD_KM = 800`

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
- **Localization (`src/contexts/LanguageContext.tsx`, `src/i18n/translations.ts`):** Supports 10 locales (`en`, `nl`, `es`, `zh`, `hi`, `ar`, `fr`, `de`, `pt`, `it`). Language is lazily initialized from `localStorage` or `navigator.language`, falling back to `en`. Supports `{param}` token replacement.
- **`localStorage` keys:**
  - `geocopter_highscores_v1` — JSON map of `${regionId}_${'hardcore' | 'normal'}` -> best integer score.
  - `geocopter_hardcore` — `'true' | 'false'`.
  - `geocopter_categories` — JSON string array of enabled target types (default `['city']`).
  - `geocopter_language` — selected `Language` code.

### 7. Build & Deployment Pipeline

- **Build (`vite.config.ts`):** Standard Vite + `@vitejs/plugin-react` build producing static assets in `dist/`, copying `public/` verbatim (including `public/CNAME` and `public/sounds/`).
- **CI & Publish (`.github/workflows/ci-deploy.yml`):**
  - Triggers on pushes and pull requests to `main`, plus manual `workflow_dispatch`.
  - `checks` job runs `npm ci`, `npm run lint`, `npm run typecheck`, `npm run check:data`, `npm run build`, verifies `dist/CNAME` exists, and uploads `dist/` as an artifact.
  - `deploy` job runs only on `main` (non-PR) after `checks` succeeds, downloads `dist/`, and publishes to the `gh-pages` branch via `peaceiris/actions-gh-pages@v4`.

## Known Architectural Constraints

Several optimization and polish items remain tracked with concrete locations and acceptance criteria in [IMPROVEMENT_PLAN.md](IMPROVEMENT_PLAN.md), notably:
- Auditing whether `public/screenshot.png` (1.2 MB) needs to be deployed in `dist/`.
- Missing automated unit tests (Vitest) and partial non-English translations.
