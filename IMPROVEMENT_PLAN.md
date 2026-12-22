# GeoCopter Improvement Plan

This prioritized roadmap tracks known bugs, performance bottlenecks, technical debt, and proactive UX/engineering improvements discovered during the repository audit. Work through items in priority order (**P0 → P1 → P2 → P3**) and check them off as they are completed.

## P0 — Critical Bugs & Runtime Correctness

- [x] **1. Frame-rate independent flight physics & diagonal normalization** (`src/components/Helicopter.tsx`)
  - **Problem:** Movement added a fixed `BASE_SPEED = 0.05` degrees per `requestAnimationFrame` tick, so players on 120 Hz/144 Hz displays flew 2–2.4× faster than on 60 Hz, and holding two directional keys moved at √2× speed.
  - **Resolution:** Replaced with `BASE_SPEED_DEG_PER_SEC = 3.0`, clamped frame delta `dt = Math.min((now - lastTime) / 1000, 0.05)`, and normalized keyboard/pointer vectors with `Math.hypot`.

- [x] **2. Game loop, controls & timer React hygiene** (`src/components/Helicopter.tsx`, `src/hooks/useControls.ts`, `src/components/Map.tsx`)
  - **Problem:** State-updater side effects, `rAF` restarting on keypress, module globals and `window._lastTargetName`, interval recreating every second, and uncleaned `setTimeout`.
  - **Resolution:** Converted `useControls` to a ref (with lowercase key normalization and `blur` reset), replaced `Helicopter` globals with refs and a single stable `rAF` loop per session, replaced `window._lastTargetName` with `lastTargetKeyRef`, switched to a single 1s countdown interval backed by refs, moved collision detection into event-driven `handleHelicopterMove` (removing the `eslint-disable`), and cleaned up `messageTimeoutRef` on restart/quit/unmount.

