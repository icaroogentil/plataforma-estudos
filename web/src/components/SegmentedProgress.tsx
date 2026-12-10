import type { ModuleSegment } from '../courseTree';

interface SegmentedProgressProps {
  segments: ModuleSegment[];
  /** Prefixo do rótulo acessível. */
  label?: string;
  /** Módulo em destaque (o da aula atual). */
  currentId?: number;
}

/** "Mapa do curso": um segmento por módulo, largura proporcional ao número de aulas. */
export function SegmentedProgress({ segments, label = 'Progresso por módulo', currentId }: SegmentedProgressProps) {
  if (segments.length === 0) return null;
  const total = segments.reduce((s, x) => s + x.total, 0);
  const done = segments.reduce((s, x) => s + x.completed, 0);
  const n = segments.length;
  const summary = `${label}: ${done} de ${total} aulas concluídas, ${n} ${n === 1 ? 'módulo' : 'módulos'}`;
  return (
    <div className="seg-progress" role="img" aria-label={summary}>
      {segments.map((s) => (
        <div
          key={s.id}
          className={`seg${s.id === currentId ? ' seg-current' : ''}`}
          style={{ flexGrow: s.total }}
          title={`${s.name}: ${s.completed} de ${s.total} aulas`}
        >
          <div className="seg-fill" style={{ transform: `scaleX(${Math.min(1, Math.max(0, s.fraction))})` }} />
        </div>
      ))}
    </div>
  );
}
