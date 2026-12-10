import type { ScanStatusDto } from '../../../shared/dto';
import { formatDataHora } from '../format';
import { Banner } from './Banner';
import { Button } from './Button';

interface Group {
  course: string;
  items: string[];
}

/** "<curso>: <texto>" → agrupa pelo curso; mensagens sem prefixo vão para "Geral". */
function groupByCourse(messages: string[]): Group[] {
  const groups = new Map<string, string[]>();
  for (const m of messages) {
    const i = m.indexOf(': ');
    const course = i > 0 ? m.slice(0, i) : 'Geral';
    const text = i > 0 ? m.slice(i + 2) : m;
    groups.set(course, [...(groups.get(course) ?? []), text]);
  }
  return [...groups].map(([course, items]) => ({ course, items }));
}

const plural = (n: number, s: string, p: string) => `${n} ${n === 1 ? s : p}`;

interface ScanSummaryProps {
  scan: ScanStatusDto | undefined;
  onRetry?: () => void;
}

export function ScanSummary({ scan, onRetry }: ScanSummaryProps) {
  if (!scan) return null;
  const { result, error, finishedAt } = scan;
  if (!result && !error) return null;
  return (
    <div className="scan-summary">
      {error ? (
        <Banner
          tone="danger"
          action={onRetry ? <Button size="sm" variant="secondary" onClick={onRetry}>Tentar de novo</Button> : undefined}
        >
          A varredura falhou: {error}
        </Banner>
      ) : null}
      {result ? (
        <>
          <p className="scan-summary-line">
            {finishedAt ? `Última varredura: ${formatDataHora(finishedAt)} · ` : 'Última varredura: '}
            {plural(result.courses, 'curso', 'cursos')}
            {result.newCourses > 0 ? ` · ${plural(result.newCourses, 'novo', 'novos')}` : ''}
          </p>
          {result.warnings.length > 0 ? (
            <details className="scan-details">
              <summary>{plural(result.warnings.length, 'aviso', 'avisos')}</summary>
              {groupByCourse(result.warnings).map((g) => (
                <div key={g.course} className="scan-group" data-testid="scan-group">
                  <h3>{g.course}</h3>
                  <ul>
                    {g.items.map((t) => (
                      <li key={t}>
                        <span aria-hidden="true">⚠ </span>
                        {t}
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
            </details>
          ) : null}
          {result.info.length > 0 ? (
            <details className="scan-details scan-info">
              <summary>Informações técnicas ({result.info.length})</summary>
              {groupByCourse(result.info).map((g) => (
                <div key={g.course} className="scan-group">
                  <h3>{g.course}</h3>
                  <ul>
                    {g.items.map((t) => (
                      <li key={t}>{t}</li>
                    ))}
                  </ul>
                </div>
              ))}
            </details>
          ) : null}
        </>
      ) : null}
    </div>
  );
}
