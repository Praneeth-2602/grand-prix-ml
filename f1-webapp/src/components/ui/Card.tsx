'use client';

export function Card({ children, className = '', padded = true }: { children: React.ReactNode; className?: string; padded?: boolean }) {
  return (
    <div className={`f1-card ${padded ? 'p-5' : ''} ${className}`}>{children}</div>
  );
}

export function CardHeader({ title, subtitle, action }: { title: string; subtitle?: string; action?: React.ReactNode }) {
  return (
    <div className="f1-card-header">
      <div>
        <div className="f1-card-title">{title}</div>
        {subtitle && <div className="f1-card-subtitle">{subtitle}</div>}
      </div>
      {action && <div>{action}</div>}
    </div>
  );
}
