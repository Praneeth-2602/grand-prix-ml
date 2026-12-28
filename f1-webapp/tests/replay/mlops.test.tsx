jest.mock('next/navigation', () => ({
  useSearchParams: jest.fn(() => new URLSearchParams()),
  useRouter: jest.fn(() => ({ replace: jest.fn() })),
}));

import { render, screen } from '@testing-library/react';
import MLOpsConsole from '../../app/mlops/page';

describe('MLOps Console', () => {
  it('renders the MLOps Console heading', () => {
    render(<MLOpsConsole />);
    screen.getByText('MLOps Console');
  });

  it('renders the live mode section', () => {
    render(<MLOpsConsole />);
    expect(screen.getAllByText(/Live mode/).length).toBeGreaterThanOrEqual(1);
  });

  it('renders the registry tab', () => {
    render(<MLOpsConsole />);
    expect(screen.getAllByText(/Registry/i).length).toBeGreaterThanOrEqual(1);
  });

  it('renders the drift timeline tab', () => {
    render(<MLOpsConsole />);
    expect(screen.getAllByText(/Drift/i).length).toBeGreaterThanOrEqual(1);
  });

  it('renders the performance tab', () => {
    render(<MLOpsConsole />);
    expect(screen.getAllByText(/Performance/i).length).toBeGreaterThanOrEqual(1);
  });

  it('renders the pipeline tab', () => {
    render(<MLOpsConsole />);
    expect(screen.getAllByText(/Pipeline/i).length).toBeGreaterThanOrEqual(1);
  });

  it('renders the system health tab', () => {
    render(<MLOpsConsole />);
    expect(screen.getAllByText(/System health/i).length).toBeGreaterThanOrEqual(1);
  });

  it('renders a link to the 2026 drift study', () => {
    render(<MLOpsConsole />);
    screen.getByText(/2026 Drift Study/);
  });

  it('shows fixture mode indicator', () => {
    render(<MLOpsConsole />);
    screen.getByText(/Fixture mode/);
  });
});
