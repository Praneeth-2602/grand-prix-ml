import { render, screen } from '@testing-library/react';
import { PlaybackController } from '@/lib/replay/playback';
import { loadFixture } from '@/lib/replay/fixtures';
import { CommentaryLog } from '@/components/replay/CommentaryLog';

const data = loadFixture();
const controller = new PlaybackController(data);

describe('CommentaryLog', () => {
  afterEach(() => controller.seek(1));

  it('renders without events initially', () => {
    controller.seek(1);
    render(<CommentaryLog controller={controller} />);
    screen.getByText(/Waiting for race events/i);
  });

  it('shows a pit-stop commentary line when playhead reaches a pit lap', () => {
    controller.seek(5);
    render(<CommentaryLog controller={controller} />);
    screen.getByText(/Pit stop/i);
    screen.getByText(/Verstappen/i);
  });

  it('shows a safety-car commentary line', () => {
    controller.seek(12);
    render(<CommentaryLog controller={controller} />);
    screen.getByText(/Safety car/i);
  });

  it('shows an undercut-opportunity commentary line', () => {
    controller.seek(9);
    render(<CommentaryLog controller={controller} />);
    screen.getByText(/Undercut/i);
  });
});
