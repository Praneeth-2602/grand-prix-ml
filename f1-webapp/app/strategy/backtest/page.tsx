'use client';

import { useState } from 'react';
import { loadFixture } from '@/lib/replay/fixtures';

const fixture = loadFixture();

export default function BacktestPage() {
  const [selectedRace, setSelectedRace] = useState<string>(fixture.raceName);

  // Calibration: production vs shadow predictions per compound
  const calibration = fixture.tyrePredictions.map((tp) => {
    const mae =
      tp.production.reduce(
        (sum, p, i) => sum + Math.abs(p - (tp.shadow[i] || p)),
        0
      ) / tp.production.length;
    return {
      compound: tp.compound,
      mae: Number(mae.toFixed(3)),
      production: tp.production[tp.production.length - 1],
      shadow: tp.shadow[tp.shadow.length - 1],
    };
  });

  // Per-race error (fixture mode: single race)
  const perRaceError = [
    {
      race: fixture.raceName,
      circuit: fixture.circuit,
      mae: Number(
        (
          fixture.tyrePredictions.reduce(
            (sum, tp) =>
              sum +
              tp.production.reduce(
                (s, p, i) => s + Math.abs(p - (tp.shadow[i] || p)),
                0
              ) / tp.production.length,
            0
          ) / fixture.tyrePredictions.length
        ).toFixed(3)
      ),
      runs: fixture.laps.length,
    },
  ];

  return (
    <main style={{ padding: 24, background: '#0b0f19', color: '#fff', fontFamily: 'system-ui, sans-serif', minHeight: '100vh' }}>
      <h1>Strategy Backtest</h1>
      <p>Calibration plots and per-race error for strategy model validation.</p>

      <div style={{ marginTop: 24, display: 'flex', gap: 12, alignItems: 'center' }}>
        <label style={{ fontSize: 13, color: '#9ca3af' }}>Race</label>
        <select
          value={selectedRace}
          onChange={(e) => setSelectedRace(e.target.value)}
          style={{ padding: '6px 10px', borderRadius: 6, border: '1px solid #374151', background: '#1f2937', color: '#fff' }}
        >
          <option value={fixture.raceName}>{fixture.raceName}</option>
        </select>
      </div>

      <div style={{ marginTop: 24, background: '#111827', borderRadius: 8, padding: 16, border: '1px solid #374151' }}>
        <div style={{ fontWeight: 700, marginBottom: 12, color: '#60a5fa' }}>Calibration — Production vs Shadow</div>
        <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 12 }}>
          <thead>
            <tr style={{ textAlign: 'left', color: '#9ca3af', borderBottom: '1px solid #374151' }}>
              <th style={{ padding: '8px 4px' }}>Compound</th>
              <th style={{ padding: '8px 4px' }}>MAE (s)</th>
              <th style={{ padding: '8px 4px' }}>Production (final)</th>
              <th style={{ padding: '8px 4px' }}>Shadow (final)</th>
            </tr>
          </thead>
          <tbody>
            {calibration.map((c) => (
              <tr key={c.compound} style={{ borderBottom: '1px solid #374151', color: '#e5e7eb' }}>
                <td style={{ padding: '8px 4px' }}>{c.compound}</td>
                <td style={{ padding: '8px 4px', fontFamily: 'monospace' }}>{c.mae}</td>
                <td style={{ padding: '8px 4px', fontFamily: 'monospace' }}>{c.production.toFixed(1)}</td>
                <td style={{ padding: '8px 4px', fontFamily: 'monospace' }}>{c.shadow.toFixed(1)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div style={{ marginTop: 24, background: '#111827', borderRadius: 8, padding: 16, border: '1px solid #374151' }}>
        <div style={{ fontWeight: 700, marginBottom: 12, color: '#60a5fa' }}>Per-Race Error</div>
        <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 12 }}>
          <thead>
            <tr style={{ textAlign: 'left', color: '#9ca3af', borderBottom: '1px solid #374151' }}>
              <th style={{ padding: '8px 4px' }}>Race</th>
              <th style={{ padding: '8px 4px' }}>Circuit</th>
              <th style={{ padding: '8px 4px' }}>MAE (s)</th>
              <th style={{ padding: '8px 4px' }}>Laps</th>
            </tr>
          </thead>
          <tbody>
            {perRaceError.map((r) => (
              <tr key={r.race} style={{ borderBottom: '1px solid #374151', color: '#e5e7eb' }}>
                <td style={{ padding: '8px 4px' }}>{r.race}</td>
                <td style={{ padding: '8px 4px' }}>{r.circuit}</td>
                <td style={{ padding: '8px 4px', fontFamily: 'monospace' }}>{r.mae}</td>
                <td style={{ padding: '8px 4px', fontFamily: 'monospace' }}>{r.runs}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <div style={{ marginTop: 12, fontSize: 12, color: '#9ca3af' }}>
          Fixture mode: error computed from {fixture.tyrePredictions.length} compound predictions against shadow baseline.
        </div>
      </div>

      <div style={{ marginTop: 24 }}>
        <a href="/strategy" style={{ color: '#60a5fa', textDecoration: 'none', fontSize: 12 }}>
          ← Back to Strategy Lab
        </a>
      </div>
    </main>
  );
}
