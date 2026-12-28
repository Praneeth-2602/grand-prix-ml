'use client';

type Variant = 'live' | 'fixtures' | 'danger' | 'neutral' | 'success';

export function Badge({
  variant = 'neutral',
  children,
}: {
  variant?: Variant;
  children: React.ReactNode;
}) {
  const classes = {
    live: 'f1-badge-live',
    fixtures: 'f1-badge-fixtures',
    danger: 'f1-badge-danger',
    neutral: 'f1-badge border-f1-border text-f1-muted bg-f1-surface',
    success: 'f1-badge border-emerald-700/70 text-emerald-400 bg-emerald-950/50',
  }[variant];

  const dot = {
    live: 'bg-emerald-400',
    fixtures: 'bg-amber-400',
    danger: 'bg-red-400',
    neutral: 'bg-zinc-500',
    success: 'bg-emerald-400',
  }[variant];

  return (
    <span className={classes}>
      <span className={`w-1.5 h-1.5 rounded-full ${dot}`} aria-hidden="true" />
      {children}
    </span>
  );
}

export function Section({ title, icon }: { title: string; icon?: string }) {
  return (
    <div className="f1-section">
      <div className="f1-section-title">
        {icon && <span>{icon}</span>}
        {title}
      </div>
    </div>
  );
}
