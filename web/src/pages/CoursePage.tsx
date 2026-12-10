import { useQuery } from '@tanstack/react-query';
import { useEffect, useMemo, useState } from 'react';
import { Link, useLocation, useParams } from 'react-router-dom';
import type { CourseTreeDto, TreeGroupDto, TreeLessonDto } from '../../../shared/dto';
import { api } from '../api';
import { Badge } from '../components/Badge';
import { Banner } from '../components/Banner';
import { buttonClassName } from '../components/Button';
import { ErrorState } from '../components/ErrorState';
import { Icon } from '../components/Icon';
import { LessonRow } from '../components/LessonRow';
import { ModuleSection } from '../components/ModuleSection';
import { ProgressBar } from '../components/ProgressBar';
import { SegmentedProgress } from '../components/SegmentedProgress';
import { Skeleton } from '../components/Skeleton';
import { AttachmentList } from '../components/AttachmentList';
import { countResults, filterTree, findLesson, groupStats, indexTree, lessonPosition, moduleSegments, remainingSec } from '../courseTree';
import { formatRestante } from '../format';
import { usePageTitle } from '../hooks/usePageTitle';
import { CourseToolbar } from '../components/CourseToolbar';
import { lerAbertos, lerOcultarConcluidas, salvarAbertos, salvarOcultarConcluidas } from '../prefs';

/** Mais módulos que isso: o mapa vira só a barra contínua (segmentos viram ruído). */
const MAX_SEGMENTOS = 30;

function allLessons(g: TreeGroupDto): TreeLessonDto[] {
  return [...g.lessons, ...g.groups.flatMap(allLessons)];
}

interface Target {
  lesson: TreeLessonDto;
  mode: 'continuar' | 'comecar' | 'rever';
}

/** Escolhe a aula do botão principal. `preferredId` vem do cache da Biblioteca. */
function pickTarget(course: CourseTreeDto, preferredId: number | null | undefined): Target | null {
  const available = allLessons(course.root).filter((l) => !l.missing);
  if (available.length === 0) return null;
  const started = available.some((l) => l.completed || l.positionSec > 0);
  if (!started) return { lesson: available[0], mode: 'comecar' };
  if (available.every((l) => l.completed)) return { lesson: available[0], mode: 'rever' };
  const preferred = preferredId == null ? undefined : available.find((l) => l.id === preferredId);
  return {
    lesson: preferred ?? available.find((l) => !l.completed) ?? available[0],
    mode: 'continuar',
  };
}

/** Ids dos grupos do caminho até a aula (sem a raiz): o módulo e os ancestrais. */
function pathIds(root: TreeGroupDto, lessonId: number): number[] {
  return (
    findLesson(root, lessonId)
      ?.path.slice(1)
      .map((g) => g.id) ?? []
  );
}

/** Ids do grupo `id` e de seus ancestrais (sem a raiz); vazio se não existir. */
function groupPath(root: TreeGroupDto, id: number): number[] {
  const walk = (g: TreeGroupDto, trail: number[]): number[] | null => {
    for (const sub of g.groups) {
      const here = [...trail, sub.id];
      if (sub.id === id) return here;
      const r = walk(sub, here);
      if (r) return r;
    }
    return null;
  };
  return walk(root, []) ?? [];
}

function allGroupIds(g: TreeGroupDto): number[] {
  return g.groups.flatMap((sub) => [sub.id, ...allGroupIds(sub)]);
}

