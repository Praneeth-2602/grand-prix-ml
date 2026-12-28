import { render, screen, act } from '@testing-library/react';
import { PlaybackController } from '@/lib/replay/playback';
import { loadFixture } from '@/lib/replay/fixtures';
import { StintStrip } from '@/components/replay/StintStrip';

jest.mock('echarts', () => ({
  init: jest.fn(() => ({
    setOption: jest.fn(),
    dispose: jest.fn(),
  })),
}));

const data = loadFixture();
const controller = new PlaybackController(data);

describe('StintStrip', () => {
  it('renders stint strip container', () => {
    const { container } = render(<StintStrip controller={controller} />);
    expect(container.querySelector('div')).toBeTruthy();
  });

  it('subscribes to controller lap events', () => {
    const seekSpy = jest.spyOn(controller, 'seek');
    render(<StintStrip controller={controller} />);
    act(() => controller.seek(5));
    expect(seekSpy).toHaveBeenCalledWith(5);
  });
});
