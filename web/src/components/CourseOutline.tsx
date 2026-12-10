import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import type { CourseTreeDto, TreeGroupDto, TreeLessonDto } from '../../../shared/dto';
import { findLesson, groupStats, moduleSegments } from '../courseTree';
import { formatDuration } from '../format';
import { useMediaQuery } from '../hooks/useMediaQuery';
import { Icon, type IconName } from './Icon';
import { ProgressBar } from './ProgressBar';
import { SegmentedProgress } from './SegmentedProgress';

const DESKTOP = '(min-width: 900px)';
const VISIVEIS = 10;

function flatten(g: TreeGroupDto): TreeLessonDto[] {
  return [...g.lessons, ...g.groups.flatMap(flatten)];
}

function containsLesson(g: TreeGroupDto, id: number): boolean {
  return g.lessons.some((l) => l.id === id) || g.groups.some((s) => containsLesson(s, id));
}

function stateOf(l: TreeLessonDto, current: boolean): { icon: IconName; text: string } {
  if (l.missing) return { icon: 'alert-triangle', text: 'Arquivo ausente: ' };
  if (l.completed) return { icon: 'check-circle', text: 'Concluída: ' };
  if (current) return { icon: 'play', text: '' };
  if (l.positionSec > 0) return { icon: 'half-circle', text: 'Em andamento: ' };
  return { icon: 'circle', text: '' };
}

function Row({ lesson, current, rowRef }: { lesson: TreeLessonDto; current: boolean; rowRef?: (el: HTMLAnchorElement | null) => void }) {
  const st = stateOf(lesson, current);
  return (
    <li>
      <Link
        to={`/aula/${lesson.id}`}
        ref={rowRef}
        aria-current={current ? 'page' : undefined}
        className={`outline-row outline-row-${lesson.missing ? 'missing' : lesson.completed ? 'done' : current ? 'current' : 'todo'}`}
      >
        <Icon name={st.icon} size={18} className="outline-row-icon" />
        <span className="outline-row-title">
          {st.text ? <span className="visually-hidden">{st.text}</span> : null}
          {st.text ? " " : null}
          {lesson.title}
        </span>
        {lesson.durationSec ? <span className="outline-row-dur">{formatDuration(lesson.durationSec)}</span> : null}
      </Link>
    </li>
  );
}

function Rows({ lessons, currentId, setCurrentRef }: { lessons: TreeLessonDto[]; currentId: number; setCurrentRef: (el: HTMLAnchorElement | null) => void }) {
  if (lessons.length === 0) return null;
  return (
    <ul className="outline-list">
      {lessons.map((l) => (
        <Row key={l.id} lesson={l} current={l.id === currentId} rowRef={l.id === currentId ? setCurrentRef : undefined} />
      ))}
    </ul>
  );
}

function Branch({ group, currentId, setCurrentRef }: { group: TreeGroupDto; currentId: number; setCurrentRef: (el: HTMLAnchorElement | null) => void }) {
  const s = groupStats(group);
  return (
    <details className="outline-group" open={containsLesson(group, currentId)}>
      <summary>
        <span className="outline-group-name">{group.name}</span>
        <span className="outline-group-count">{s.completed}/{s.available}</span>
      </summary>
      <Rows lessons={group.lessons} currentId={currentId} setCurrentRef={setCurrentRef} />
      {group.groups.map((g) => (
        <Branch key={g.id} group={g} currentId={currentId} setCurrentRef={setCurrentRef} />
      ))}
    </details>
  );
}

function Sidebar({ course, currentId }: { course: CourseTreeDto; currentId: number }) {
  const [collapsed, setCollapsed] = useState(false);
  const currentRef = useRef<HTMLAnchorElement | null>(null);
  const found = findLesson(course.root, currentId);

  // Rola até a aula atual ao abrir e ao trocar de aula (não a cada atualização do cache).
  useEffect(() => {
    if (!collapsed) currentRef.current?.scrollIntoView?.({ block: 'center' });
  }, [currentId, collapsed]);

  const setCurrentRef = (el: HTMLAnchorElement | null) => {
    currentRef.current = el;
  };

  return (
    <aside className="outline" aria-label="Conteúdo do curso" data-collapsed={collapsed}>
      <div className="outline-head">
        {collapsed ? null : <h2 className="outline-title">{course.name}</h2>}
        <button
          type="button"
          className="outline-toggle"
          aria-expanded={!collapsed}
          aria-label={collapsed ? 'Mostrar conteúdo do curso' : 'Recolher conteúdo do curso'}
          onClick={() => setCollapsed((c) => !c)}
        >
          <Icon name="sidebar" />
        </button>
      </div>
      {collapsed ? null : (
        <>
          <p className="outline-stats">
            {Math.round(course.percent)}% · {course.completedLessons}/{course.totalLessons}
          </p>
          <ProgressBar percent={course.percent} size="sm" label="Progresso do curso" valueText={`${Math.round(course.percent)}%, ${course.completedLessons} de ${course.totalLessons} aulas`} />
          <SegmentedProgress segments={moduleSegments(course.root)} currentId={found?.module?.id ?? course.root.id} />
          <div className="outline-body">
            <Rows lessons={course.root.lessons} currentId={currentId} setCurrentRef={setCurrentRef} />
            {course.root.groups.map((g) => (
              <Branch key={g.id} group={g} currentId={currentId} setCurrentRef={setCurrentRef} />
            ))}
          </div>
        </>
      )}
    </aside>
  );
}

/** Celular: só as aulas do módulo atual (no máximo 10 em volta da atual) e o caminho para o curso inteiro. */
function ThisModule({ course, currentId }: { course: CourseTreeDto; currentId: number }) {
  const [all, setAll] = useState(false);
  const found = findLesson(course.root, currentId);
  const scope = found ? (found.module ?? course.root) : null;
  const lessons = scope ? flatten(scope) : [];
  const idx = lessons.findIndex((l) => l.id === currentId);
  const start = all || lessons.length <= VISIVEIS ? 0 : Math.min(Math.max(0, idx - 4), lessons.length - VISIVEIS);
  const shown = all ? lessons : lessons.slice(start, start + VISIVEIS);
  const anchor = found?.module ? `#m-${found.module.id}` : '';
  const noop = () => {};
  return (
    <section className="this-module" aria-labelledby="this-module-title">
      {lessons.length > 0 ? (
        <>
          <h2 id="this-module-title" className="this-module-title">Neste módulo</h2>
          <Rows lessons={shown} currentId={currentId} setCurrentRef={noop} />
          {!all && lessons.length > VISIVEIS ? (
            <button type="button" className="this-module-more" onClick={() => setAll(true)}>
              Ver todas as {lessons.length}
            </button>
          ) : null}
        </>
      ) : (
        <h2 id="this-module-title" className="visually-hidden">Neste módulo</h2>
      )}
      <Link to={`/curso/${course.id}${anchor}`} className="this-module-all">
        Ver todos os módulos <Icon name="arrow-right" size={18} />
      </Link>
    </section>
  );
}

export function CourseOutline({ course, currentLessonId }: { course: CourseTreeDto; currentLessonId: number }) {
  const desktop = useMediaQuery(DESKTOP, true);
  return desktop ? <Sidebar course={course} currentId={currentLessonId} /> : <ThisModule course={course} currentId={currentLessonId} />;
}
