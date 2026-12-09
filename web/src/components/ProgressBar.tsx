export function ProgressBar({ percent, label }: { percent: number; label?: string }) {
  return (
    <div className="bar" role="progressbar" aria-valuenow={percent} aria-valuemin={0} aria-valuemax={100} aria-label={label ?? 'Progresso'}>
      <div className="bar-fill" style={{ width: `${percent}%` }} />
    </div>
  );
}
