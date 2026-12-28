jest.mock('next/navigation', () => ({
  useSearchParams: jest.fn(() => new URLSearchParams()),
  useRouter: jest.fn(() => ({ replace: jest.fn() })),
}));

import { render, screen } from '@testing-library/react';
import StrategyLab from '../../app/strategy/page';

describe('Strategy Lab', () => {
  it('renders the Strategy Lab heading', () => {
    render(<StrategyLab />);
    screen.getByText('Strategy Lab');
  });

  it('renders the assumptions panel with safety car rate, pit loss, overtaking model, seed, and versions', () => {
    render(<StrategyLab />);
    screen.getByText('Assumptions (fixture mode)');
    screen.getByText('Safety car rate');
    screen.getByText('Pit loss');
    screen.getByText('Overtaking model');
    screen.getByText('Seed');
    screen.getByText('Data engine');
    screen.getByText('Strategy engine');
  });

  it('renders the undercut widget with chaser and target selectors', () => {
    render(<StrategyLab />);
    screen.getByText('Undercut Widget');
    expect(screen.getAllByText(/VER/).length).toBeGreaterThanOrEqual(2);
    expect(screen.getAllByText(/NOR/).length).toBeGreaterThanOrEqual(2);
  });

  it('displays undercut probability for VER vs NOR', () => {
    render(<StrategyLab />);
    screen.getByText(/68%/);
  });

  it('renders the strategy comparison section', () => {
    render(<StrategyLab />);
    screen.getByText('Strategy Comparison');
    screen.getByText('Current strategy');
    screen.getByText('Comparison strategy');
  });

  it('renders the shareable strategy URL input', () => {
    render(<StrategyLab />);
    screen.getByText('Shareable strategy URL');
  });

  it('renders a link to the backtest page', () => {
    render(<StrategyLab />);
    screen.getByText(/Backtest page/);
  });
});
