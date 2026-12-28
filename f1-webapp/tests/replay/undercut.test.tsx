import { render, screen, fireEvent, act } from '@testing-library/react';
import { PlaybackController } from '@/lib/replay/playback';
import { loadFixture } from '@/lib/replay/fixtures';
import { UndercutTheater } from '@/components/replay/UndercutTheater';

const data = loadFixture();
const controller = new PlaybackController(data);

describe('UndercutTheater', () => {
  afterEach(() => controller.seek(1));

  it('renders undercut theater header', () => {
    render(<UndercutTheater controller={controller} />);
    screen.getByText(/Undercut Theater/i);
  });

  it('shows no undercut window when none at current lap', () => {
    act(() => controller.seek(6));
    render(<UndercutTheater controller={controller} />);
    screen.getByText(/No undercut window at this lap/i);
  });

  it('shows undercut probability when playhead reaches an undercut lap', () => {
    act(() => controller.seek(8));
    render(<UndercutTheater controller={controller} />);
    screen.getByText(/Undercut probability/i);
    const percentElements = screen.getAllByText(/68%/i);
    expect(percentElements.length).toBeGreaterThanOrEqual(1);
  });

  it('shows chaser vs target for the active window', () => {
    act(() => controller.seek(8));
    render(<UndercutTheater controller={controller} />);
    screen.getByText(/VER vs NOR/i);
  });
});
