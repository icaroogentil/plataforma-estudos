import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import type { LessonDetailDto } from '../../../shared/dto';
import { api } from '../api';
import { AttachmentList } from '../components/AttachmentList';
import { GroupView } from '../components/GroupView';
import { VideoPlayer } from '../components/VideoPlayer';
import { usePageTitle } from '../hooks/usePageTitle';

export function LessonPage() {
  const id = Number(useParams().id);
  const qc = useQueryClient();
  const lessonQ = useQuery({ queryKey: ['lesson', id], queryFn: () => api.lesson(id) });
  const courseId = lessonQ.data?.courseId;
  const courseQ = useQuery({
    queryKey: ['course', courseId],
    queryFn: () => api.course(courseId as number),
    enabled: courseId !== undefined,
  });
  const last = useRef({ lessonId: 0, pos: 0, dur: 0 });
  const [saveFailed, setSaveFailed] = useState(false);
  usePageTitle(lessonQ.data?.title ?? 'Aula', lessonQ.data?.courseName);

  if (lessonQ.isPending) return <p>Carregando…</p>;
  if (lessonQ.isError) return <p role="alert">Não foi possível carregar a aula.</p>;
  const lesson = lessonQ.data;

  const save = async (pos: number, dur: number, completed?: boolean) => {
    try {
      const p = await api.saveProgress(lesson.id, { positionSec: pos, durationSec: dur, completed });
      qc.setQueryData<LessonDetailDto>(['lesson', lesson.id], (old) => (old ? { ...old, completed: p.completed } : old));
      if (p.completed !== lesson.completed) {
        void qc.invalidateQueries({ queryKey: ['course', lesson.courseId] });
        void qc.invalidateQueries({ queryKey: ['library'] });
      }
      setSaveFailed(false);
    } catch {
      setSaveFailed(true);
    }
  };

  const toggleCompleted = async () => {
    const own = last.current.lessonId === lesson.id;
    const pos = (own && last.current.pos) || lesson.positionSec;
    const dur = (own && last.current.dur) || lesson.durationSec || 0;
    await save(pos, dur, !lesson.completed);
    await qc.invalidateQueries({ queryKey: ['course', lesson.courseId] });
  };

  const startAt =
    lesson.completed && lesson.durationSec && lesson.positionSec >= 0.9 * lesson.durationSec ? 0 : lesson.positionSec;

  return (
    <div>
      <p>
        <Link to={`/curso/${lesson.courseId}`}>← {lesson.courseName}</Link> · <span className="muted">{lesson.groupName}</span>
      </p>
      <div className="lesson-layout">
        <div>
          <h1>{lesson.title}</h1>
          {lesson.missing ? (
            <p role="alert">O arquivo desta aula não foi encontrado na pasta.</p>
          ) : (
            <VideoPlayer
              key={lesson.id}
              src={`/media/${lesson.id}`}
              startAt={startAt}
              onProgress={(pos, dur) => {
                last.current = { lessonId: lesson.id, pos, dur };
                void save(pos, dur);
              }}
            />
          )}
          {saveFailed ? <p role="alert">Não foi possível salvar o progresso.</p> : null}
          <div className="lesson-nav">
            {lesson.prevId ? <Link to={`/aula/${lesson.prevId}`}>← Anterior</Link> : null}
            <button type="button" onClick={() => void toggleCompleted()}>
              {lesson.completed ? 'Desmarcar como concluída' : 'Marcar como concluída'}
            </button>
            {lesson.nextId ? <Link to={`/aula/${lesson.nextId}`}>Próxima →</Link> : null}
          </div>
          <AttachmentList attachments={lesson.attachments} title="Anexos da aula" />
          <AttachmentList attachments={lesson.groupAttachments} title="Materiais do módulo" />
        </div>
        {courseQ.data ? (
          <aside>
            <GroupView group={courseQ.data.root} currentLessonId={lesson.id} />
          </aside>
        ) : null}
      </div>
    </div>
  );
}
