import type {
  CourseTreeDto,
  LessonDetailDto,
  LibraryCourseDto,
  ProgressDto,
  SaveProgressBody,
  ScanStatusDto,
} from '../../shared/dto';

/** Resposta HTTP de erro; `status` separa recusa do servidor (4xx) de falha de rede (TypeError do fetch). */
export class HttpError extends Error {
  readonly status: number;
  constructor(status: number, statusText: string) {
    super(`${status} ${statusText}`);
    this.name = 'HttpError';
    this.status = status;
  }
}

/** O servidor recusou de vez (4xx, exceto 408 e 429): repetir o mesmo pedido não adianta. */
export function recusaDefinitiva(e: unknown): boolean {
  return e instanceof HttpError && e.status >= 400 && e.status < 500 && e.status !== 408 && e.status !== 429;
}

async function request<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, init);
  if (!res.ok) throw new HttpError(res.status, res.statusText);
  return res.json() as Promise<T>;
}

export const api = {
  library: () => request<LibraryCourseDto[]>('/api/library'),
  course: (id: number) => request<CourseTreeDto>(`/api/courses/${id}`),
  lesson: (id: number) => request<LessonDetailDto>(`/api/lessons/${id}`),
  saveProgress: (lessonId: number, body: SaveProgressBody) =>
    request<ProgressDto>(`/api/progress/${lessonId}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      keepalive: true,
    }),
  startScan: () => request<{ started: boolean }>('/api/scan', { method: 'POST' }),
  scanStatus: () => request<ScanStatusDto>('/api/scan'),
  confirm: (id: number) => request<{ ok: boolean }>(`/api/courses/${id}/confirm`, { method: 'POST' }),
};
