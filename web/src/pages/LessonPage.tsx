import { keepPreviousData, useQuery, useQueryClient } from '@tanstack/react-query';
import { useRef, useState } from 'react';
import { useParams, useSearchParams } from 'react-router-dom';
import type { CourseTreeDto, LessonDetailDto } from '../../../shared/dto';
import { api } from '../api';
import { AttachmentList } from '../components/AttachmentList';
import { Banner } from '../components/Banner';
import { CourseOutline } from '../components/CourseOutline';
import { EndCard } from '../components/EndCard';
import { ErrorState } from '../components/ErrorState';
import { LessonActions } from '../components/LessonActions';
import { Skeleton } from '../components/Skeleton';
import { useToast } from '../components/Toast';
import { VideoPlayer } from '../components/VideoPlayer';
import { afterLesson, findLesson, lessonPosition, remainingSec, setLessonCompleted } from '../courseTree';
import { formatDuration } from '../format';
import { usePageTitle } from '../hooks/usePageTitle';

function formatRemaining(seconds: number, unknown: boolean): string {
  const min = Math.max(1, Math.round(seconds / 60));
  const h = Math.floor(min / 60);
  const txt = h > 0 ? `${h} h ${String(min % 60).padStart(2, '0')} min` : `${min} min`;
  return `${unknown ? 'Pelo menos ' : 'Faltam '}${txt}${unknown ? ' restantes' : ''} no módulo`;
}

/** Aplica (ou desfaz) a conclusão nos caches da aula e do curso, sem esperar o servidor. */
function applyCompleted(qc: ReturnType<typeof useQueryClient>, lessonId: number, courseId: number, completed: boolean) {
  qc.setQueryData<LessonDetailDto>(['lesson', lessonId], (old) => (old ? { ...old, completed } : old));
  qc.setQueryData<CourseTreeDto>(['course', courseId], (old) => {
    if (!old) return old;
    const before = findLesson(old.root, lessonId)?.lesson.completed;
    if (before === undefined || before === completed) return old;
    const completedLessons = Math.max(0, old.completedLessons + (completed ? 1 : -1));
    const percent = old.totalLessons > 0 ? (completedLessons * 100) / old.totalLessons : old.percent;
    return { ...old, root: setLessonCompleted(old.root, lessonId, completed), completedLessons, percent };
  });
}

