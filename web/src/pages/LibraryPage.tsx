import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useRef } from 'react';
import { api } from '../api';
import { Banner } from '../components/Banner';
import { Button } from '../components/Button';
import { ContinueHero } from '../components/ContinueHero';
import { CourseCard } from '../components/CourseCard';
import { ErrorState } from '../components/ErrorState';
import { ScanSummary } from '../components/ScanSummary';
import { Skeleton } from '../components/Skeleton';
import { pickContinueCourse } from '../continueCourse';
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

  const courses = library.data;
  const hero = courses ? pickContinueCourse(courses) : null;
  return (
    <section className="library">
      <header className="library-header">
        <h1>Cursos</h1>
        <Button variant="secondary" icon="refresh" loading={running || start.isPending} loadingLabel="Atualizando…" onClick={() => start.mutate()}>
          Atualizar
        </Button>
      </header>
      {running ? <Banner tone="info">Atualizando a biblioteca… você pode continuar estudando.</Banner> : null}
      {library.isPending ? (
        <div className="library-skeleton">
          <Skeleton label="Carregando cursos…" height={140} />
          <Skeleton height={120} />
          <Skeleton height={120} />
        </div>
      ) : null}
      {library.isError ? (
        <ErrorState title="Não foi possível carregar a biblioteca" description="Verifique a conexão com o servidor." onRetry={() => void library.refetch()} />
      ) : null}
      {courses?.length === 0 ? (
        <ErrorState
          alert={false}
          icon="folder"
          title="Nenhum curso encontrado na pasta configurada"
          description="Coloque as pastas dos cursos na pasta configurada no servidor e toque em Atualizar."
        />
      ) : null}
      {hero ? <ContinueHero course={hero} /> : null}
      {courses && courses.length > 0 ? (
        <section aria-labelledby="library-courses-heading">
          <h2 id="library-courses-heading" className="library-section-title">Seus cursos ({courses.length})</h2>
          <div className="course-grid">
            {courses.map((c) => (
              <CourseCard key={c.id} course={c} />
            ))}
          </div>
        </section>
      ) : null}
      <ScanSummary scan={scan.data} onRetry={() => start.mutate()} />
    </section>
  );
}
