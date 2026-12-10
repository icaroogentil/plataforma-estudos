import { Link } from 'react-router-dom';
import type { TreeLessonDto } from '../../../shared/dto';
import { durationIso, durationSpoken, formatDuration } from '../format';
import { Highlight } from './Highlight';
import { Icon, type IconName } from './Icon';
import { ProgressBar } from './ProgressBar';

interface LessonRowProps {
  lesson: TreeLessonDto;
  /** Posição 1-based da aula dentro do grupo. */
  number: number;
  /** Aula para continuar o curso. */
  current?: boolean;
  /** Termo da busca: aparece em <mark> no título. */
  highlight?: string;
}

function resumePercent(l: TreeLessonDto): number | null {
  if (l.completed || l.missing || l.positionSec <= 0 || !l.durationSec) return null;
  return Math.min(100, Math.round((l.positionSec * 100) / l.durationSec));
}

function stateOf(l: TreeLessonDto, pct: number | null): { icon: IconName; text: string; kind: string } {
  if (l.missing) return { icon: 'alert-triangle', text: 'Arquivo ausente: ', kind: 'missing' };
  if (l.completed) return { icon: 'check-circle', text: 'Concluída: ', kind: 'done' };
  if (pct !== null) return { icon: 'half-circle', text: `Em andamento, ${pct}%: `, kind: 'progress' };
  if (l.positionSec > 0) return { icon: 'half-circle', text: 'Em andamento: ', kind: 'progress' };
  return { icon: 'circle', text: '', kind: 'todo' };
}

/** Linha de aula na tela do curso: a linha inteira é um link. */
export function LessonRow({ lesson, number, current = false, highlight }: LessonRowProps) {
  const pct = resumePercent(lesson);
  const st = stateOf(lesson, pct);
  const icon: IconName = current && st.kind === 'todo' ? 'play' : st.icon;
  return (
    <li className="lesson-li">
      <Link
        to={`/aula/${lesson.id}`}
        className={`lesson-row lesson-row-${st.kind}${current ? ' lesson-row-current' : ''}`}
      >
        <Icon name={icon} size={20} className="lesson-row-icon" />
        <span className="lesson-row-num">{number}</span>
        <span className="lesson-row-main">
          <span className="lesson-row-title">
            {st.text ? <span className="visually-hidden">{st.text}</span> : null}
            <Highlight text={lesson.title} query={highlight} />
          </span>
          {current || lesson.missing || pct !== null ? (
            <span className="lesson-row-meta">
              {current ? <span className="lesson-row-tag">Continuar</span> : null}
              {lesson.missing ? <span>Arquivo não encontrado</span> : null}
              {pct !== null ? (
                <>
                  <span>{pct}% visto</span>
                  <ProgressBar percent={pct} size="sm" label={`Retomada de ${lesson.title}`} valueText={`${pct}% visto`} />
                </>
              ) : null}
            </span>
          ) : null}
        </span>
        {lesson.durationSec ? (
          <time className="lesson-row-dur" dateTime={durationIso(lesson.durationSec)} aria-label={durationSpoken(lesson.durationSec)}>
            {formatDuration(lesson.durationSec)}
          </time>
        ) : null}
      </Link>
    </li>
  );
}
