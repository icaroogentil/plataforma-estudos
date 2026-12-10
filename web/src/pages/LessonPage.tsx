import { keepPreviousData, useQuery, useQueryClient } from '@tanstack/react-query';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import type { CourseTreeDto, LessonDetailDto } from '../../../shared/dto';
import { api } from '../api';
import { AttachmentList } from '../components/AttachmentList';
import { Banner } from '../components/Banner';
import { CourseOutline } from '../components/CourseOutline';
import { EndCard } from '../components/EndCard';
import { ErrorState } from '../components/ErrorState';
import { Icon } from '../components/Icon';
import { LessonActions } from '../components/LessonActions';
import { useShortcutsHelp } from '../components/ShortcutsDialog';
import { Skeleton } from '../components/Skeleton';
import { useToast } from '../components/Toast';
import { VideoPlayer } from '../components/VideoPlayer';
import { afterLesson, findLesson, lessonPosition, remainingSec, setLessonCompleted } from '../courseTree';
import { formatDuration } from '../format';
import { useMediaSession } from '../hooks/useMediaSession';
import { useOnline } from '../hooks/useOnline';
import { usePageTitle } from '../hooks/usePageTitle';
import { usePlayerShortcuts } from '../hooks/usePlayerShortcuts';
import { lerTeatro, salvarTeatro } from '../prefs';
import '../styles/shortcuts.css';
import { apagarPendente, enviarPendentes, lerPendente, listarPendentes, salvarPendente } from '../pendingProgress';
import { backoffMs } from '../progressReporter';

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
  const [attempt, setAttempt] = useState(0);
  const online = useOnline();
  const saveFailedRef = useRef(false);
  saveFailedRef.current = saveFailed;
  const flushing = useRef(false);
  // Conta cliques em Concluir/Desfazer: uma resposta que chega depois de um clique não é "automática".
  const manualSeq = useRef(0);

  // Reenvia a fila local (último progresso pendente de cada aula conhecida).
  const retryPending = useCallback(async () => {
    if (flushing.current) return;
    flushing.current = true;
    try {
      const { enviados, falhas } = await enviarPendentes(async (lessonId, body) => {
        const p = await api.saveProgress(lessonId, body);
        qc.setQueryData<LessonDetailDto>(['lesson', lessonId], (old) => (old ? { ...old, completed: p.completed } : old));
      });
      if (enviados > 0) {
        void qc.invalidateQueries({ queryKey: ['course'] });
        void qc.invalidateQueries({ queryKey: ['library'] });
      }
      if (falhas > 0) {
        if (saveFailedRef.current) setAttempt((a) => a + 1);
        return;
      }
      if (saveFailedRef.current) {
        toast.show({ message: 'Progresso salvo', tone: 'success' });
        setSaveFailed(false);
        setAttempt(0);
      }
    } finally {
      flushing.current = false;
    }
  }, [qc, toast]);
  const retryRef = useRef(retryPending);
  retryRef.current = retryPending;

  // Ao montar e ao voltar a conexão: envia o que ficou pendente.
  useEffect(() => {
    const run = () => void retryRef.current();
    run();
    window.addEventListener('online', run);
    return () => window.removeEventListener('online', run);
  }, []);

  // Com falha de salvamento: nova tentativa automática com espera crescente.
  useEffect(() => {
    if (!saveFailed) return;
    const t = setTimeout(() => void retryRef.current(), backoffMs(attempt));
    return () => clearTimeout(t);
  }, [saveFailed, attempt]);

  usePageTitle(lessonQ.data?.title ?? 'Aula', lessonQ.data?.courseName);

  // ===== Teclado, modo teatro, anúncio e Media Session (hooks antes dos retornos antecipados) =====
  const navigate = useNavigate();
  const videoRef = useRef<HTMLVideoElement>(null);
  const abrirAjuda = useShortcutsHelp();
  const [teatro, setTeatro] = useState(lerTeatro);
  const teatroRef = useRef(teatro);
  const [anuncio, setAnuncio] = useState('');
  const acoes = useRef({ toggleCompleted: () => {} });
  const dados = lessonQ.data;
  const prevId = dados?.prevId ?? null;
  const nextId = dados?.nextId ?? null;

  const alternarTeatro = useCallback(() => {
    const novo = !teatroRef.current;
    teatroRef.current = novo;
    setTeatro(novo);
    salvarTeatro(novo);
    setAnuncio(novo ? 'Modo teatro ativado' : 'Modo teatro desativado');
  }, []);
  // Próxima continua um gesto do usuário (atalho ou tela de bloqueio): pede para tocar. Anterior não.
  const irParaProxima = () => {
    if (nextId) navigate(`/aula/${nextId}?play=1`);
  };
  const irParaAnterior = () => {
    if (prevId) navigate(`/aula/${prevId}`);
  };

  usePlayerShortcuts({
    enabled: dados !== undefined,
    videoRef,
    onTheater: alternarTeatro,
    onHelp: abrirAjuda,
    onNext: irParaProxima,
    onPrev: irParaAnterior,
    onToggleCompleted: () => acoes.current.toggleCompleted(),
  });

  const arvore = courseQ.data?.root;
  useMediaSession({
    enabled: dados !== undefined && !dados.missing,
    videoRef,
    title: dados?.title,
    artist: dados?.courseName,
    album: (arvore && dados ? lessonPosition(arvore, dados.id)?.module?.name : undefined) ?? dados?.groupName,
    onPrev: prevId ? irParaAnterior : undefined,
    onNext: nextId ? irParaProxima : undefined,
  });

  // Ao trocar de aula, a região viva anuncia o título novo. O foco fica por conta do useRouteFocus (h1) da casca:
  // o anúncio não move o foco. A primeira aula carregada não é anunciada (a página já é anunciada pelo título).
  const anunciada = useRef<number | null>(null);
  const tituloAtual = dados?.title;
  const idAtual = dados?.id;
  const emTransicao = lessonQ.isPlaceholderData;
  useEffect(() => {
    if (idAtual === undefined || emTransicao) return;
    if (anunciada.current === null) {
      anunciada.current = idAtual;
      return;
    }
    if (anunciada.current !== idAtual) {
      anunciada.current = idAtual;
      setAnuncio(`Aula: ${tituloAtual}`);
    }
  }, [idAtual, tituloAtual, emTransicao]);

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

  /** Conclusão (ou desfazer) com cache otimista; reverte e avisa se o servidor recusar. Devolve se deu certo. */
  const changeCompleted = async (target: { id: number; courseId: number }, want: boolean, pos: number, dur: number) => {
    manualSeq.current += 1;
    // Evita que uma busca em andamento sobrescreva a atualização otimista.
    await Promise.all([
      qc.cancelQueries({ queryKey: ['lesson', target.id] }),
      qc.cancelQueries({ queryKey: ['course', target.courseId] }),
    ]);
    applyCompleted(qc, target.id, target.courseId, want);
    try {
      const p = await api.saveProgress(target.id, { positionSec: pos, durationSec: dur, completed: want });
      applyCompleted(qc, target.id, target.courseId, p.completed);
      setSaveFailed(false);
      void qc.invalidateQueries({ queryKey: ['course', target.courseId] });
      void qc.invalidateQueries({ queryKey: ['library'] });
      return true;
    } catch {
      applyCompleted(qc, target.id, target.courseId, !want);
      toast.show({ message: 'Não foi possível salvar. A conclusão da aula não foi alterada.', tone: 'error' });
      return false;
    }
  };

  // O progresso pode ser da aula anterior (enviado ao trocar de aula): usa o id recebido, não o da aula em tela.
  const save = async (lessonId: number, pos: number, dur: number) => {
    const startedAt = Date.now();
    const manualAtStart = manualSeq.current;
    try {
      const before = qc.getQueryData<LessonDetailDto>(['lesson', lessonId]);
      const p = await api.saveProgress(lessonId, { positionSec: pos, durationSec: dur });
      qc.setQueryData<LessonDetailDto>(['lesson', lessonId], (old) => (old ? { ...old, completed: p.completed } : old));
      const courseOfLesson = before?.courseId ?? lesson.courseId;
      if (p.completed !== before?.completed) {
        void qc.invalidateQueries({ queryKey: ['course', courseOfLesson] });
        void qc.invalidateQueries({ queryKey: ['library'] });
      }
      // O servidor concluiu sozinho (passou de 90%) sem clique do usuário: avisa, com Desfazer.
      if (before && !before.completed && p.completed && manualSeq.current === manualAtStart) {
        toast.show({
          message: 'Aula concluída automaticamente',
          action: {
            label: 'Desfazer',
            onAction: () => void changeCompleted({ id: lessonId, courseId: courseOfLesson }, false, p.positionSec, p.durationSec),
          },
        });
      }
      // Este envio é mais novo que o pendente gravado antes dele: descarta.
      const pend = lerPendente(lessonId);
      if (pend && pend.atualizadoEm <= startedAt) apagarPendente(lessonId);
      if (listarPendentes().length === 0) {
        if (saveFailedRef.current) toast.show({ message: 'Progresso salvo', tone: 'success' });
        setSaveFailed(false);
        setAttempt(0);
      }
    } catch {
      salvarPendente(lessonId, { positionSec: pos, durationSec: dur, atualizadoEm: Date.now() });
      setSaveFailed(true);
    }
  };

  const toggleCompleted = async () => {
    const want = !lesson.completed;
    const own = last.current.lessonId === lesson.id;
    const pos = (own && last.current.pos) || lesson.positionSec;
    const dur = (own && last.current.dur) || lesson.durationSec || 0;
    await changeCompleted(lesson, want, pos, dur);
  };
  acoes.current.toggleCompleted = () => void toggleCompleted();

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
    <div className="lesson-page" data-teatro={teatro} aria-busy={lessonQ.isPlaceholderData || undefined}>
      <div className="lesson-announcer visually-hidden" aria-live="polite" aria-atomic="true">
        {anuncio}
      </div>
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
                videoRef={videoRef}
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
            {lesson.missing ? null : (
              <button type="button" className="pt-btn theater-toggle" aria-pressed={teatro} onClick={alternarTeatro}>
                <Icon name="sidebar" size={18} />
                <span>Modo teatro</span>
              </button>
            )}
          </div>
          <header className="lesson-head">
            <p className="lesson-eyebrow">{context}</p>
            <h1 className="lesson-title">{lesson.title}</h1>
            {meta.length > 0 ? <p className="lesson-meta">{meta.join(' · ')}</p> : null}
          </header>
          {!online ? <Banner tone="warn">Sem conexão. O progresso será salvo quando voltar.</Banner> : null}
          {saveFailed && online ? <Banner tone="warn">Não foi possível salvar o progresso. Nova tentativa…</Banner> : null}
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
