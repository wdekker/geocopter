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

- [ ] **1. Optimize audio assets & lazy-load aircraft loops** (`public/sounds/eagle.mp3`, `src/hooks/useAudio.ts`)
  - **Problem:** `public/sounds/eagle.mp3` is **26.3 MB** — over 95% of the entire deployed site size — and `useAudio.ts` (lines 22–31) eagerly creates and preloads all 9 audio files on initial mount, even for locked aircraft.
  - **Fix:** Re-encode `eagle.mp3` to a short, mono/low-bitrate loop (~100–200 KB) and lazy-load each aircraft's sound only when selected or when a flight starts. Consider converting `.wav` SFX to compressed `.ogg`/`.mp3` if total audio exceeds ~1 MB.
  - **Acceptance:** Total `public/sounds/` directory size is < 1 MB; initial page load downloads only essential UI sounds (or audio on first user gesture).

- [ ] **2. Code-split / lazy-load regional datasets** (`src/data/cities.ts`, `src/data/regions/*.ts`)
  - **Problem:** All 6 regional TypeScript files (~2.0 MB of raw coordinates/geometries) are statically imported into the main bundle even when the user only plays a single region.
  - **Fix:** Store lightweight region metadata (`id`, `name`, `center`, `zoom`, `bounds`, `proximityScale`) separately and dynamically `import()` the selected region's data on demand (loading all global regions only when `world` is selected).
  - **Acceptance:** Initial JS bundle size drops dramatically; Vite emits separate chunks per region.

- [ ] **3. Improve visibility & signal strength for large natural features** (`src/components/Map.tsx`, `src/utils/distance.ts`)
  - **Problem:** For large polygons/rivers (`area`/`line`), `Map.tsx` (lines 185–191) calculates `dist` only to the single centroid `(lat, lng)`. Players flying right over the edge of a huge desert, sea, or river can see `Weak` signal or not see the highlighted geometry until near the centroid.
  - **Fix:** Precompute a bounding box per feature and compute minimum distance to the polygon/polyline (or use centroid only as a fast path outside the padded bbox).
  - **Acceptance:** Approaching any part of a river/lake/desert yields accurate `Medium`/`Strong` signal and timely highlight visibility.

- [ ] **4. Audit `public/screenshot.png` deployment necessity** (`public/screenshot.png`)
  - **Problem:** `public/screenshot.png` (1.3 MB) is only referenced by `README.md` (`./public/screenshot.png`), yet Vite copies it into `dist/` and deploys it to `gh-pages`.
  - **Fix:** Check whether any external site links to `https://geocopter.dekker.dev/screenshot.png`. If not, move it to `docs/screenshot.png` and update the `README.md` image link (or compress it to WebP/optimized PNG).
  - **Acceptance:** `dist/` no longer ships unreferenced large images.

## P2 — Code Quality, Testing, i18n & Maintainability

- [ ] **1. Add unit tests with Vitest** (`package.json`, `src/utils/distance.test.ts`, `.github/workflows/ci-deploy.yml`)
  - **Scope:** Test `getDistanceInKm`, `getBearing`, `isPointInPolygon`, `isPointNearLineSegments` (flat and multi-line), `useHighScores` persistence/career score math, and target selection/filtering logic.
  - **Acceptance:** `npm test` runs in CI before deploy and verifies all core geospatial and scoring invariants.

- [ ] **2. Align `@types/react` and `@types/react-dom` with React 19** (`package.json`)
  - **Problem:** Runtime dependencies use `react@^19.2.0` and `react-dom@^19.2.0`, while devDependencies still pin `@types/react@^18.3.28` and `@types/react-dom@^18.3.7`.
  - **Fix:** Upgrade both type packages to `^19` and fix any surfaced type incompatibilities.
  - **Acceptance:** Major versions of React runtime and type definitions match; `npm run check` passes.

- [ ] **3. Complete localization & RTL support** (`src/i18n/translations.ts`, `src/components/StartScreen.tsx`, `src/contexts/LanguageContext.tsx`)
  - **Problems:**
    - 11 keys (`settings`, `backToMenu`, `targetTypes`, `cities`, `rivers`, `lakesAndSeas`, `mountains`, `islands`, `national_parks`, `canals`, `deserts`) remain in English across all 9 non-English locales.
    - `"Difficulty:"` in `StartScreen.tsx:308`, footer labels, region names (`cities.ts`), and aircraft names (`unlockables.ts`) are hardcoded in English.
    - Arabic (`ar`) does not set `document.documentElement.dir = 'rtl'` or `lang`.
    - `LanguageContext.tsx:58` uses `new RegExp('{' + paramKey + '}', 'g')`; prefer `String.prototype.replaceAll`.
  - **Fix:** Translate missing keys, add keys for difficulty/regions/aircraft, sync `document.documentElement.lang` and `dir` on language change.
  - **Acceptance:** All 10 locales are 100% localized and Arabic renders right-to-left cleanly.

