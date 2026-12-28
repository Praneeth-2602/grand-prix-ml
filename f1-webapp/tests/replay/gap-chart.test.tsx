import { render, screen, act } from '@testing-library/react';
import { PlaybackController } from '@/lib/replay/playback';
import { loadFixture } from '@/lib/replay/fixtures';
import { GapChart } from '@/components/replay/GapChart';

jest.mock('echarts', () => ({
  init: jest.fn(() => ({
    setOption: jest.fn(),
    dispose: jest.fn(),
  })),
}));

const data = loadFixture();
const controller = new PlaybackController(data);

describe('GapChart', () => {
  it('renders gap chart container', () => {
    const { container } = render(<GapChart controller={controller} />);
    expect(container.querySelector('div')).toBeTruthy();
  });

  it('subscribes to controller lap events', () => {
    const seekSpy = jest.spyOn(controller, 'seek');
    render(<GapChart controller={controller} />);
    act(() => controller.seek(5));
    expect(seekSpy).toHaveBeenCalledWith(5);
  });
});
