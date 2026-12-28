import { render, screen } from '@testing-library/react';
import type { CarPosition } from '@/lib/replay/playback';
import { TrackMap } from '@/components/replay/TrackMap';

const cars: CarPosition[] = [
  { driverId: 'VER', position: 1, gap: 0, compound: 'SOFT', tyreAge: 1 },
  { driverId: 'NOR', position: 2, gap: 1.5, compound: 'SOFT', tyreAge: 5 },
  { driverId: 'LEC', position: 3, gap: 3.2, compound: 'SOFT', tyreAge: 8 },
];

describe('TrackMap', () => {
  it('renders a canvas element with car markers', () => {
    const { container } = render(<TrackMap cars={cars} />);
    expect(container.querySelector('canvas')).not.toBeNull();
  });

  it('renders without crashing with empty cars', () => {
    const { container } = render(<TrackMap cars={[]} />);
    expect(container.querySelector('canvas')).not.toBeNull();
  });
});
