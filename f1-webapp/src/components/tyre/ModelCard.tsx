interface ModelCardProps {
  modelVersion: string;
  metrics: Record<string, number>;
  sliceWeaknesses: string[];
  limitations: string[];
}

/**
 * ModelCard: panel showing model version, training data, metrics, slice
 * weaknesses and known limitations. Every model-derived number carries its
 * version.
 */
export function ModelCard({ modelVersion, metrics, sliceWeaknesses, limitations }: ModelCardProps) {
  return (
    <div style={{ background: '#111827', borderRadius: 8, padding: 16, color: '#fff', fontFamily: 'system-ui, sans-serif', fontSize: 13 }}>
      <h3 style={{ margin: 0, fontSize: 15, color: '#60a5fa' }}>Model Card</h3>
      <p style={{ fontSize: 12, color: '#9ca3af', margin: '6px 0 12px 0' }}>Version: {modelVersion}</p>

      <div style={{ fontSize: 12, color: '#9ca3af', marginBottom: 12 }}>
        <strong style={{ color: '#e5e7eb' }}>Metrics:</strong>
        {Object.entries(metrics).map(([key, value]) => (
          <div key={key} style={{ marginTop: 4, color: '#e5e7eb' }}>{key}: {value.toFixed(3)}</div>
        ))}
      </div>

      <div style={{ fontSize: 12, color: '#9ca3af', marginBottom: 12 }}>
        <strong style={{ color: '#e5e7eb' }}>Slice Weaknesses:</strong>
        <ul style={{ margin: '4px 0', paddingLeft: 16 }}>
          {sliceWeaknesses.map((w, i) => (
            <li key={i} style={{ color: '#e5e7eb', marginBottom: 2 }}>
              {w}
            </li>
          ))}
        </ul>
      </div>

      <div style={{ fontSize: 12, color: '#9ca3af' }}>
        <strong style={{ color: '#e5e7eb' }}>Limitations:</strong>
        <ul style={{ margin: '4px 0', paddingLeft: 16 }}>
          {limitations.map((l, i) => (
            <li key={i} style={{ color: '#e5e7eb', marginBottom: 2 }}>
              {l}
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
