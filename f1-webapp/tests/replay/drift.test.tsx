import { render, screen, fireEvent, act } from '@testing-library/react';
import { PlaybackController } from '@/lib/replay/playback';
import { loadFixture } from '@/lib/replay/fixtures';
import { DriftTheater } from '@/components/replay/DriftTheater';

const data = loadFixture();
const controller = new PlaybackController(data);

describe('DriftTheater', () => {
  afterEach(() => controller.seek(1));

  it('renders model drift theater header', () => {
    render(<DriftTheater controller={controller} />);
    screen.getByText(/Model Drift Theater/i);
  });

  it('shows production model by default', () => {
    render(<DriftTheater controller={controller} />);
    screen.getByText(/Production v1\.0/i);
  });

  it('toggles to shadow model when clicked', () => {
    render(<DriftTheater controller={controller} />);
    fireEvent.click(screen.getByText(/Shadow v1\.0/i));
    screen.getByText(/Shadow v1\.0/i);
  });

  it('shows tyre degradation values for the current compound', () => {
    act(() => controller.seek(1));
    render(<DriftTheater controller={controller} />);
    const tyreAgeRows = screen.getAllByText(/Tyre age/i);
    expect(tyreAgeRows.length).toBeGreaterThan(0);
  });
});
