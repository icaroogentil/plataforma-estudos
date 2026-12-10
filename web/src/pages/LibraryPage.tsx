import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useRef } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../api';
import { ProgressBar } from '../components/ProgressBar';
import { usePageTitle } from '../hooks/usePageTitle';

export function LibraryPage() {
  usePageTitle('Cursos');
  const qc = useQueryClient();
  const library = useQuery({ queryKey: ['library'], queryFn: api.library });
  const scan = useQuery({
    queryKey: ['scan'],
    queryFn: api.scanStatus,
    refetchInterval: (query) => (query.state.data?.running ? 1500 : false),
  });
  const start = useMutation({
    mutationFn: api.startScan,
    onSuccess: () => qc.invalidateQueries({ queryKey: ['scan'] }),
  });

  const running = scan.data?.running ?? false;
  const finishedAt = scan.data?.finishedAt;
  const seen = useRef<{ value: number | null | undefined } | null>(null);
  useEffect(() => {
    if (scan.data === undefined) return;
    if (seen.current && seen.current.value !== finishedAt) void qc.invalidateQueries({ queryKey: ['library'] });
    seen.current = { value: finishedAt };
  }, [scan.data, finishedAt, qc]);

  const result = scan.data?.result;
  return (
    <section>
      <header className="lesson-nav">
        <h1>Cursos</h1>
        <button type="button" disabled={running || start.isPending} onClick={() => start.mutate()}>
          {running ? 'Atualizando…' : 'Atualizar'}
        </button>
      </header>
      {scan.data?.error ? <p role="alert">Falha na varredura: {scan.data.error}</p> : null}
      {result?.warnings.map((w) => (
        <p key={w} role="status">⚠ {w}</p>
      ))}
      {result?.info.map((i) => (
        <p key={i} className="muted">{i}</p>
      ))}
      {library.isPending ? <p>Carregando…</p> : null}
      {library.isError ? <p role="alert">Não foi possível carregar a biblioteca.</p> : null}
      {library.data?.length === 0 ? <p>Nenhum curso encontrado na pasta configurada.</p> : null}
      <ul className="cards">
        {library.data?.map((c) => (
          <li key={c.id} className="card">
            <h2>{c.name}</h2>
            {c.status === 'novo' ? (
              <Link to={`/revisao/${c.id}`} className="badge">Novo</Link>
            ) : null}
            {c.missing ? <span className="badge warn">pasta ausente</span> : null}
            <ProgressBar percent={c.percent} label={`Progresso de ${c.name}`} />
            <span>{c.percent}%</span>
            <span className="muted">
              {c.completedLessons}/{c.totalLessons} aulas
            </span>
            <Link to={`/curso/${c.id}`}>Abrir curso</Link>
            {c.continueLessonId ? <Link to={`/aula/${c.continueLessonId}`}>Continuar</Link> : null}
          </li>
        ))}
      </ul>
    </section>
  );
}
