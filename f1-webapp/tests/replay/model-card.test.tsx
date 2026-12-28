import { render, screen } from '@testing-library/react';
import { ModelCard } from '@/components/tyre/ModelCard';

describe('ModelCard', () => {
  it('renders model card panel with version', () => {
    render(
      <ModelCard
        modelVersion="v1.0"
        metrics={{ mae: 0.5, rmse: 0.7, r2: 0.92 }}
        sliceWeaknesses={['High degradation on HARD compound']}
        limitations={['Trained on 2024 data only']}
      />,
    );
    screen.getByText('Model Card');
    screen.getByText(/v1\.0/);
    screen.getByText('mae: 0.500');
    screen.getByText(/High degradation on HARD compound/);
    screen.getByText(/Trained on 2024 data only/);
  });
});
