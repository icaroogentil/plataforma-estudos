import { useQuery } from '@tanstack/react-query';
import { Link, useParams } from 'react-router-dom';
import { api } from '../api';
import { GroupView } from '../components/GroupView';
import { ProgressBar } from '../components/ProgressBar';
import { usePageTitle } from '../hooks/usePageTitle';

export function CoursePage() {
  const id = Number(useParams().id);
  const q = useQuery({ queryKey: ['course', id], queryFn: () => api.course(id) });
  usePageTitle(q.data?.name ?? 'Curso');
  if (q.isPending) return <p>Carregando…</p>;
  if (q.isError) return <p role="alert">Não foi possível carregar o curso.</p>;
  const c = q.data;
  return (
    <section>
      <Link to="/">← Cursos</Link>
      <h1>{c.name}</h1>
      <p>
        {c.percent}% concluído ({c.completedLessons}/{c.totalLessons} aulas)
      </p>
      <ProgressBar percent={c.percent} label={`Progresso de ${c.name}`} />
      {c.missing ? <p role="alert">A pasta deste curso não foi encontrada.</p> : null}
      <GroupView group={c.root} />
    </section>
  );
}