- [x] **3. Fix unreachable Oceania antimeridian-crossing targets** (`src/data/cities.ts`, `src/components/Helicopter.tsx`, `src/utils/distance.ts`, `src/components/Map.tsx`)
  - **Problem:** Oceania's bounds `[15.0, -50.0, 220.0, 110.0]` caused `Apia`, `Nuku'alofa`, `Papeete`, and `Bora Bora` (`lng` in `-175..-149`) to be unreachable.
  - **Resolution:** Added `normalizeLngToReference(lng, refLng)` in `src/utils/distance.ts`, applied it inside `isPointInPolygon` and `isPointNearLineSegments`, normalized displayed Marker/Polygon/Polyline longitudes relative to the helicopter in `Map.tsx`, and shifted active pointer destinations when wrapping across `±180°` in `Helicopter.tsx`.

- [x] **4. Fix `HUD` targetType prop, `StartScreen` category checkboxes & duplicate disambiguation** (`src/components/Map.tsx`, `src/components/HUD.tsx`, `src/components/StartScreen.tsx`, `src/i18n/translations.ts`)
  - **Problem:** Missing `targetType` prop, double `setCategories` calls in `StartScreen`, empty `bay`/`peninsula` checkbox, and name-only repeat prevention.
  - **Resolution:** Passed `targetType={currentTarget.type}` to `HUD` with an explicit `TARGET_TYPE_LABEL_KEYS` map, refactored `StartScreen` to atomic `CATEGORY_GROUPS` toggles removing empty `bay`/`peninsula` (and its unused `bays_and_peninsulas` i18n key), sanitized persisted categories on load, and disambiguated repeats by `${name}|${country}|${type || 'city'}`.

## P1 — Performance & Asset Optimization

- [x] **1. Optimize audio assets & lazy-load aircraft loops** (`public/sounds/eagle.m4a`, `src/hooks/useAudio.ts`)
  - **Problem:** `public/sounds/eagle.mp3` was **26.3 MB** — over 95% of the entire deployed site size — and `useAudio.ts` eagerly created and preloaded all 9 audio files on initial mount, even for locked aircraft.
  - **Resolution:** Trimmed the eagle audio to a 10.0s mono clip with 100ms fade-in/out and re-encoded to 64 kbps AAC (`public/sounds/eagle.m4a`, **83 KB**, total `public/sounds/` now **992 KB**). Updated `useAudio.ts` to lazily instantiate audio elements via `getOrCreateAudio` and expose `preloadSound` called on flight start.

- [x] **2. Code-split / lazy-load regional datasets** (`src/data/types.ts`, `src/data/cities.ts`, `src/components/StartScreen.tsx`, `src/components/Map.tsx`, `scripts/check-data.mjs`)
  - **Problem:** All 6 regional TypeScript files (~2.0 MB of raw coordinates/geometries) were statically imported into the main bundle even when the user only played a single region.
  - **Resolution:** Split `RegionMeta` from `Region`, added cached dynamic-`import()` `loadRegionCities(regionId)` in `src/data/cities.ts`, updated `Map.tsx`/`StartScreen.tsx` to load asynchronously with an `isLoadingRegion` button state, and updated `scripts/check-data.mjs` to validate asynchronously. Initial JS bundle dropped from **1,865.8 kB (582.0 kB gzip)** to **387.3 kB (118.5 kB gzip)** with 6 separate region chunks.

- [x] **3. Improve visibility & signal strength for large natural features** (`src/utils/distance.ts`, `src/components/Map.tsx`)
  - **Problem:** For large polygons/rivers (`area`/`line`), `Map.tsx` calculated `dist` and `bearing` only to the single centroid `(lat, lng)`.
  - **Resolution:** Added antimeridian-safe `getNearestPointOnCity(lat, lng, target)` (returning `distanceKm`, `nearestLat`, `nearestLng`, and `inside`) and updated both render-time signal/visibility/bearing and event-driven collision detection in `Map.tsx` to use it.

- [x] **4. Audit `public/screenshot.png` deployment necessity** (`docs/screenshot.png`, `README.md`)
  - **Problem:** `public/screenshot.png` (1.3 MB) was only referenced by `README.md`, yet Vite copied it into `dist/` and deployed it to `gh-pages`.
  - **Resolution:** Moved `public/screenshot.png` to `docs/screenshot.png` and updated `README.md` so it is no longer published to `gh-pages`.

## P2 — Code Quality, Testing, i18n & Maintainability

- [x] **1. Add unit tests with Vitest** (`package.json`, `src/utils/*.test.ts`, `.github/workflows/ci-deploy.yml`)
  - **Resolution:** Added Vitest (`vitest@^2.1.9`), extracted pure helpers (`src/utils/highScores.ts`, `src/utils/targetSelection.ts`), and added unit tests for `distance.ts`, `highScores.ts`, and `targetSelection.ts`. Wired `npm test` into `npm run check` and GitHub Actions CI before deploy.

- [x] **2. Align `@types/react` and `@types/react-dom` with React 19** (`package.json`)
  - **Resolution:** Upgraded `@types/react` and `@types/react-dom` to `^19.2.0` to match `react@^19.2.0` and `react-dom@^19.2.0`.

- [x] **3. Complete localization & RTL support** (`src/i18n/translations.ts`, `src/components/StartScreen.tsx`, `src/contexts/LanguageContext.tsx`)
  - **Resolution:** Translated all 11 previously English-fallback keys across all 9 non-English locales, added localized keys for `difficulty`, `tileLoadError`, all 7 regions, all 6 aircraft, and footer strings, replaced `new RegExp` with `replaceAll`, and synced `document.documentElement.lang` and `dir` (`rtl` for Arabic `ar`).

- [x] **4. Replace inline styles & DOM hover mutations with CSS Modules** (`src/App.module.css`, `src/components/*.module.css`, `src/index.css`)
  - **Resolution:** Moved `@keyframes fadeInOut` and `@keyframes hoverAnim` into `src/index.css`, removed all `.responsive-*` `!important` overrides, extracted CSS Modules for `App`, `Map`, `Helicopter`, `HUD`, `StartScreen`, and `GameOverScreen` with RTL-friendly logical properties, and eliminated all inline `<style>` tags and `onMouseOver`/`onMouseOut`/`onMouseDown`/`onMouseUp` style mutations.

- [x] **5. Dynamic map tile attribution & error fallback** (`src/components/Map.tsx`, `src/components/Map.module.css`)
  - **Resolution:** Switched `TileLayer` attribution dynamically between OpenStreetMap (Normal) and Esri ArcGIS World Imagery (Hardcore), keyed the layer by tile mode, and added `tileerror`/`tileload` handlers rendering a localized error banner (`tileLoadError`).

- [x] **6. Decompose `Map.tsx` & modernize scripts** (`src/hooks/useGameSession.ts`, `src/hooks/useTargetTracking.ts`, `scripts/generate-sounds.mjs`, `scripts/fetch_osm.mjs`)
  - **Resolution:** Extracted `useGameSession` and `useTargetTracking` from `Map.tsx`, moved `generate_sounds.js` to `scripts/generate-sounds.mjs` (with `npm run generate:sounds`), and enhanced `scripts/fetch_osm.mjs` with `--dry-run`, a repo `User-Agent`, and exponential-backoff retries on HTTP 429/5xx.

## P3 — Proactive UX, Gameplay & CI/Ops Suggestions

- [x] **1. Accessibility (a11y)**
  - **Resolution:** Added `Escape` pause toggle, `htmlFor`/`aria-label`/`aria-pressed` and `role="dialog"` semantics across `StartScreen`, `GameOverScreen`, and pause modal, `aria-live="polite"` target/toast announcements, a colorblind-safe 3-bar signal strength meter in `HUD`, and `@media (prefers-reduced-motion: reduce)` handling across `index.css` and CSS Modules.

- [x] **2. Gameplay & player-experience polish**
  - **Resolution:** Added pause/resume modal with `document.visibilitychange` auto-pause, persistent mute toggle (`geocopter_muted`), skip target with `-10s` penalty, aircraft unlock celebration banner on `GameOverScreen` (`getNewlyUnlockedAircraft`), round summary showing `targetsFound` and revealing the missed target on the map behind the translucent dialog, and persisted `activeRegion`/`activeAircraft` (`geocopter_region`, `geocopter_aircraft`).

- [x] **3. Mobile & PWA polish**
  - **Resolution:** Added `100dvh` with `100vh` fallback on root/shell/map containers, clean Fullscreen API feature detection (`fullscreenEnabled` / `webkitFullscreenEnabled`) without console noise, `public/manifest.webmanifest`, `public/sw.js` (same-origin shell/asset caching only), and production SW registration in `src/main.tsx`.

- [x] **4. CI/CD & repo ops polish**
  - **Resolution:** Added Prettier (`.prettierrc`, `.prettierignore`, `format`/`format:check`), `.github/dependabot.yml` (weekly npm + GitHub Actions updates), and `scripts/check-bundle-size.mjs` (500 KiB per-file limit in `dist/`), all wired into `npm run check` and `.github/workflows/ci-deploy.yml`.
