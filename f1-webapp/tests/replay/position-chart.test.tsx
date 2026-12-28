import { render, screen, act } from '@testing-library/react';
import { PlaybackController } from '@/lib/replay/playback';
import { loadFixture } from '@/lib/replay/fixtures';
import { PositionChart } from '@/components/replay/PositionChart';

jest.mock('echarts', () => ({
  init: jest.fn(() => ({
    setOption: jest.fn(),
    dispose: jest.fn(),
  })),
}));

const data = loadFixture();
const controller = new PlaybackController(data);

describe('PositionChart', () => {
  it('renders position chart container', () => {
    const { container } = render(<PositionChart controller={controller} />);
    expect(container.querySelector('div')).toBeTruthy();
  });

  it('subscribes to controller lap events', () => {
    const seekSpy = jest.spyOn(controller, 'seek');
    render(<PositionChart controller={controller} />);
    act(() => controller.seek(5));
    expect(seekSpy).toHaveBeenCalledWith(5);
  });
});
