# Spec: f1-webapp (Showcase)

*Repo 5 of 5 in the F1 system. The single web app that demonstrates all three engines and the MLOps layer.*

## 1. Purpose

Give people one place to see the whole system working: replay a race, explore tyre degradation, test pit strategies, and watch the models being monitored, retrained and promoted. The app contains no modelling or data logic. It renders what the engines and the platform return, and makes their assumptions and versions visible.

## 2. Scope

**In scope**

- Four product areas: Replay Studio, Tyre Lab, Strategy Lab, MLOps Console.
- A shared time cursor, driver and team styling, and race selector across areas.
- Typed API clients generated from each backend’s OpenAPI contract.
- A thin server layer (Next.js route handlers) that proxies and aggregates backend calls.
- A guided demo mode that walks a visitor through the system end to end.

**Out of scope**

- Modelling, simulation, data processing and monitoring logic.
- User accounts and persistence beyond saved scenarios in the URL (v1).
- Real-time official F1 data. The live view is driven by the platform’s replay.

## 3. Interfaces

### 3.1 Consumed

| Backend | Used by | Contract |
| --- | --- | --- |
| `f1-data-engine` API | Replay Studio, shared selectors | `contracts/openapi.json` in that repo |
| `f1-tyre-engine` API | Tyre Lab, overlays in Replay Studio | `contracts/openapi.json` in that repo |
| `f1-strategy-engine` API | Strategy Lab | `contracts/openapi.json` in that repo |
| `f1-platform` API (REST plus SSE or WebSocket) | MLOps Console, live mode | `contracts/openapi.json` in that repo |

Clients are generated at build time from the pinned contract files, so a breaking backend change fails the webapp build instead of failing at runtime. Contract versions are listed in `contracts.lock`.

### 3.2 Provided

- A deployable web application image and a static demo build (see section 9).

## 4. Architecture

- **Framework:** Next.js with TypeScript and the App Router.
- **Server layer:** route handlers act as a backend for the frontend. They hide service URLs, add caching and timeouts, merge responses (for example laps plus tyre predictions) and translate errors into one format.
- **State:** URL-driven state for race, driver and lap selection and scenarios (shareable links). Client state with a small store for the playhead and playback.
- **Data fetching:** TanStack Query with chunked and prefetched time series.
- **Rendering:** Canvas (or WebGL) for the track map and replay, ECharts or D3 for charts, shared colour tokens for teams and compounds.
- **Styling:** Tailwind with design tokens, dark mode by default, responsive down to tablet.

## 5. Product areas

### 5.1 Replay Studio (data engine)

- Race and season selector with a data quality badge.
- Animated track map, play, pause and 1x, 5x, 20x speeds, and a scrubber marked with laps, pit windows and safety car periods.
- Live leaderboard synced to the playhead: position, gap, compound and tyre age.
- Charts: gap to a chosen reference driver, position by lap, stint strip with compounds, lap time scatter.
- Driver comparison: pick two drivers and laps, overlay speed, throttle and brake by distance with a delta trace and a mini-sector map.
- All views share one time cursor, so scrubbing anywhere updates everything.

### 5.2 Tyre Lab (tyre engine)

- Degradation explorer: choose circuit, compound and conditions, then see the predicted curve with an uncertainty band and observed laps as dots.
- Stint overlay on the lap time chart showing expected versus actual pace, so over and under performance is visible.
- Model card panel with version, training data, metrics, slice weaknesses and known limitations.
- Compare models (for example baseline versus production) on the same chart.

### 5.3 Strategy Lab (strategy engine)

- Pick a race, driver and starting lap. The app loads the race state from the data engine.
- Timeline where the user drags pit markers and chooses compounds.
- Results: finishing position distribution, expected position, podium and points probability, comparison against the real strategy.
- Side by side comparison of several strategies with overlaid distributions, plus a breakdown of time gained or lost (tyre, traffic, pit loss, safety car).
- Undercut widget for a pair of cars with probability and drivers of the result.
- Assumptions panel always visible: safety car rate, pit loss, overtaking model, seed and all versions. Long searches show job progress.
- Backtest page: calibration plots and per-race error from stored runs.

### 5.4 MLOps Console (platform)

