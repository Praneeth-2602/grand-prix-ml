# Design: f1-webapp demo-first features (shareable links second)

**Date:** 2026-12-24
**Repo:** `f1-webapp` (Repo 5 / Showcase)
**Spec:** `docs/Spec f1-webapp (Showcase).md`

## Intent and why

The f1-webapp is currently a scaffold: 0 commits, stub area pages (`/replay`, `/tyre`, `/strategy`, `/mlops`, `/tour` each return a heading + one line), empty `public/demo-data/`, and an empty `teamColors` map. It consumes four backends (`f1-data-engine`, `f1-tyre-engine`, `f1-strategy-engine`, `f1-platform`) through generated API clients, but none of the four product areas are implemented.

Priority: **demo first, then shareable links**. The showcase must be compelling in a demo video / for recruiters before it needs to be shareable by URL. Demo-mode features that work standalone (fixture mode, banner shown) come first; shareable "what-if" strategy URLs come after.

## Goals

- Working Replay Studio (track map, playhead, scrubber, leaderboard synced to one time cursor) — spec M2
- Undercut replay theater: rewind to any pit window, replay chaser/target at 1x/10x/60x with live undercut probability
- Model drift theater: toggle production vs shadow tyre model mid-replay, watch prediction bands diverge
- Race engineer commentary mode: simulated commentary firing on race events (pit, SC, undercut opportunity) for demo videos
- Shareable "what-if" strategy URL: save a pit strategy as a link anyone can open and simulate against
- Standalone fixture-mode demo: everything above works without any backend running, with a clear fixture-mode banner

## Non-goals

- Full M6 MLOps Console live mode (needs `f1-platform` running; deferred)
- User accounts, auth, persistence beyond URL-saved scenarios
- Real-time official F1 data (out of scope per spec)

## Anti-goals

- Building anything that requires a live backend to demonstrate
- Over-building Replay Studio charts before the track map + scrubber feel good

## Constraints

- Next.js 15 App Router, React 19, ECharts, Tailwind (per existing `package.json`)
- API clients generated from pinned backend contract files (`contracts.lock`); a breaking backend change fails the build
- Fixture mode serves recorded responses from `public/demo-data/`; banner shown whenever in fixture mode
- Team colours + compound colours consistent everywhere; every model-derived number shows its version

## Approaches considered

**A) Build M2–M6 in spec order, all at once.** Replay Studio → charts → Tyre Lab → Strategy Lab → MLOps Console.  
Trade-off: slowest path to a demo; M5/M6 need backends that may not be running. Rejected.

**B) Demo-first vertical slice: Replay Studio + undercut theater + commentary + fixture data, then shareable URLs.**  
Trade-off: leaves Tyre Lab / Strategy Lab / MLOps Console as stubs for now, but gives a recordable demo fastest. Selected.

**C) Shareable URLs first, demo features after.**  
Trade-off: nothing worth sharing until the demo works. Rejected.

## Decided approach (B)

Build a demo-first vertical slice in `app/replay/`:
1. Track map + playhead + scrubber (1x/5x/20x speeds), leaderboard synced to playhead — from `f1-data-engine` gold data, or fixture data when offline.
2. Undercut replay theater: pick a pit window, replay chaser vs target at variable speed, show undercut probability from `f1-strategy-engine` (or fixture).
3. Model drift theater: toggle production vs shadow tyre model, overlay predicted vs actual degradation bands from `f1-tyre-engine` (or fixture).
4. Race engineer commentary: event-driven commentary lines (pit / safety-car / undercut opportunity) rendered as a scrolling log.
5. Fixture-mode dataset under `public/demo-data/` so the whole slice runs standalone with a banner.

Then, once the demo slice is solid:
6. Shareable "what-if" strategy URL: serialize a pit strategy into `?strategy=` query params, read it back into the Strategy Lab simulator.

## What's left to the builder

- Choose fixture dataset shape (one race: laps, stints, pits, weather, events) and write it to `public/demo-data/`
- Implement track map component (Canvas/WebGL) with car positions by lap
- Implement playhead + scrubber + speed controls
- Wire commentary event log
- Implement undercut probability display (backend or fixture)
- Implement model-drift toggle + band overlay
- Add `?strategy=` parsing + strategy serialization
- Update `src/design/tokens.ts` `teamColors` as brands are added
- Add tests (jest unit + playwright e2e in fixture mode) per spec section 10

## Approval

This design covers the demo-first features and the shareable-links follow-up. If you approve, the next step is `superpowers:writing-plans` to break it into tasks, then `superpowers:executing-plans` to implement. Say what's wrong or missing, or confirm to proceed.
