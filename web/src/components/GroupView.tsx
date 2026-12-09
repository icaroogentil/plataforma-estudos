import { Link } from 'react-router-dom';
import type { TreeGroupDto, TreeLessonDto } from '../../../shared/dto';
import { formatDuration } from '../format';
import { AttachmentList } from './AttachmentList';
import { ProgressBar } from './ProgressBar';

function containsLesson(group: TreeGroupDto, lessonId: number): boolean {
  return group.lessons.some((l) => l.id === lessonId) || group.groups.some((g) => containsLesson(g, lessonId));
}

function stateOf(l: TreeLessonDto): { icon: string; label: string } {
  if (l.missing) return { icon: '⚠', label: 'ausente' };
  if (l.completed) return { icon: '✓', label: 'concluída' };
  return { icon: '○', label: 'não iniciada' };
}

function LessonRow({ lesson, current }: { lesson: TreeLessonDto; current: boolean }) {
  const state = stateOf(lesson);
  const partial =
    !lesson.completed && !lesson.missing && lesson.positionSec > 0 && lesson.durationSec
      ? Math.min(100, Math.round((lesson.positionSec * 100) / lesson.durationSec))
      : null;
  return (
    <li>
      <Link to={`/aula/${lesson.id}`} className={`lesson-link${current ? ' current' : ''}`}>
        <span aria-label={state.label}>{state.icon}</span>
        <span>{lesson.title}</span>
        {lesson.durationSec ? <span className="dur">{formatDuration(lesson.durationSec)}</span> : null}
      </Link>
      {lesson.missing ? <span className="muted">arquivo ausente</span> : null}
      {partial !== null ? <ProgressBar percent={partial} label={`Progresso de ${lesson.title}`} /> : null}
    </li>
  );
}

export function GroupView({
  group,
  currentLessonId,
  depth = 0,
}: {
  group: TreeGroupDto;
  currentLessonId?: number;
  depth?: number;
}) {
  const body = (
    <>
      {group.lessons.length > 0 && (
        <ul className="lessons">
          {group.lessons.map((l) => (
            <LessonRow key={l.id} lesson={l} current={l.id === currentLessonId} />
          ))}
        </ul>
      )}
      <AttachmentList attachments={group.attachments} title="Materiais" />
      {group.groups.map((g) => (
        <GroupView key={g.id} group={g} currentLessonId={currentLessonId} depth={depth + 1} />
      ))}
    </>
  );
  if (depth === 0) return <div className="group">{body}</div>;
  const open = currentLessonId === undefined ? depth <= 1 : containsLesson(group, currentLessonId);
  return (
    <details className="group" open={open}>
      <summary>
        {group.name}
        {group.kind === 'so_anexos' ? ' — só materiais' : ''}
      </summary>
      {body}
    </details>
  );
}
