'use client';

export function StatCard({
  value,
  label,
  delta,
  trend,
}: {
  value: string | number;
  label: string;
  delta?: string;
  trend?: 'up' | 'down' | 'neutral';
}) {
  const trendColor =
    trend === 'up'
      ? 'text-emerald-400'
      : trend === 'down'
      ? 'text-red-400'
      : 'text-f1-muted';

  return (
    <div className="f1-stat">
      <div className="f1-stat-label">{label}</div>
      <div className="f1-stat-value font-mono">{value}</div>
      {delta && <div className={`text-xs font-medium mt-1 ${trendColor}`}>{delta}</div>}
    </div>
  );
}
