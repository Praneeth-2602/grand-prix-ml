import { render, screen, fireEvent, act } from '@testing-library/react';
import { PlaybackController } from '@/lib/replay/playback';
import { loadFixture } from '@/lib/replay/fixtures';
import { Playhead } from '@/components/replay/Playhead';

const data = loadFixture();
const controller = new PlaybackController(data);

describe('Playhead', () => {
  afterEach(() => {
    controller.pause();
    controller.seek(1);
    controller.setSpeed(1);
  });

  it('renders play button, scrubber, and speed chips', () => {
    render(<Playhead controller={controller} totalLaps={data.laps.length} />);
    screen.getByRole('button', { name: /Play/i });
    screen.getByText(/Lap 1/i);
    screen.getByRole('button', { name: /1x/i });
    screen.getByRole('button', { name: /20x/i });
    screen.getByRole('button', { name: /60x/i });
  });

  it('clicking Play calls controller.play()', () => {
    const playSpy = jest.spyOn(controller, 'play');
    render(<Playhead controller={controller} totalLaps={data.laps.length} />);
    fireEvent.click(screen.getByRole('button', { name: /Play/i }));
    expect(playSpy).toHaveBeenCalled();
    expect(controller.isPlaying).toBe(true);
  });

  it('clicking Pause calls controller.pause()', () => {
    controller.play();
    render(<Playhead controller={controller} totalLaps={data.laps.length} />);
    const pauseSpy = jest.spyOn(controller, 'pause');
    fireEvent.click(screen.getByRole('button', { name: /Pause/i }));
    expect(pauseSpy).toHaveBeenCalled();
    expect(controller.isPlaying).toBe(false);
  });

  it('changing scrubber calls controller.seek(lap)', () => {
    const seekSpy = jest.spyOn(controller, 'seek');
    render(<Playhead controller={controller} totalLaps={data.laps.length} />);
    const scrubber = screen.getByRole('slider') as HTMLInputElement;
    act(() => {
      fireEvent.change(scrubber, { target: { value: '9' } });
    });
    expect(seekSpy).toHaveBeenCalledWith(9);
    expect(controller.currentLap).toBe(9);
  });

  it('clicking a speed chip calls controller.setSpeed(speed)', () => {
    const setSpeedSpy = jest.spyOn(controller, 'setSpeed');
    render(<Playhead controller={controller} totalLaps={data.laps.length} />);
    fireEvent.click(screen.getByRole('button', { name: /20x/i }));
    expect(setSpeedSpy).toHaveBeenCalledWith(20);
    expect(controller.speed).toBe(20);
  });
});
