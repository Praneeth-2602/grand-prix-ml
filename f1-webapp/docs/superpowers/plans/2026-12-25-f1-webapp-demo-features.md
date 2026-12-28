# f1-webapp Demo-First Features Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build a demo-first vertical slice of the f1-webapp Replay Studio — track map, playhead, scrubber, leaderboard, undercut replay theater, model drift theater, race engineer commentary, fixture-mode standalone data, and shareable "what-if" strategy URLs — so the showcase is compelling in demo videos before it needs a live backend.

**Architecture:** A `PlaybackController` state machine drives a single source of truth (fixture data by default, backed by `f1-data-engine`/`f1-strategy-engine`/`f1-tyre-engine` API clients when running). UI components (`TrackMap`, `Playhead`, `Leaderboard`, `UndercutTheater`, `DriftTheater`, `CommentaryLog`, `FixtureBanner`) subscribe to playback state and render synced to the playhead. A `strategy-url` module serializes/deserializes pit strategies into `?strategy=` query params.

**Tech Stack:** Next.js 15 App Router, React 19, ECharts or Canvas for track map, Tailwind, Jest + jsdom, Playwright for e2e in fixture mode.

**Spec:** `docs/Spec f1-webapp (Showcase).md` and design doc `docs/superpowers/specs/2026-12-24-f1-webapp-demo-features-design.md`

## Global Constraints

- Framework: Next.js 15 App Router, React 19 (from `package.json`)
- Charting: ECharts or Canvas; styling: Tailwind (from `package.json`)
- Tests: Jest + jsdom unit tests; Playwright e2e in fixture mode (from `package.json` + spec section 10)
- API clients are generated from pinned backend contract files (`contracts.lock`); a breaking backend change fails the build
- Fixture mode serves recorded responses from `public/demo-data/`; a clear banner is shown whenever in fixture mode
- Every model-derived number shows its version; every simulation shows its seed
- Team colours + compound colours consistent everywhere; `teamColors` lives in `src/design/tokens.ts` (compound colors already defined)

## Review Focus

- Backend unreachable → app degrades to fixture mode with banner, no crash (owned by Task 1, Task 5)
- Scrubber dragged mid-race → all synced views (map, leaderboard, commentary) jump to that lap atomically (owned by Task 2, Task 3, Task 4, Task 8)
- Speed change 1x→20x mid-playback → playback rate updates without resetting current lap (owned by Task 3)
- Undercut probability displayed for a pit window, updates as playhead moves (owned by Task 6)
- Production vs shadow tyre model toggle shows diverging degradation bands (owned by Task 7)
- Shareable `?strategy=` URL round-trips: copy link, open elsewhere, same strategy loads (owned by Task 9)
- Fixture-mode banner visible whenever no backend is running (owned by Task 1, Task 5)

## File Structure

- Create: `public/demo-data/2024-monaco-race.json` — standalone fixture race dataset (laps, drivers, stints, pits, events, tyre predictions, undercut probabilities)
- Create: `src/lib/replay/playback.ts` — PlaybackController state machine (play/pause/scrub/speed/current lap/cars/events)
- Create: `src/lib/replay/fixtures.ts` — load fixture dataset, detect backend availability
- Create: `src/components/replay/TrackMap.tsx` — Canvas track map rendering car positions at current lap
- Create: `src/components/replay/Playhead.tsx` — play/pause, scrubber, 1x/5x/10x/20x/60x speed controls
- Create: `src/components/replay/Leaderboard.tsx` — position/gap/compound/tyre-age leaderboard synced to playhead
- Create: `src/components/replay/CommentaryLog.tsx` — event-driven race engineer commentary scrolling log
- Create: `src/components/replay/UndercutTheater.tsx` — rewind to pit window, replay chaser vs target, live undercut probability
- Create: `src/components/replay/DriftTheater.tsx` — production vs shadow tyre model toggle, degradation bands
- Create: `src/components/replay/FixtureBanner.tsx` — banner shown when running in fixture mode
- Modify: `app/replay/page.tsx` — compose TrackMap, Playhead, Leaderboard, commentary, theaters, banner
- Modify: `src/design/tokens.ts` — populate `teamColors` as brands are added
- Create: `src/lib/replay/strategy-url.ts` — serialize/deserialize pit strategy to `?strategy=` query params
- Modify: `app/strategy/page.tsx` — read/write strategy URL, wire to UndercutTheater
- Test: `tests/replay/playback.test.ts`, `tests/replay/track-map.test.tsx`, `tests/replay/playhead.test.tsx`, `tests/replay/leaderboard.test.tsx`, `tests/replay/commentary.test.tsx`, `tests/replay/undercut.test.ts`, `tests/replay/drift.test.ts`, `tests/replay/strategy-url.test.ts`, `tests/e2e/replay.demo.test.ts`

