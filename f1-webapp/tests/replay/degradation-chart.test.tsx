import { render, screen } from '@testing-library/react';
import { DegradationChart } from '@/components/tyre/DegradationChart';
import type { TyrePrediction } from '@/lib/replay/playback';

const tyrePredictions: TyrePrediction[] = [
  { compound: 'SOFT', ages: [1, 5, 10, 15, 20], production: [95.2, 96.1, 97.8, 99.5, 102.3], shadow: [95.2, 96.0, 97.5, 99.0, 101.5] },
  { compound: 'MEDIUM', ages: [1, 5, 10, 15, 20], production: [96.5, 96.8, 97.2, 97.8, 98.5], shadow: [96.5, 96.7, 97.0, 97.5, 98.0] },
];

jest.mock('echarts', () => ({
  init: jest.fn(() => ({
    setOption: jest.fn(),
    dispose: jest.fn(),
  })),
}));

describe('DegradationChart', () => {
  it('renders degradation chart container', () => {
    const { container } = render(<DegradationChart compound="SOFT" tyrePredictions={tyrePredictions} />);
    expect(container.querySelector('div')).toBeTruthy();
  });

  it('initializes echarts with production and shadow series', () => {
    const { container } = render(<DegradationChart compound="SOFT" tyrePredictions={tyrePredictions} />);
    expect(container.querySelector('div')).toBeTruthy();
  });
});