- [ ] **4. Replace inline styles & DOM hover mutations with CSS Modules** (`src/components/*.tsx`, `src/index.css`)
  - **Problem:** Components use extensive inline `style={{ ... }}` objects, mutate `e.currentTarget.style` in `onMouseOver`/`onMouseOut`/`onMouseDown`/`onMouseUp`, embed `<style>` tags in `HUD.tsx` and `Helicopter.tsx`, and rely on `!important` overrides in `src/index.css`.
  - **Fix:** Move keyframes (`fadeInOut`, `hoverAnim`) into `src/index.css`, extract component styles into `*.module.css` files with real `:hover`, `:active`, and `:focus-visible` pseudo-classes, and remove `!important` hacks.
  - **Acceptance:** No inline `<style>` tags in TSX; hover/active states work via CSS and keyboard focus styles are preserved.

- [ ] **5. Dynamic map tile attribution & error fallback** (`src/components/Map.tsx`)
  - **Problem:** `TileLayer` always renders `&copy; OpenStreetMap contributors & CartoDB` even when Hardcore mode loads Esri ArcGIS World Imagery (`MAP_URL_HARDCORE`), and has no error handling if a tile server is unreachable.
  - **Fix:** Switch attribution dynamically based on `hardcoreMode` (Esri attribution for World Imagery, OSM attribution for standard tiles) and add an optional fallback/error notice on tile load failure.
  - **Acceptance:** Attribution accurately credits the active tile provider in both modes.

- [ ] **6. Decompose `Map.tsx` & modernize scripts** (`src/components/Map.tsx`, `generate_sounds.js`, `scripts/fetch_osm.mjs`)
  - **Fix:** Extract `useGameSession` (state machine, timer, score) and `useTargetTracking` (target assignment, distance/bearing/collision) out of `Map.tsx`. Move `generate_sounds.js` into `scripts/generate-sounds.mjs`. Improve `scripts/fetch_osm.mjs` with a proper repo `User-Agent`, retry/backoff on HTTP 429/5xx, and a `--dry-run` flag.
  - **Acceptance:** `Map.tsx` becomes a concise orchestration component; scripts live consistently under `scripts/`.

## P3 — Proactive UX, Gameplay & CI/Ops Suggestions

- [ ] **1. Accessibility (a11y)**
  - Add `Escape` key shortcut to pause/quit to menu, proper `<label htmlFor>` / `aria-label` on selects and icon-only aircraft buttons, `aria-live="polite"` for target updates and `foundCity` announcements, non-color indicators (bars/icons) alongside `Weak`/`Medium`/`Strong` signal colors, and `@media (prefers-reduced-motion: reduce)` handling for `pulse` and `hoverAnim`.

- [ ] **2. Gameplay & player-experience polish**
  - **Pause / resume** (manual button + auto-pause on `document.visibilitychange` when switching tabs).
  - **Audio mute & volume toggle** persisted in `localStorage`.
  - **Aircraft unlock celebration** on `GameOverScreen` when career score crosses a new threshold.
  - **Round summary** showing found targets count and briefly revealing the last missed target on the map when time runs out.
  - **Persist `activeRegion` and `activeAircraft`** in `localStorage` so returning players resume with their preferred setup.
  - **Skip target** option with a small time penalty for players who get stuck.

- [ ] **3. Mobile & PWA polish**
  - Use `100dvh` (with `100vh` fallback) in `src/index.css` to avoid iOS Safari address-bar clipping.
  - Guard Fullscreen API calls cleanly with feature detection so browsers without support (e.g., iPhone Safari) don't log console noise.
  - Add a Web App Manifest and service worker for installability and cached UI shell.

- [ ] **4. CI/CD & repo ops polish**
  - Add **Prettier** (or formatting check) to `package.json` and `.github/workflows/ci-deploy.yml`.
  - Add `.github/dependabot.yml` for automated npm and GitHub Actions updates.
  - Add a **CI bundle/asset size budget check** failing the build if any single file in `dist/` exceeds a threshold (e.g., 500 KB) so oversized assets like the 26.3 MB MP3 cannot slip in again.
