import { Link } from 'react-router-dom';
import type { LibraryCourseDto } from '../../../shared/dto';
import { hasStarted } from '../continueCourse';
import { formatRelativo } from '../format';
import { buttonClassName } from './Button';
import { CourseCover } from './CourseCover';
import { Icon } from './Icon';
import { ProgressBar } from './ProgressBar';

export function ContinueHero({ course }: { course: LibraryCourseDto }) {
  const started = hasStarted(course);
  const overline = [course.name, course.continueGroupName].filter(Boolean).join(' · ');
  const title = course.continueLessonTitle ?? `Continuar no ${course.name}`;
  const progresso = `${course.completedLessons} de ${course.totalLessons} aulas`;
  return (
    <section className="continue-hero" aria-labelledby="continue-hero-heading">
      <h2 id="continue-hero-heading" className="library-section-title">Continuar estudando</h2>
      <div className="continue-card">
        <CourseCover name={course.name} />
        <div className="continue-body">
          <p className="continue-overline">{overline}</p>
          <h3 className="continue-title">{title}</h3>
          {course.lastStudiedAt !== null ? <p className="continue-meta">estudado {formatRelativo(course.lastStudiedAt!)}</p> : null}
          <ProgressBar percent={course.percent} label={`Progresso de ${course.name}`} valueText={`${course.percent}%, ${progresso}`} />
          <p className="continue-meta">{`${course.percent}% · ${progresso}`}</p>
        </div>
        <Link to={`/aula/${course.continueLessonId}`} className={buttonClassName({ variant: 'primary', className: 'continue-action' })}>
          <Icon name="play" size={20} />
          {started ? 'Continuar' : 'Começar'}
        </Link>
      </div>
    </section>
  );
}
