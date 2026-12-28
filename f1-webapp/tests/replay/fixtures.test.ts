import { loadFixture } from '@/lib/replay/fixtures';

describe('fixtures', () => {
  it('loadFixture returns a RaceData with drivers, laps, events', () => {
    const data = loadFixture();
    expect(data.sessionKey).toBe(12345);
    expect(data.raceName).toBe('2024 Monaco Grand Prix');
    expect(data.drivers.length).toBeGreaterThan(0);
    expect(data.laps.length).toBeGreaterThan(0);
    expect(data.events.length).toBeGreaterThan(0);
    expect(data.tyrePredictions.length).toBeGreaterThan(0);
    expect(data.undercutProbabilities.length).toBeGreaterThan(0);
  });

  it('loadFixture is cached — returns the same object', () => {
    const first = loadFixture();
    const second = loadFixture();
    expect(first).toBe(second);
  });

  it('each lap has all drivers with position, gap, compound, tyreAge', () => {
    const data = loadFixture();
    data.laps.forEach((lap) => {
      data.drivers.forEach((d) => {
        const car = lap.drivers[d.id];
        expect(car).toBeDefined();
        expect(typeof car.position).toBe('number');
        expect(typeof car.gap).toBe('number');
        expect(['SOFT', 'MEDIUM', 'HARD', 'INTERMEDIATE', 'WET']).toContain(car.compound);
        expect(typeof car.tyreAge).toBe('number');
      });
    });
  });

  it('isFixtureMode returns true when no backend', () => {
    const { isFixtureMode } = require('@/lib/replay/fixtures');
    expect(isFixtureMode()).toBe(true);
  });
});