function CourseView({ course }: { course: CourseTreeDto }) {
  const library = useQuery({ queryKey: ['library'], queryFn: api.library });
  const { hash } = useLocation();
  const root = course.root;
  const stats = useMemo(() => groupStats(root), [root]);
  const rem = useMemo(() => remainingSec(root), [root]);
  const segments = useMemo(() => moduleSegments(root), [root]);

  const hasLessons = stats.total > 0;
  const preferred = library.data?.find((c) => c.id === course.id)?.continueLessonId;
  const target = useMemo(() => pickTarget(course, preferred), [course, preferred]);
  const currentId = target?.mode === 'continuar' ? target.lesson.id : undefined;
  const waitingLibrary = library.isPending && hasLessons;

  // Módulos abertos: o salvo; sem nada salvo, o caminho da aula a continuar.
  const [salvo, setSalvo] = useState<number[] | null>(() => lerAbertos(course.id));
  const [viuToggle, setViuToggle] = useState(false);
  const hashId = useMemo(() => {
    const m = /^#m-(\d+)$/.exec(hash);
    return m ? Number(m[1]) : null;
  }, [hash]);
  const padrao = useMemo(() => (target ? pathIds(root, target.lesson.id) : []), [root, target]);
  const base = salvo ?? padrao;
  const abertos = useMemo(
    () => (hashId !== null && !viuToggle ? [...new Set([...base, ...groupPath(root, hashId)])] : base),
    [base, hashId, viuToggle, root],
  );

  // Busca e filtros: só a lista é filtrada; cabeçalho, Continuar e mapa usam a árvore completa.
  const [texto, setTexto] = useState('');
  const [ocultarConcluidas, setOcultarConcluidas] = useState(() => lerOcultarConcluidas(course.id));
  const buscando = texto.trim() !== '';
  const filtrando = buscando || ocultarConcluidas;
  const visible = useMemo(() => filterTree(root, { texto, ocultarConcluidas }), [root, texto, ocultarConcluidas]);
  const index = useMemo(() => indexTree(root), [root]);
  const resultados = useMemo(() => (buscando ? countResults(visible) : null), [buscando, visible]);
  const vazio = filtrando && countResults(visible) === 0;
  const termo = buscando ? texto.trim() : undefined;

  // Durante a busca todos os módulos com resultado ficam abertos; fechar um vale só para a busca.
  const [fechadosNaBusca, setFechadosNaBusca] = useState<number[]>([]);
  const mudarTexto = (t: string) => {
    setTexto(t);
    setFechadosNaBusca([]);
  };
  const aberto = (id: number) => (buscando ? !fechadosNaBusca.includes(id) : abertos.includes(id));
  const alternar = (id: number) => {
    if (buscando) {
      setFechadosNaBusca((f) => (f.includes(id) ? f.filter((x) => x !== id) : [...f, id]));
      return;
    }
    const next = abertos.includes(id) ? abertos.filter((x) => x !== id) : [...abertos, id];
    setSalvo(next);
    setViuToggle(true);
    salvarAbertos(course.id, next);
  };
  const definirAbertos = (ids: number[]) => {
    setSalvo(ids);
    setViuToggle(true);
    salvarAbertos(course.id, ids);
  };
  const mudarOcultar = (ligado: boolean) => {
    setOcultarConcluidas(ligado);
    salvarOcultarConcluidas(course.id, ligado);
  };
  const limparFiltros = () => {
    mudarTexto('');
    mudarOcultar(false);
  };

  // Âncora: rola até o módulo depois que ele está no DOM.
  useEffect(() => {
    if (hashId === null || waitingLibrary) return;
    document.getElementById(`m-${hashId}`)?.scrollIntoView?.({ block: 'start' });
  }, [hashId, waitingLibrary]);

  const found = target ? findLesson(root, target.lesson.id) : null;
  const pos = target ? lessonPosition(root, target.lesson.id) : null;
  const percent = Math.round(course.percent);
  const finished = target?.mode === 'rever';
  const label = target?.mode === 'comecar' ? 'Começar curso' : target?.mode === 'rever' ? 'Rever do início' : 'Continuar';
  const where = [pos?.module?.name ?? found?.group.name, pos ? `Aula ${pos.indexInModule}` : null, target?.lesson.title]
    .filter(Boolean)
    .join(' · ');
  const valueText = `${percent}%, ${course.completedLessons} de ${course.totalLessons} aulas`;

  return (
    <div className="course">
      {course.missing ? (
        <Banner tone="danger">
          A pasta deste curso não foi encontrada. Seu progresso está guardado. Se você moveu a pasta, atualize a biblioteca.
        </Banner>
      ) : null}
      <header className="course-header">
        <h1 className="course-title">{course.name}</h1>
        {hasLessons ? (
          <>
            <p className="course-numbers">
              <span>
                {percent}% · {course.completedLessons} de {course.totalLessons} aulas
              </span>
              {finished ? (
                <Badge tone="accent" icon="check">
                  Curso concluído
                </Badge>
              ) : null}
              {!rem.unknown && rem.seconds > 0 ? (
                <span className="course-remaining">Faltam {formatRestante(rem.seconds)}</span>
              ) : null}
            </p>
            {segments.length > MAX_SEGMENTOS ? (
              <ProgressBar percent={course.percent} size="lg" label={`Progresso de ${course.name}`} valueText={valueText} />
            ) : (
              <>
                <div className="visually-hidden">
                  <ProgressBar percent={course.percent} label={`Progresso de ${course.name}`} valueText={valueText} />
                </div>
                <div aria-hidden="true">
                  <SegmentedProgress segments={segments} currentId={found?.module?.id ?? found?.group.id} />
                </div>
              </>
            )}
            {waitingLibrary ? (
              <Skeleton height={48} className="course-cta-skeleton" />
            ) : target ? (
              <Link
                to={`/aula/${target.lesson.id}`}
                className={buttonClassName({
                  variant: finished ? 'secondary' : 'primary',
                  className: 'course-cta',
                })}
              >
                <Icon name="play" size={20} />
                <span className="course-cta-text">
                  <span className="course-cta-label">{label}</span>
                  {where ? <span className="course-cta-where">{where}</span> : null}
                </span>
              </Link>
            ) : null}
          </>
        ) : (
          <p className="course-numbers">Este curso não tem aulas, só materiais.</p>
        )}
      </header>

      {waitingLibrary ? (
        <div className="course-list">
          <Skeleton height={44} />
          <Skeleton height={44} />
          <Skeleton height={44} />
        </div>
      ) : (
        <>
          <CourseToolbar
            texto={texto}
            onTexto={mudarTexto}
            resultados={resultados}
            ocultarConcluidas={ocultarConcluidas}
            onOcultarConcluidas={mudarOcultar}
            onExpandirTudo={() => definirAbertos(allGroupIds(root))}
            onRecolherTudo={() => definirAbertos([])}
          />
          {vazio ? (
            <div className="course-empty">
              <p>
                {buscando
                  ? `Nenhum resultado para “${texto.trim()}”.`
                  : 'Todas as aulas deste curso estão concluídas e ocultas.'}
              </p>
              <button type="button" className={buttonClassName({ variant: 'secondary' })} onClick={limparFiltros}>
                Limpar filtros
              </button>
            </div>
          ) : (
            <div className="course-list">
              {visible.lessons.length > 0 ? (
                <ul className="lesson-list">
                  {visible.lessons.map((l, i) => (
                    <LessonRow
                      key={l.id}
                      lesson={l}
                      number={index.numbers.get(l.id) ?? i + 1}
                      current={l.id === currentId}
                      highlight={termo}
                    />
                  ))}
                </ul>
              ) : null}
              <AttachmentList attachments={visible.attachments} title="Materiais do curso" highlight={termo} />
              {visible.groups.map((g) => (
                <ModuleSection
                  key={g.id}
                  group={g}
                  isOpen={aberto}
                  onToggle={alternar}
                  currentLessonId={currentId}
                  highlight={termo}
                  index={index}
                />
              ))}
            </div>
          )}
        </>
      )}
    </div>
  );
}

export function CoursePage() {
  const id = Number(useParams().id);
  const q = useQuery({
    queryKey: ['course', id],
    queryFn: () => api.course(id),
  });
  usePageTitle(q.data?.name ?? 'Curso');
  if (q.isPending) {
    return (
      <div className="course">
        <Skeleton variant="text" width="60%" height={32} label="Carregando curso…" />
        <Skeleton height={10} />
        <Skeleton height={48} />
        <Skeleton height={56} />
        <Skeleton height={56} />
      </div>
    );
  }
  if (q.isError) {
    return (
      <ErrorState
        title="Não foi possível carregar o curso."
        description="Verifique a conexão com o servidor e tente de novo."
        onRetry={() => void q.refetch()}
      />
    );
  }
  return <CourseView key={id} course={q.data} />;
}
