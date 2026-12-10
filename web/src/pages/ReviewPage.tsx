import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { api } from '../api';
import { GroupView } from '../components/GroupView';
import { usePageTitle } from '../hooks/usePageTitle';

export function ReviewPage() {
  const id = Number(useParams().id);
  const navigate = useNavigate();
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ['course', id], queryFn: () => api.course(id) });
  const confirm = useMutation({
    mutationFn: () => api.confirm(id),
    onSuccess: async () => {
      await qc.invalidateQueries({ queryKey: ['library'] });
      navigate(`/curso/${id}`);
    },
  });
  usePageTitle(q.data ? `Revisar: ${q.data.name}` : 'Revisão de curso');
  if (q.isPending) return <p>Carregando…</p>;
  if (q.isError) return <p role="alert">Não foi possível carregar o curso.</p>;
  const c = q.data;
  return (
    <section>
      <Link to="/">← Cursos</Link>
      <h1>Revisar: {c.name}</h1>
      <p className="muted">Veja como o app interpretou a pasta. Confirmar só remove o selo "novo"; você pode estudar antes.</p>
      {c.warnings.map((w) => (
        <p key={w} role="status">⚠ {w}</p>
      ))}
      <button type="button" disabled={confirm.isPending || c.status === 'confirmado'} onClick={() => confirm.mutate()}>
        Confirmar
      </button>
      <GroupView group={c.root} />
    </section>
  );
}
