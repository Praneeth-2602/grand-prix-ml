import { PlaybackController } from '@/lib/replay/playback';
import { loadFixture } from '@/lib/replay/fixtures';

const data = loadFixture();
const controller = new PlaybackController(data);

describe('PlaybackController', () => {
  it('starts at lap 1, not playing, speed 1', () => {
    expect(controller.currentLap).toBe(1);
    expect(controller.isPlaying).toBe(false);
    expect(controller.speed).toBe(1);
  });

  it('play() sets isPlaying true', () => {
    controller.play();
    expect(controller.isPlaying).toBe(true);
    controller.pause();
  });

  it('pause() sets isPlaying false', () => {
    controller.play();
    controller.pause();
    expect(controller.isPlaying).toBe(false);
  });

  it('seek() clamps and updates currentLap, notifying listeners', () => {
    const updates: number[] = [];
    controller.on('lap', (lap) => updates.push(lap));

    controller.seek(9);
    expect(controller.currentLap).toBe(9);
    expect(updates).toContain(9);

    controller.seek(0);
    expect(controller.currentLap).toBe(1);

    controller.seek(999);
    expect(controller.currentLap).toBe(data.laps.length);

    controller.off('lap', () => updates.push(0));
  });

  it('cars returns positions for the current lap, sorted by position', () => {
    controller.seek(1);
    const cars = controller.cars;
    expect(cars.length).toBe(data.drivers.length);
    expect(cars[0].driverId).toBe('VER');
    expect(cars[0].position).toBe(1);
    expect(cars[0].compound).toBe('SOFT');
    expect(cars[0].tyreAge).toBe(1);
  });

  it('cars reflects compound/tyreAge changes after a pit stop', () => {
    controller.seek(5);
    const ver = controller.cars.find((c) => c.driverId === 'VER');
    expect(ver?.compound).toBe('MEDIUM');
    expect(ver?.tyreAge).toBe(1);
  });

  it('events returns events occurring at the current lap', () => {
    controller.seek(5);
    expect(controller.events.length).toBeGreaterThan(0);
    expect(controller.events[0].type).toBe('pit');

    controller.seek(6);
    expect(controller.events.length).toBe(0);
  });

  it('setSpeed updates the speed', () => {
    controller.setSpeed(20);
    expect(controller.speed).toBe(20);
    controller.setSpeed(1);
  });

  it('advance() moves forward one lap by default', () => {
    controller.seek(3);
    controller.advance();
    expect(controller.currentLap).toBe(4);
  });

  it('snapshot() returns lap, timestamp, and cars for the current lap', () => {
    controller.seek(1);
    const snap = controller.snapshot();
    expect(snap.lap).toBe(1);
    expect(snap.timestamp).toBe(0);
    expect(snap.cars.length).toBe(data.drivers.length);
  });
});
