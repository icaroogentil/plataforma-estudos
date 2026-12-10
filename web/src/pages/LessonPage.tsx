import { keepPreviousData, useQuery, useQueryClient } from '@tanstack/react-query';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useLocation, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import type { CourseTreeDto, LessonDetailDto, ProgressDto } from '../../../shared/dto';
import { api, recusaDefinitiva } from '../api';
import { AttachmentList } from '../components/AttachmentList';
import { Banner } from '../components/Banner';
import { CourseOutline } from '../components/CourseOutline';
import { EndCard } from '../components/EndCard';
import { ErrorState } from '../components/ErrorState';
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

/** Idade (ms) de uma observação no relógio do aparelho, calculada na hora do envio. */
const idade = (observedAt: number) => Math.max(0, Date.now() - observedAt);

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
    // floor, como o servidor: 364 de 365 não pode virar 100%
    const percent = old.totalLessons > 0 ? Math.floor((completedLessons * 100) / old.totalLessons) : old.percent;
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
  // Uma aula já em cache é sempre buscada de novo (o ponto pode ter mudado em outro aparelho); o cache é exibido
  // enquanto isso e o player refaz o seek se o ponto mudar antes de o usuário interagir.
  const lessonQ = useQuery({
    queryKey: ['lesson', id],
    queryFn: () => api.lesson(id),
    placeholderData: keepPreviousData,
    staleTime: 0,
    refetchOnMount: 'always',
  });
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
  // Conta falhas de salvamento: um reenvio só apaga a faixa se nenhuma falha nova aconteceu enquanto ele rodava.
  const falhaSeq = useRef(0);
  // Conta cliques em Concluir/Desfazer: uma resposta que chega depois de um clique não é "automática" e não
  // pode desfazer a conclusão escolhida (P8).
  const manualSeq = useRef(0);
  // Momento da observação (ms) da última posição aplicada ao cache, por aula: resposta atrasada não regride.
  const ultimaObservacao = useRef(new Map<number, number>());

  /**
   * Aplica a resposta do servidor (a verdade dele) ao cache da aula: posição/duração se esta observação não for
   * mais velha que a última aplicada; conclusão só se `comConclusao` (nenhum clique manual desde o envio).
   */
  const aplicarProgresso = useCallback(
    (lessonId: number, p: ProgressDto, observedAt: number, comConclusao: boolean) => {
      const anterior = ultimaObservacao.current.get(lessonId);
      const posicaoNova = anterior === undefined || observedAt >= anterior;
      if (posicaoNova) ultimaObservacao.current.set(lessonId, observedAt);
      if (!posicaoNova && !comConclusao) return;
      qc.setQueryData<LessonDetailDto>(['lesson', lessonId], (old) => {
        if (!old) return old;
        const next = { ...old };
        if (posicaoNova) {
          next.positionSec = p.positionSec;
          if (p.durationSec > 0) next.durationSec = p.durationSec;
        }
        if (comConclusao) next.completed = p.completed;
        return next;
      });
    },
    [qc],
  );

  // Reenvia a fila local (último progresso pendente de cada aula conhecida).
  const retryPending = useCallback(async () => {
    if (flushing.current) return;
    flushing.current = true;
    try {
      const manualAtStart = manualSeq.current;
      const falhaAtStart = falhaSeq.current;
      const { enviados, falhas } = await enviarPendentes(async (lessonId, body, observedAt) => {
        const p = await api.saveProgress(lessonId, body);
        aplicarProgresso(lessonId, p, observedAt, manualSeq.current === manualAtStart);
        // Um GET da aula que saiu antes deste envio traz o ponto velho: cancela o que estiver em voo (sem dados ainda,
        // o invalidate sozinho reaproveitaria essa busca) e busca de novo.
        await qc.cancelQueries({ queryKey: ['lesson', lessonId] });
        void qc.invalidateQueries({ queryKey: ['lesson', lessonId] });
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
        if (falhaSeq.current === falhaAtStart) {
          // Só anuncia sucesso se algo foi de fato enviado (fila vazia não prova que salvou).
          if (enviados > 0) toast.show({ message: 'Progresso salvo', tone: 'success' });
          setSaveFailed(false);
          setAttempt(0);
        } else {
          // Uma falha nova ocorreu durante este reenvio: o ponto dela não foi enviado; tenta de novo com backoff.
          setAttempt((a) => a + 1);
        }
      }
    } finally {
      flushing.current = false;
    }
  }, [qc, toast, aplicarProgresso]);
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

  // Foco e anúncio da aula (a casca não mexe no foco nesta rota: `data-route-focus="self"`). Regra, um mecanismo
  // por troca e só quando a aula da rota já está na tela (nunca com o título antigo do keepPreviousData):
  // - foco dentro do player (vídeo, barra): fica lá e a região viva anuncia "Aula: <título>";
  // - foco em outro lugar (ou perdido): vai para o h1, que é lido pelo leitor de tela; a região viva não repete.
  // A carga direta da aula (primeira entrada do histórico) não move o foco nem anuncia: o título da página basta.
  const location = useLocation();
  const cargaDireta = useRef(location.key === 'default');
  const tratada = useRef<number | null>(null);
  const playerArea = useRef<HTMLDivElement>(null);
  const tituloRef = useRef<HTMLHeadingElement>(null);
  const tituloAtual = dados?.title;
  const idAtual = dados?.id;
  const emTransicao = lessonQ.isPlaceholderData;
  useEffect(() => {
    if (idAtual === undefined || emTransicao || idAtual !== id || tratada.current === idAtual) return;
    const primeira = tratada.current === null;
    tratada.current = idAtual;
    if (primeira && cargaDireta.current) return;
    const ativo = document.activeElement;
    if (ativo && ativo !== document.body && playerArea.current?.contains(ativo)) {
      setAnuncio(`Aula: ${tituloAtual}`);
      return;
    }
    const h1 = tituloRef.current;
    if (!h1) return;
    if (!h1.hasAttribute('tabindex')) h1.setAttribute('tabindex', '-1');
    h1.focus();
  }, [idAtual, tituloAtual, emTransicao, id]);

  // Aula em tela (não a anterior mantida durante a transição): Desfazer usa a posição atual do player.
  const aulaNaTela = useRef<number | null>(null);
  aulaNaTela.current = emTransicao ? null : (idAtual ?? null);
  const posicaoAtual = (lessonId: number): { pos: number; dur: number } | null => {
    if (last.current.lessonId !== lessonId) return null;
    const v = videoRef.current;
    if (aulaNaTela.current === lessonId && v && Number.isFinite(v.duration) && v.duration > 0) {
      return { pos: v.currentTime, dur: v.duration };
    }
    return { pos: last.current.pos, dur: last.current.dur };
  };

  if (lessonQ.isPending) {
    return (
      <div className="lesson-page lesson-loading" aria-busy="true" data-route-focus="self">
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
    const observedAt = Date.now();
    try {
      const p = await api.saveProgress(target.id, { positionSec: pos, durationSec: dur, completed: want, observedAgoMs: idade(observedAt) });
      applyCompleted(qc, target.id, target.courseId, p.completed);
      aplicarProgresso(target.id, p, observedAt, true);
      if (p.completed !== want) {
        // O servidor ignorou o pedido (tinha algo mais novo): não finge sucesso; mostra o estado dele e avisa.
        toast.show({ message: 'Não foi possível alterar a conclusão. Tente de novo.', tone: 'error' });
        void qc.invalidateQueries({ queryKey: ['lesson', target.id] });
        void qc.invalidateQueries({ queryKey: ['course', target.courseId] });
        void qc.invalidateQueries({ queryKey: ['library'] });
        return false;
      }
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
  // Vai ao servidor a idade de `observedAt` (observedAgoMs): se ele já tiver algo mais novo, ignora e devolve o guardado.
  const save = async (lessonId: number, pos: number, dur: number, observedAt: number = Date.now()) => {
    const manualAtStart = manualSeq.current;
    try {
      const before = qc.getQueryData<LessonDetailDto>(['lesson', lessonId]);
      const p = await api.saveProgress(lessonId, { positionSec: pos, durationSec: dur, observedAgoMs: idade(observedAt) });
      const semClique = manualSeq.current === manualAtStart;
      aplicarProgresso(lessonId, p, observedAt, semClique);
      const courseOfLesson = before?.courseId ?? lesson.courseId;
      if (p.completed !== before?.completed) {
        void qc.invalidateQueries({ queryKey: ['course', courseOfLesson] });
        void qc.invalidateQueries({ queryKey: ['library'] });
      }
      // O servidor concluiu sozinho (passou de 90%) sem clique do usuário: avisa, com Desfazer.
      if (before && !before.completed && p.completed && semClique) {
        toast.show({
          message: 'Aula concluída automaticamente',
          action: {
            label: 'Desfazer',
            // Posição de agora (o usuário pode ter continuado assistindo depois do aviso), não a do aviso.
            onAction: () => {
              const atual = posicaoAtual(lessonId) ?? { pos: p.positionSec, dur: p.durationSec };
              void changeCompleted({ id: lessonId, courseId: courseOfLesson }, false, atual.pos, atual.dur);
            },
          },
        });
      }
      // Este envio é mais novo que o pendente gravado antes dele: descarta (o servidor ignoraria o pendente).
      const pend = lerPendente(lessonId);
      if (pend && pend.atualizadoEm <= observedAt) apagarPendente(lessonId);
      // A faixa de falha segue a falha em memória: salvou, some; o resto da fila vai em seguida.
      if (saveFailedRef.current) {
        toast.show({ message: 'Progresso salvo', tone: 'success' });
        setSaveFailed(false);
        setAttempt(0);
        if (listarPendentes().length > 0) void retryRef.current();
      }
    } catch (e) {
      // Recusa definitiva (aula removida, corpo inválido): guardar para reenviar não adianta.
      if (recusaDefinitiva(e)) return;
      salvarPendente(lessonId, { positionSec: pos, durationSec: dur, atualizadoEm: observedAt });
      falhaSeq.current += 1;
      saveFailedRef.current = true;
      setSaveFailed(true);
    }
  };

  const toggleCompleted = async () => {
    // Durante a troca de aula a tela ainda mostra a anterior: não age sobre ela.
    if (lessonQ.isPlaceholderData) return;
    const want = !lesson.completed;
    const own = last.current.lessonId === lesson.id;
    const pos = (own && last.current.pos) || lesson.positionSec;
    const dur = (own && last.current.dur) || lesson.durationSec || 0;
    await changeCompleted(lesson, want, pos, dur);
  };
  acoes.current.toggleCompleted = () => void toggleCompleted();

  // Um pendente local mais avançado (ainda não aceito pelo servidor) vale na retomada.
  const pendente = lerPendente(lesson.id);
  const pontoSalvo = pendente && pendente.positionSec > lesson.positionSec ? pendente.positionSec : lesson.positionSec;
  const startAt = lesson.completed && lesson.durationSec && pontoSalvo >= 0.9 * lesson.durationSec ? 0 : pontoSalvo;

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
    <div className="lesson-page" data-teatro={teatro} aria-busy={lessonQ.isPlaceholderData || undefined} data-route-focus="self">
      <div className="lesson-announcer visually-hidden" aria-live="polite" aria-atomic="true">
        {anuncio}
      </div>
      <div className="lesson-layout">
        <div className="lesson-main">
          <div className="lesson-player" ref={playerArea}>
            {lesson.missing ? (
              <Banner tone="warn">O arquivo desta aula não foi encontrado na pasta.</Banner>
            ) : (
              <VideoPlayer
                lessonId={lesson.id}
                src={`/media/${lesson.id}`}
                startAt={startAt}
                autoPlay={autoPlay}
                videoRef={videoRef}
                teatro={{ ativo: teatro, onToggle: alternarTeatro }}
                onProgress={(p, d, lessonId, observedAt) => {
                  last.current = { lessonId, pos: p, dur: d };
                  void save(lessonId, p, d, observedAt);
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
            <h1 className="lesson-title" ref={tituloRef}>
              {lesson.title}
            </h1>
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
            toggleDisabled={lessonQ.isPlaceholderData}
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
