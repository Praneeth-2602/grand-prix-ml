# f1-webapp (Showcase)

Repo 5 of 5 in the F1 system. The single web app that demonstrates all three engines and the MLOps layer.

## Purpose

Give people one place to see the whole system working: replay a race, explore tyre degradation, test pit strategies, and watch the models being monitored, retrained and promoted. The app contains no modelling or data logic — it renders what the engines and platform return, and makes their assumptions and versions visible.

## Layout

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

## Demo modes

- **Full mode:** connected to a running stack from `f1-platform`.
- **Fixture mode:** the BFF serves recorded responses from `public/demo-data/`; a banner is shown whenever the app runs in fixture mode.

## Milestones

1. **M1:** skeleton, design tokens, generated data client, race selector.
2. **M2:** Replay Studio: track map, scrubber, leaderboard.
3. **M3:** Replay charts and driver comparison, fixture mode.
4. **M4:** Tyre Lab with model card and stint overlay.
5. **M5:** Strategy Lab with comparisons, undercut and assumptions panel.
6. **M6:** MLOps Console, live mode, guided tour and public demo.

See `Spec f1-webapp (Showcase).md` at the repo root for the full spec.