export function LessonPage() {
  const id = Number(useParams().id);
  const [searchParams] = useSearchParams();
  const autoPlay = searchParams.get('play') === '1';
  const qc = useQueryClient();
  const toast = useToast();
  // Ao trocar de aula, mantém a anterior na tela até a nova chegar: o <video> não é desmontado (preserva a tela cheia).
  const lessonQ = useQuery({ queryKey: ['lesson', id], queryFn: () => api.lesson(id), placeholderData: keepPreviousData });
  const courseId = lessonQ.data?.courseId;
  const courseQ = useQuery({
    queryKey: ['course', courseId],
    queryFn: () => api.course(courseId as number),
    enabled: courseId !== undefined,
  });
  const last = useRef({ lessonId: 0, pos: 0, dur: 0 });
  const [saveFailed, setSaveFailed] = useState(false);
  usePageTitle(lessonQ.data?.title ?? 'Aula', lessonQ.data?.courseName);

  if (lessonQ.isPending) {
    return (
      <div className="lesson-page lesson-loading" aria-busy="true">
        <Skeleton label="Carregando aula…" height="auto" className="lesson-skeleton-video" />
        <Skeleton variant="text" width="40%" />
        <Skeleton variant="text" width="70%" height={28} />
      </div>
    );
  }
  if (lessonQ.isError) {
    return (
      <ErrorState
        title="Não foi possível carregar a aula"
        description="Confira a conexão com o servidor e tente de novo."
        onRetry={() => void lessonQ.refetch()}
      />
    );
  }
  const lesson = lessonQ.data;

  // O progresso pode ser da aula anterior (enviado ao trocar de aula): usa o id recebido, não o da aula em tela.
  const save = async (lessonId: number, pos: number, dur: number, completed?: boolean) => {
    try {
      const before = qc.getQueryData<LessonDetailDto>(['lesson', lessonId]);
      const p = await api.saveProgress(lessonId, { positionSec: pos, durationSec: dur, completed });
      qc.setQueryData<LessonDetailDto>(['lesson', lessonId], (old) => (old ? { ...old, completed: p.completed } : old));
      if (p.completed !== before?.completed) {
        void qc.invalidateQueries({ queryKey: ['course', before?.courseId ?? lesson.courseId] });
        void qc.invalidateQueries({ queryKey: ['library'] });
      }
      setSaveFailed(false);
    } catch {
      setSaveFailed(true);
    }
  };

  const toggleCompleted = async () => {
    const want = !lesson.completed;
    const own = last.current.lessonId === lesson.id;
    const pos = (own && last.current.pos) || lesson.positionSec;
    const dur = (own && last.current.dur) || lesson.durationSec || 0;
    // Evita que uma busca em andamento sobrescreva a atualização otimista.
    await Promise.all([
      qc.cancelQueries({ queryKey: ['lesson', lesson.id] }),
      qc.cancelQueries({ queryKey: ['course', lesson.courseId] }),
    ]);
    applyCompleted(qc, lesson.id, lesson.courseId, want);
    try {
      const p = await api.saveProgress(lesson.id, { positionSec: pos, durationSec: dur, completed: want });
      applyCompleted(qc, lesson.id, lesson.courseId, p.completed);
      setSaveFailed(false);
      void qc.invalidateQueries({ queryKey: ['course', lesson.courseId] });
      void qc.invalidateQueries({ queryKey: ['library'] });
    } catch {
      applyCompleted(qc, lesson.id, lesson.courseId, !want);
      toast.show({ message: 'Não foi possível salvar. A conclusão da aula não foi alterada.', tone: 'error' });
    }
  };

  const startAt =
    lesson.completed && lesson.durationSec && lesson.positionSec >= 0.9 * lesson.durationSec ? 0 : lesson.positionSec;

  const tree = courseQ.data?.root;
  const pos = tree ? lessonPosition(tree, lesson.id) : null;
  const found = tree ? findLesson(tree, lesson.id) : null;
  const moduleName = pos?.module?.name ?? lesson.groupName;
  const context = pos ? `${moduleName} · Aula ${pos.indexInModule} de ${pos.totalInModule}` : lesson.groupName;
  const rem = tree && found ? remainingSec(found.module ?? tree) : null;
  const nextTitle = tree && lesson.nextId ? findLesson(tree, lesson.nextId)?.lesson.title : undefined;
  const watched =
    !lesson.completed && lesson.durationSec && lesson.positionSec > 0
      ? Math.min(100, Math.round((lesson.positionSec * 100) / lesson.durationSec))
      : null;
  const meta = [
    lesson.durationSec ? formatDuration(lesson.durationSec) : null,
    lesson.completed ? 'Concluída' : watched !== null ? `${watched}% assistido` : null,
    rem && (rem.seconds > 0 || rem.unknown) ? formatRemaining(rem.seconds, rem.unknown) : null,
  ].filter(Boolean);

  return (
    <div className="lesson-page" aria-busy={lessonQ.isPlaceholderData || undefined}>
      <div className="lesson-layout">
        <div className="lesson-main">
          <div className="lesson-player">
            {lesson.missing ? (
              <Banner tone="warn">O arquivo desta aula não foi encontrado na pasta.</Banner>
            ) : (
              <VideoPlayer
                lessonId={lesson.id}
                src={`/media/${lesson.id}`}
                startAt={startAt}
                autoPlay={autoPlay}
                onProgress={(p, d, lessonId) => {
                  last.current = { lessonId, pos: p, dur: d };
                  void save(lessonId, p, d);
                }}
                endCard={({ replay }) => (
                  <EndCard
                    after={afterLesson(tree, lesson.id, lesson.nextId)}
                    courseId={lesson.courseId}
                    courseName={lesson.courseName}
                    onReplay={replay}
                  />
                )}
              />
            )}
          </div>
          <header className="lesson-head">
            <p className="lesson-eyebrow">{context}</p>
            <h1 className="lesson-title">{lesson.title}</h1>
            {meta.length > 0 ? <p className="lesson-meta">{meta.join(' · ')}</p> : null}
          </header>
          {saveFailed ? <Banner tone="danger">Não foi possível salvar o progresso.</Banner> : null}
          <LessonActions
            completed={lesson.completed}
            prevId={lesson.prevId}
            nextId={lesson.nextId}
            nextTitle={nextTitle}
            onToggle={() => void toggleCompleted()}
          />
          {lesson.attachments.length + lesson.groupAttachments.length > 0 ? (
            <section className="lesson-materials" aria-labelledby="lesson-materials-title">
              <h2 id="lesson-materials-title" className="lesson-materials-title">
                Materiais
              </h2>
              <AttachmentList attachments={lesson.attachments} title="Desta aula" />
              <AttachmentList attachments={lesson.groupAttachments} title="Do módulo" collapsible />
            </section>
          ) : null}
        </div>
        {courseQ.data ? <CourseOutline course={courseQ.data} currentLessonId={lesson.id} /> : null}
      </div>
    </div>
  );
}