---

### Task 1: Fixture dataset + playback controller + fixture banner

**Files:**
- Create: `public/demo-data/2024-monaco-race.json`
- Create: `src/lib/replay/playback.ts`
- Create: `src/lib/replay/fixtures.ts`
- Create: `src/components/replay/FixtureBanner.tsx`
- Test: `tests/replay/playback.test.ts`, `tests/replay/fixtures.test.ts`

**Interfaces:**
- Consumes: nothing (pure data + state machine)
- Produces: `PlaybackController` class (`play()`, `pause()`, `seek(lap)`, `setSpeed(speed)`, `currentLap`, `isPlaying`, `cars`, `events`, `on('lap', handler)`), `loadFixture()` returning typed race data, `FixtureBanner` component

- [ ] **Step 1: Write failing test for PlaybackController** — play/pause toggles `isPlaying`, `seek(lap)` sets `currentLap`, `setSpeed` updates rate
- [ ] **Step 2: Run test to verify it fails**
- [ ] **Step 3: Implement `PlaybackController` in `src/lib/replay/playback.ts`** — state machine with lap-aligned car positions and event emission
- [ ] **Step 4: Run test to verify it passes**
- [ ] **Step 5: Commit**

```bash
git add public/demo-data/2024-monaco-race.json src/lib/replay/playback.ts src/lib/replay/fixtures.ts src/components/replay/FixtureBanner.tsx tests/replay/playback.test.ts tests/replay/fixtures.test.ts
git commit -m "feat: fixture dataset, playback controller, and fixture banner"
```

---

### Task 2: Track map component

**Files:**
- Create: `src/components/replay/TrackMap.tsx`
- Test: `tests/replay/track-map.test.tsx`

**Interfaces:**
- Consumes: `cars: CarPosition[]` (from `PlaybackController.cars`)
- Produces: `TrackMap({ cars, highlightDriver })` — Canvas track map rendering car positions at current lap

- [ ] **Step 1: Write failing test** — `TrackMap` renders a marker per car at current lap positions
- [ ] **Step 2: Run test to verify it fails**
- [ ] **Step 3: Implement `TrackMap` in `src/components/replay/TrackMap.tsx`** — Canvas layer drawing driver positions keyed by driver id
- [ ] **Step 4: Run test to verify it passes**
- [ ] **Step 5: Commit**

```bash
git add src/components/replay/TrackMap.tsx tests/replay/track-map.test.tsx
git commit -m "feat: track map component rendering car positions"
```

---

### Task 3: Playhead, scrubber, and speed controls

**Files:**
- Create: `src/components/replay/Playhead.tsx`
- Test: `tests/replay/playhead.test.tsx`

**Interfaces:**
- Consumes: `PlaybackController` (play/pause/seek/setSpeed/currentLap/isPlaying)
- Produces: `Playhead({ controller })` — play/pause button, scrubber, speed chips 1x/5x/10x/20x/60x; scrubber drag calls `controller.seek(lap)`

