export type ProgressSize = 'sm' | 'md' | 'lg';

interface ProgressBarProps {
  percent: number;
  label?: string;
  size?: ProgressSize;
  /** Texto lido por leitores de tela; padrão "42% concluído". */
  valueText?: string;
}

export function clampPercent(p: number): number {
  return Number.isFinite(p) ? Math.min(100, Math.max(0, Math.round(p))) : 0;
}

export function ProgressBar({ percent, label, size = 'md', valueText }: ProgressBarProps) {
  const now = clampPercent(percent);
  // A escala usa o valor sem arredondar (só limitado), para o preenchimento ser fiel.
  const exact = Number.isFinite(percent) ? Math.min(100, Math.max(0, percent)) : 0;
  return (
    <div
      className={`progress progress-${size}`}
      role="progressbar"
      aria-valuenow={now}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuetext={valueText ?? `${now}% concluído`}
      aria-label={label ?? 'Progresso'}
    >
      <div className="progress-fill" style={{ transform: `scaleX(${exact / 100})` }} />
    </div>
  );
}
