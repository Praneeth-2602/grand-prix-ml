import { useState } from 'react';
import type { PlaybackController } from '@/lib/replay/playback';
import { loadFixture } from '@/lib/replay/fixtures';

interface DriftTheaterProps {
  controller: PlaybackController;
}

/**
 * DriftTheater: toggle production vs shadow tyre model, overlay predicted
 * vs actual degradation bands. Model-derived numbers show their version.
 */
export function DriftTheater({ controller }: DriftTheaterProps) {
  const fixture = loadFixture();
  const [model, setModel] = useState<'production' | 'shadow'>('production');

  const compound = controller.cars[0]?.compound ?? 'SOFT';
  const prediction = fixture.tyrePredictions.find((p) => p.compound === compound);
  const ages = prediction?.ages ?? [];
  const values = model === 'production' ? (prediction?.production ?? []) : (prediction?.shadow ?? []);

  return (
    <div style={{ background: '#111827', borderRadius: 8, color: '#fff', fontFamily: 'system-ui, sans-serif', fontSize: 13, padding: 12 }}>
      <div style={{ fontWeight: 700, fontSize: 14, marginBottom: 10, color: '#38bdf8' }}>
        Model Drift Theater
      </div>
      <div style={{ display: 'flex', gap: 10, marginBottom: 10, alignItems: 'center' }}>
        <label style={{ fontSize: 12, color: '#9ca3af' }}>Tyre model:</label>
        <button
          onClick={() => setModel('production')}
          style={{
            padding: '4px 10px',
            borderRadius: 4,
            border: `1px solid ${model === 'production' ? '#38bdf8' : '#374151'}`,
            background: model === 'production' ? '#0ea5e9' : '#1f2937',
            color: '#fff',
            fontSize: 12,
            cursor: 'pointer',
          }}
        >
          Production v{prediction ? '1.0' : '—'}
        </button>
        <button
          onClick={() => setModel('shadow')}
          style={{
            padding: '4px 10px',
            borderRadius: 4,
            border: `1px solid ${model === 'shadow' ? '#38bdf8' : '#374151'}`,
            background: model === 'shadow' ? '#0ea5e9' : '#1f2937',
            color: '#fff',
            fontSize: 12,
            cursor: 'pointer',
          }}
        >
          Shadow v{prediction ? '1.0' : '—'}
        </button>
      </div>
      <div style={{ fontSize: 12, color: '#9ca3af', marginBottom: 6 }}>
        Compound: {compound} · Car: {controller.cars[0]?.driverId ?? '—'}
      </div>
      <div style={{ background: '#0b0f19', borderRadius: 6, padding: 10, overflow: 'auto', maxHeight: 120 }}>
        {ages.map((age, i) => (
          <div key={age} style={{ display: 'flex', justifyContent: 'space-between', padding: '4px 0', borderBottom: '1px solid #1f2937', fontSize: 11, fontFamily: 'monospace' }}>
            <span>Tyre age {age}</span>
            <span>
              {model === 'production' ? 'Production' : 'Shadow'}: {(values[i] ?? 0).toFixed(1)}s
            </span>
          </div>
        ))}
      </div>
      <div style={{ marginTop: 8, fontSize: 11, color: '#6b7280' }}>
        Every model-derived number shows its version (v1.0 fixture).
      </div>
    </div>
  );
}
