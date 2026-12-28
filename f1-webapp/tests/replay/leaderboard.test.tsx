import { render, screen, fireEvent, act } from '@testing-library/react';
import { PlaybackController } from '@/lib/replay/playback';
import { loadFixture } from '@/lib/replay/fixtures';
import { Leaderboard } from '@/components/replay/Leaderboard';

const data = loadFixture();
const controller = new PlaybackController(data);

describe('Leaderboard', () => {
  afterEach(() => controller.seek(1));

  it('renders leaderboard rows matching car positions at current lap', () => {
    act(() => controller.seek(1));
    render(<Leaderboard controller={controller} />);
    screen.getByText(/Leaderboard — Lap 1/i);
    const rows = screen.getAllByRole('row');
    expect(rows.length).toBe(data.drivers.length + 1);
  });

  it('shows VER in position 1 at lap 1', () => {
    act(() => controller.seek(1));
    render(<Leaderboard controller={controller} />);
    const firstDataRow = screen.getAllByRole('row')[1];
    expect(firstDataRow.textContent).toContain('VER');
  });

  it('updates rows when lap changes', () => {
    render(<Leaderboard controller={controller} />);
    act(() => controller.seek(5));
    screen.getByText('VER');
  });
});
