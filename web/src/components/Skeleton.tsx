import type { CSSProperties } from 'react';

interface SkeletonProps {
  variant?: 'block' | 'text' | 'circle';
  width?: number | string;
  height?: number | string;
  /** Com rótulo, vira região de status ("Carregando…"); sem ele, é decorativo. */
  label?: string;
  /** Atraso antes de aparecer (ex.: 150) para evitar piscar em rede rápida. */
  delayMs?: number;
  className?: string;
}

export function Skeleton({ variant = 'block', width, height, label, delayMs, className }: SkeletonProps) {
  const style: CSSProperties = { width, height };
  if (delayMs) style.animationDelay = `${delayMs}ms`;
  const cls = ['skeleton', `skeleton-${variant}`, delayMs ? 'skeleton-delayed' : '', className ?? ''].filter(Boolean).join(' ');
  if (label) {
    return (
      <div className={cls} style={style} role="status">
        <span className="visually-hidden">{label}</span>
      </div>
    );
  }
  return <div className={cls} style={style} aria-hidden="true" />;
}
