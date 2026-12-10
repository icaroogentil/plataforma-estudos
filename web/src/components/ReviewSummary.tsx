import type { TreeGroupDto } from '../../../shared/dto';
import { formatRestante } from '../format';
import { groupStats } from '../courseTree';

export interface TreeSummary {
  /** Grupos de primeiro nível com conteúdo de estudo (não "só materiais"). */
  modules: number;
  /** Todas as aulas, inclusive ausentes. */
  lessons: number;
  attachments: number;
  /** Grupos "só materiais" em qualquer nível. */
  onlyMaterials: number;
  missing: number;
  durationSec: number;
  /** Alguma aula disponível sem duração conhecida. */
  partialDuration: boolean;
}

function countAttachments(g: TreeGroupDto): number {
  return g.attachments.length + g.groups.reduce((n, s) => n + countAttachments(s), 0);
}

function countOnlyMaterials(g: TreeGroupDto): number {
  return g.groups.reduce((n, s) => n + (s.kind === 'so_anexos' ? 1 : 0) + countOnlyMaterials(s), 0);
}

export function summarizeTree(root: TreeGroupDto): TreeSummary {
  const stats = groupStats(root);
  return {
    modules: root.groups.filter((g) => g.kind !== 'so_anexos').length,
    lessons: stats.total,
    attachments: countAttachments(root),
    onlyMaterials: countOnlyMaterials(root),
    missing: stats.missing,
    durationSec: stats.durationSec,
    partialDuration: stats.unknownDuration,
  };
}

export function ReviewSummary({ root }: { root: TreeGroupDto }) {
  const s = summarizeTree(root);
  const items: { value: string; label: string; note?: string }[] = [
    { value: String(s.modules), label: 'módulos' },
    { value: String(s.lessons), label: 'aulas' },
    { value: String(s.attachments), label: 'materiais' },
  ];
  if (s.onlyMaterials > 0) items.push({ value: String(s.onlyMaterials), label: 'só materiais' });
  if (s.missing > 0) items.push({ value: String(s.missing), label: 'aulas ausentes' });
  if (s.durationSec > 0) {
    items.push({ value: formatRestante(s.durationSec), label: 'duração', note: s.partialDuration ? 'duração parcial' : undefined });
  }
  return (
    <dl className="review-summary">
      {items.map((i) => (
        <div key={i.label} className="review-stat">
          <dd className="review-stat-value">{i.value}</dd>
          <dt className="review-stat-label">{i.label}</dt>
          {i.note ? <dd className="review-stat-note">{i.note}</dd> : null}
        </div>
      ))}
    </dl>
  );
}
