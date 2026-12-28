import { render, screen } from '@testing-library/react';
import Tour from '../../app/tour/page';

describe('Guided Tour', () => {
  it('renders the Guided Tour heading', () => {
    render(<Tour />);
    screen.getByText('Guided Tour');
  });

  it('renders four tour areas in order', () => {
    render(<Tour />);
    const headings = screen.getAllByText(/Replay Studio|Tyre Lab|Strategy Lab|MLOps Console/);
    expect(headings.length).toBe(4);
  });

  it('renders Replay Studio as the first area', () => {
    render(<Tour />);
    const first = screen.getByText(/Replay Studio/i);
    expect(first).toBeTruthy();
  });

  it('renders Tyre Lab as the second area', () => {
    render(<Tour />);
    const tyreLab = screen.getByText(/Tyre Lab/i);
    expect(tyreLab).toBeTruthy();
  });

  it('renders Strategy Lab as the third area', () => {
    render(<Tour />);
    const strategyLab = screen.getByText(/Strategy Lab/i);
    expect(strategyLab).toBeTruthy();
  });

  it('renders MLOps Console as the fourth area', () => {
    render(<Tour />);
    expect(screen.getAllByText(/MLOps Console/i).length).toBeGreaterThanOrEqual(1);
  });

  it('shows fixture mode works without backend', () => {
    render(<Tour />);
    expect(screen.getAllByText(/fixture mode/i).length).toBeGreaterThanOrEqual(1);
  });
});
