import { Link } from 'react-router-dom';
import type { LibraryCourseDto } from '../../../shared/dto';
import { hasStarted } from '../continueCourse';
import { Badge } from './Badge';
import { buttonClassName } from './Button';
import { CourseCover } from './CourseCover';
import { Icon } from './Icon';
import { ProgressBar } from './ProgressBar';

export function CourseCard({ course: c }: { course: LibraryCourseDto }) {
  const done = c.percent >= 100;
  const isNew = c.status === 'novo';
  const progresso = `${c.completedLessons} de ${c.totalLessons} aulas`;
  const canStudy = !c.missing && c.continueLessonId !== null;

  let primary: { label: string; to: string } | null = null;
  if (isNew) primary = { label: 'Revisar', to: `/revisao/${c.id}` };
  else if (canStudy && !done) primary = { label: hasStarted(c) ? 'Continuar' : 'Começar', to: `/aula/${c.continueLessonId}` };

  let secondary = { label: 'Ver curso', to: `/curso/${c.id}` };
  if (isNew && canStudy) secondary = { label: 'Começar', to: `/aula/${c.continueLessonId}` };
  else if (done) secondary = { label: 'Rever curso', to: `/curso/${c.id}` };

  return (
    <article className={`course-card${c.missing ? ' is-missing' : ''}${done ? ' is-done' : ''}`}>
      <CourseCover name={c.name} />
      <div className="course-card-body">
        <h3 className="course-card-name">
          <Link to={`/curso/${c.id}`} className="course-card-stretch">{c.name}</Link>
        </h3>
        {isNew || done || c.missing ? (
          <div className="course-card-badges">
            {isNew ? (
              <Link to={`/revisao/${c.id}`} className="badge-ui badge-info">Novo</Link>
            ) : null}
            {done ? <Badge tone="accent" icon="check">Concluído</Badge> : null}
            {c.missing ? <Badge tone="danger" icon="alert-triangle">Pasta não encontrada</Badge> : null}
          </div>
        ) : null}
        <p className="course-card-stats">
          <span className="course-card-percent">{c.percent}%</span>
          <span className="course-card-lessons">{progresso}</span>
        </p>
        <ProgressBar percent={c.percent} label={`Progresso de ${c.name}`} valueText={`${c.percent}%, ${progresso}`} />
        <div className="course-card-actions">
          {primary ? (
            <Link to={primary.to} className={buttonClassName({ variant: 'secondary', size: 'sm' })}>{primary.label}</Link>
          ) : null}
          <Link to={secondary.to} className="course-card-link">
            {secondary.label}
            <Icon name="arrow-right" size={16} />
          </Link>
        </div>
      </div>
    </article>
  );
}