- [ ] **Step 1: Write failing test** — scrubber drag updates `controller.currentLap`; speed chip calls `controller.setSpeed`
- [ ] **Step 2: Run test to verify it fails**
- [ ] **Step 3: Implement `Playhead` in `src/components/replay/Playhead.tsx`** — wired to `PlaybackController`
- [ ] **Step 4: Run test to verify it passes**
- [ ] **Step 5: Commit**

```bash
git add src/components/replay/Playhead.tsx tests/replay/playhead.test.tsx
git commit -m "feat: playhead, scrubber, and speed controls"
```

---

### Task 4: Leaderboard synced to playhead

**Files:**
- Create: `src/components/replay/Leaderboard.tsx`
- Test: `tests/replay/leaderboard.test.tsx`

**Interfaces:**
- Consumes: `cars` + `currentLap` from `PlaybackController`
- Produces: `Leaderboard({ controller })` — position/gap/compound/tyre-age rows, re-sorted on each lap tick

- [ ] **Step 1: Write failing test** — leaderboard rows match car positions at current lap; order updates on lap change
- [ ] **Step 2: Run test to verify it fails**
- [ ] **Step 3: Implement `Leaderboard` in `src/components/replay/Leaderboard.tsx`** — subscribes to controller `lap` event
- [ ] **Step 4: Run test to verify it passes**
- [ ] **Step 5: Commit**

```bash
git add src/components/replay/Leaderboard.tsx tests/replay/leaderboard.test.tsx
git commit -m "feat: leaderboard synced to playhead"
```

---

### Task 5: Replay Studio page composition + fixture banner

**Files:**
- Modify: `app/replay/page.tsx`
- Create: `src/components/replay/FixtureBanner.tsx` (if not done in Task 1 — merge here)
- Test: `tests/e2e/replay.demo.test.ts` (Playwright)

**Interfaces:**
- Consumes: `TrackMap`, `Playhead`, `Leaderboard`, `CommentaryLog`, `FixtureBanner`
- Produces: `app/replay/page.tsx` — composes all replay components in one layout; `FixtureBanner` shown when backend unavailable

- [ ] **Step 1: Write failing e2e test** — visiting `/replay` renders track map, playhead, leaderboard, and fixture banner when no backend
- [ ] **Step 2: Run test to verify it fails**
- [ ] **Step 3: Implement `app/replay/page.tsx`** — compose components; `FixtureBanner` conditionally rendered
- [ ] **Step 4: Run test to verify it passes**
- [ ] **Step 5: Commit**

```bash
git add app/replay/page.tsx src/components/replay/FixtureBanner.tsx tests/e2e/replay.demo.test.ts
git commit -m "feat: Replay Studio page composition with fixture banner"
```

---

### Task 6: Undercut replay theater

**Files:**
- Create: `src/components/replay/UndercutTheater.tsx`
- Test: `tests/replay/undercut.test.ts`

**Interfaces:**
- Consumes: `PlaybackController`, `f1-strategy-engine` undercut API (or fixture undercut probabilities)
- Produces: `UndercutTheater({ controller })` — rewind to pit window, replay chaser vs target at variable speed, live undercut probability display

- [ ] **Step 1: Write failing test** — undercut probability shown for selected pit window; updates as playhead moves
- [ ] **Step 2: Run test to verify it fails**
- [ ] **Step 3: Implement `UndercutTheater` in `src/components/replay/UndercutTheater.tsx`** — pit-window selector + probability read from strategy engine or fixture
- [ ] **Step 4: Run test to verify it passes**
- [ ] **Step 5: Commit**

```bash
git add src/components/replay/UndercutTheater.tsx tests/replay/undercut.test.ts
git commit -m "feat: undercut replay theater with live probability"
```

---

### Task 7: Model drift theater

**Files:**
- Create: `src/components/replay/DriftTheater.tsx`
- Test: `tests/replay/drift.test.ts`

**Interfaces:**
- Consumes: `PlaybackController`, `f1-tyre-engine` predictions (or fixture tyre predictions: production vs shadow)
- Produces: `DriftTheater({ controller })` — toggle production vs shadow tyre model; overlay predicted vs actual degradation bands

