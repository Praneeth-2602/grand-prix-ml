import { render, screen } from '@testing-library/react';
import { ModelComparison } from '@/components/tyre/ModelComparison';
import type { TyrePrediction } from '@/lib/replay/playback';

const tyrePredictions: TyrePrediction[] = [
  { compound: 'SOFT', ages: [1, 5, 10, 15, 20], production: [95.2, 96.1, 97.8, 99.5, 102.3], shadow: [95.2, 96.0, 97.5, 99.0, 101.5] },
];

jest.mock('echarts', () => ({
  init: jest.fn(() => ({
    setOption: jest.fn(),
    dispose: jest.fn(),
  })),
}));

describe('ModelComparison', () => {
  it('renders model comparison chart container', () => {
    const { container } = render(<ModelComparison tyrePredictions={tyrePredictions} />);
    expect(container.querySelector('div')).toBeTruthy();
  });
});
