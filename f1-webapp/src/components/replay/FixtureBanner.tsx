import type { ReactNode } from 'react';

/**
 * FixtureBanner is shown whenever the app runs in fixture mode (no live
 * backend connected). It explains that the data is recorded and links to
 * full mode when a stack is running.
 */
export function FixtureBanner(): ReactNode {
  return (
    <div
      role="status"
      aria-label="Fixture mode"
      style={{
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 8,
        padding: '8px 12px',
        background: '#f59e0b',
        color: '#fff',
        fontSize: 12,
        fontWeight: 600,
        letterSpacing: 0.4,
        textTransform: 'uppercase',
      }}
    >
      <span style={{ width: 8, height: 8, borderRadius: '50%', background: '#fff', animation: 'pulse 2s infinite' }}></span>
      Fixture mode — recorded 2024 Monaco data. Connect f1-platform for live mode.
    </div>
  );
}