- **Live mode:** start a replay at a chosen speed. Show expected versus actual lap times, current degradation estimate, strategy recommendation and event log, each tagged with the model version.
- **Registry view:** model versions, stages, metrics, dataset versions, and who or what promoted them.
- **Drift timeline:** across races, with the point where alerts fired and the feature level detail.
- **Performance chart:** rolling error for the production model versus shadow and canary candidates.
- **Pipeline view:** latest retraining runs, gate results and audit trail, with guarded promote and rollback actions (disabled in public demo mode).
- **System health:** consumer lag, latency and error rates.
- **2026 drift study page:** the report with interactive charts.

### 5.5 Guided tour

A short scripted path across the four areas that explains how data becomes a model, a decision and a monitored service. It is the entry point for recruiters and demo videos.

## 6. UX and design requirements

- Team colours and compound colours are consistent everywhere.
- Every number from a model shows its version, and every simulation shows its seed.
- Uncertainty is always visible (bands, intervals, distributions), never hidden behind a single number.
- Missing data is shown as missing, with an explanation, never interpolated silently.
- Loading, empty and error states are designed for every panel. Backend failures degrade one panel, not the whole page.
- Accessibility: keyboard controls for playback, colour-blind safe palettes for compounds, sufficient contrast, and reduced motion mode.

## 7. Performance requirements

- Replay stays at 60 fps with 20 cars on a mid-range laptop.
- Initial session view in under 3 seconds with warm backend caches.
- Chunked time series with prefetch ahead of the playhead, and downsampling for charts only at display time.
- Bundle budgets set in CI, and heavy chart code loaded lazily per area.

## 8. Repository layout

```
f1-webapp/
  app/                     # Next.js routes: /replay, /tyre, /strategy, /mlops, /tour
    api/                   # route handlers (BFF)
  src/
    clients/               # generated from contracts (do not edit)
    components/            # track map, charts, leaderboard, timeline, panels
    features/              # replay/, tyre/, strategy/, mlops/
    state/                 # playhead, selections, scenarios
    design/                # tokens, team and compound colours
  contracts.lock           # pinned backend contract versions
  scripts/gen-clients.ts
  tests/                   # unit, component, e2e
  public/demo-data/        # small recorded fixtures for demo mode
  Dockerfile
  package.json
```

## 9. Demo modes

- **Full mode:** connected to a running stack from `f1-platform`.
- **Fixture mode:** the BFF serves recorded responses from `public/demo-data/` (one or two races, precomputed tyre curves, strategy results and a monitoring timeline). This lets anyone try the app and lets you host a public demo cheaply without running Kafka and models.
- The app shows a clear banner whenever it is in fixture mode.

## 10. Testing and CI

- Unit tests for state, time alignment and formatting.
- Component tests for charts, timeline and leaderboard with fixtures.
- Playwright end-to-end tests in fixture mode: load a race, play, scrub, compare drivers, run a strategy, open the console.
- Contract check: generated clients must match the pinned contract versions, and CI fails on drift.
- Visual regression for the track map and key charts.
- Lighthouse and bundle size checks, plus accessibility checks (axe).
- GitHub Actions: lint, types, tests, build image, deploy the fixture-mode demo, and publish on tags.

## 11. Milestones

1. **M1:** skeleton, design tokens, generated data client, race selector.
2. **M2:** Replay Studio: track map, scrubber, leaderboard.
3. **M3:** Replay charts and driver comparison, fixture mode.
4. **M4:** Tyre Lab with model card and stint overlay.
5. **M5:** Strategy Lab with comparisons, undercut and assumptions panel.
6. **M6:** MLOps Console, live mode, guided tour and public demo.

The first three milestones need only `f1-data-engine`, and each later area unlocks as its engine matures. This matches the build order of the backends.

## 12. Acceptance criteria

- A visitor can complete the guided tour in fixture mode without any backend running.
- In full mode, every area works against live backends and shows model and simulator versions on every model-derived number.
- Replay meets the frame rate and load targets.
- A breaking change in any backend contract fails the webapp build.
- Killing one backend degrades only its panels, with clear messages.

## 13. Risks

- **Frontend scope creep.** Four product areas is a lot. Build in milestone order and ship Replay Studio first, since it is useful on its own.
- **Canvas performance** with many cars and overlays. Profile early and keep the render loop separate from React state.
- **Backend not ready** when the UI needs it. Fixture mode and generated mocks from the contracts allow parallel work.
- **Misleading precision.** Model outputs can look authoritative. The design rules in section 6 (versions, seeds, uncertainty always visible) exist to prevent this.
- **Public hosting cost.** Host the fixture-mode build publicly and run the full stack only locally or for recorded demos.
