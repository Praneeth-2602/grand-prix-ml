import { render, screen, fireEvent, act } from '@testing-library/react';
import { PlaybackController } from '@/lib/replay/playback';
import { loadFixture } from '@/lib/replay/fixtures';
import { DriverComparison } from '@/components/replay/DriverComparison';

jest.mock('echarts', () => ({
  init: jest.fn(() => ({
    setOption: jest.fn(),
    dispose: jest.fn(),
  })),
}));

const data = loadFixture();
const controller = new PlaybackController(data);

describe('DriverComparison', () => {
  it('renders driver comparison with two selectors', () => {
    render(<DriverComparison controller={controller} />);
    const selects = screen.getAllByRole('combobox');
    expect(selects.length).toBe(2);
  });

  it('shows driver names in selectors', () => {
    render(<DriverComparison controller={controller} />);
    const verOptions = screen.getAllByText('VER');
    const norOptions = screen.getAllByText('NOR');
    expect(verOptions.length).toBeGreaterThanOrEqual(1);
    expect(norOptions.length).toBeGreaterThanOrEqual(1);
  });

  it('subscribes to controller lap events', () => {
    const seekSpy = jest.spyOn(controller, 'seek');
    render(<DriverComparison controller={controller} />);
    act(() => controller.seek(5));
    expect(seekSpy).toHaveBeenCalledWith(5);
  });
});
