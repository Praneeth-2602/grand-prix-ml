import type { RaceData } from './playback';

import fixtureData from '../../../public/demo-data/2024-monaco-race.json';

let cached: RaceData | null = null;

/** Load the standalone demo dataset (cached after first read). */
export function loadFixture(): RaceData {
  if (cached) return cached;
  cached = fixtureData as RaceData;
  return fixtureData as RaceData;
}

/** True while no live backend is connected — the app shows the fixture banner. */
export function isFixtureMode(): boolean {
  return (process.env.NEXT_PUBLIC_FIXTURE_MODE ?? 'true') === 'true';
}