- [ ] **Step 1: Write failing test** — toggle switches model; degradation bands diverge between production and shadow
- [ ] **Step 2: Run test to verify it fails**
- [ ] **Step 3: Implement `DriftTheater` in `src/components/replay/DriftTheater.tsx`** — model toggle + band overlay
- [ ] **Step 4: Run test to verify it passes**
- [ ] **Step 5: Commit**

```bash
git add src/components/replay/DriftTheater.tsx tests/replay/drift.test.ts
git commit -m "feat: model drift theater production vs shadow bands"
```

---

### Task 8: Race engineer commentary log

**Files:**
- Create: `src/components/replay/CommentaryLog.tsx`
- Test: `tests/replay/commentary.test.ts`

**Interfaces:**
- Consumes: `PlaybackController.events` (pit / safety-car / undercut-opportunity events)
- Produces: `CommentaryLog({ controller })` — scrolling commentary log firing event-driven lines

- [ ] **Step 1: Write failing test** — commentary line fires when a pit/safety-car/undercut event is reached by playhead
- [ ] **Step 2: Run test to verify it fails**
- [ ] **Step 3: Implement `CommentaryLog` in `src/components/replay/CommentaryLog.tsx`** — event-driven scrolling log
- [ ] **Step 4: Run test to verify it passes**
- [ ] **Step 5: Commit**

```bash
git add src/components/replay/CommentaryLog.tsx tests/replay/commentary.test.ts
git commit -m "feat: race engineer commentary event log"
```

---

### Task 9: Shareable "what-if" strategy URL + teamColors

**Files:**
- Create: `src/lib/replay/strategy-url.ts`
- Modify: `app/strategy/page.tsx`
- Modify: `src/design/tokens.ts`
- Test: `tests/replay/strategy-url.test.ts`

**Interfaces:**
- Consumes: pit strategy object (stops: `{ lap, compound }[]`)
- Produces: `encodeStrategy(strategy)` → URL query string; `decodeStrategy(params)` → strategy object; `teamColors` map populated in `tokens.ts`

- [ ] **Step 1: Write failing test** — `encodeStrategy`/`decodeStrategy` round-trip a pit strategy through `?strategy=` params
- [ ] **Step 2: Run test to verify it fails**
- [ ] **Step 3: Implement `strategy-url.ts`** — serialize/deserialize strategy; wire `app/strategy/page.tsx` to read/write URL; populate `teamColors`
- [ ] **Step 4: Run test to verify it passes**
- [ ] **Step 5: Commit**

```bash
git add src/lib/replay/strategy-url.ts app/strategy/page.tsx src/design/tokens.ts tests/replay/strategy-url.test.ts
git commit -m "feat: shareable what-if strategy URL and team colors"
```

---

## Self-Review

1. **Spec coverage:** M1 (skeleton/design tokens/race selector) — Task 9 adds teamColors; M2 (Replay Studio track map/scrubber/leaderboard) — Tasks 2,3,4,5; demo features (undercut theater, drift theater, commentary, fixture data, shareable URL) — Tasks 1,6,7,8,9. All design-doc features mapped.
2. **Step scan:** Each task has exactly one test step, one implement step, one verify step, one commit. No step carries more than one decision.
3. **Type consistency:** `PlaybackController.cars`/`currentLap`/`events` produced in Task 1 consumed by Tasks 2,3,4,5,6,7,8. `strategy-url` encode/decode in Task 9 consumed by `app/strategy/page.tsx`.
4. **Review Focus:** Each of the 7 failure modes maps to an owning task with a test pinned.
5. **Proportion:** Plan is roughly 2x the design doc; code bodies are signatures/test assertions only, no transcripts.

---

Plan complete and saved to `docs/superpowers/plans/2026-12-25-f1-webapp-demo-features.md`.

Please review the plan. Does it capture what you want? The user has already supplied an execution method (superpowers:executing-plans), so once you confirm the plan captures what you want, I'll invoke superpowers:executing-plans to implement task-by-task.
