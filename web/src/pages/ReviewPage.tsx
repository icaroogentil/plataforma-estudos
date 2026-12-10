import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link, useNavigate, useParams } from 'react-router-dom';
import type { CourseTreeDto, TreeGroupDto, TreeLessonDto } from '../../../shared/dto';
import { api } from '../api';
import { Button, buttonClassName } from '../components/Button';
import { ErrorState } from '../components/ErrorState';
import { Icon } from '../components/Icon';
import { ReviewSummary } from '../components/ReviewSummary';
import { ReviewTree } from '../components/ReviewTree';
import { ReviewWarnings } from '../components/ReviewWarnings';
import { Skeleton } from '../components/Skeleton';
import { useToast } from '../components/Toast';
import { usePageTitle } from '../hooks/usePageTitle';
import '../styles/review.css';

function allLessons(g: TreeGroupDto): TreeLessonDto[] {
  return [...g.lessons, ...g.groups.flatMap(allLessons)];
}

/** Aula do "Estudar": a primeira disponível ainda não concluída; senão, a primeira disponível. */
function firstLesson(root: TreeGroupDto): TreeLessonDto | null {
  const available = allLessons(root).filter((l) => !l.missing);
  return available.find((l) => !l.completed) ?? available[0] ?? null;
}

function ReviewView({ course }: { course: CourseTreeDto }) {
  const navigate = useNavigate();
  const qc = useQueryClient();
  const toast = useToast();
  const id = course.id;
  const confirm = useMutation({
    mutationFn: () => api.confirm(id),
    onSuccess: async () => {
      await Promise.all([qc.invalidateQueries({ queryKey: ['library'] }), qc.invalidateQueries({ queryKey: ['course', id] })]);
      toast.show({ message: 'Curso confirmado', tone: 'success' });
      navigate(`/curso/${id}`);
    },
    onError: () => toast.show({ message: 'Não foi possível confirmar. Tente de novo.', tone: 'error' }),
  });
  const first = firstLesson(course.root);
  const confirmed = course.status === 'confirmado';

  return (
    <div className="review">
      <Link to="/" className="review-back">
        <Icon name="arrow-left" size={18} /> Cursos
      </Link>
      <h1 className="review-title">Revisar: {course.name}</h1>
      <p className="review-intro">Veja como as pastas foram interpretadas. Confirmar só remove o selo "Novo"; você pode estudar antes.</p>
      <ReviewSummary root={course.root} />
      <ReviewWarnings warnings={course.warnings} />
      <ReviewTree root={course.root} />
      <p className="review-help">
        Algo errado? Ajuste com <code>npm run ajustes</code> e atualize a biblioteca.
      </p>
      <div className="review-actions">
        {first ? (
          <Link to={`/aula/${first.id}`} className={buttonClassName({ variant: 'secondary', block: true })}>
            <Icon name="play" size={20} /> Estudar
          </Link>
        ) : null}
        {confirmed ? (
          <Button variant="primary" icon="check" disabled>
            Já confirmado
          </Button>
        ) : (
          <Button variant="primary" icon="check" loading={confirm.isPending} loadingLabel="Confirmando…" onClick={() => confirm.mutate()}>
            Confirmar
          </Button>
        )}
      </div>
    </div>
  );
}

export function ReviewPage() {
  const id = Number(useParams().id);
  const q = useQuery({ queryKey: ['course', id], queryFn: () => api.course(id) });
  usePageTitle(q.data ? `Revisar: ${q.data.name}` : 'Revisão de curso');
  if (q.isPending) {
    return (
      <div className="review">
        <Skeleton variant="text" width="60%" height={32} label="Carregando o curso…" />
        <Skeleton height={72} />
        <Skeleton height={160} />
      </div>
    );
  }
  if (q.isError) {
    return (
      <ErrorState title="Não foi possível carregar o curso" description="Verifique a conexão e tente de novo." onRetry={() => void q.refetch()} />
    );
  }
  return <ReviewView course={q.data} />;
}
