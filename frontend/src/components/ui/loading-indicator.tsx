'use client';

interface LoadingIndicatorProps {
  label?: string;
}

export function LoadingIndicator({ label = 'Loading workspace' }: LoadingIndicatorProps) {
  return (
    <div className="flex flex-col items-center gap-3" role="status" aria-live="polite">
      <div className="loader-bars" aria-hidden="true">
        <span />
        <span />
        <span />
        <span />
      </div>
      <p className="text-xs font-semibold uppercase tracking-[0.12em] text-text-muted">{label}</p>
    </div>
  );
}
