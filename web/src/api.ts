import type {
  CourseTreeDto,
  LessonDetailDto,
  LibraryCourseDto,
  ProgressDto,
  SaveProgressBody,
  ScanStatusDto,
} from '../../shared/dto';

async function request<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, init);
  if (!res.ok) throw new Error(`${res.status} ${res.statusText}`);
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
