// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest';
import { fireEvent, screen, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { renderRoute } from '../test-utils';
import { LessonPage } from './LessonPage';

const lesson = {
  id: 2,
  courseId: 5,
  courseName: 'Curso Exemplo',
  groupName: 'Módulo 01',
  title: 'Segunda aula',
  durationSec: 600,
  missing: false,
  positionSec: 120,
  completed: false,
  attachments: [{ id: 11, name: 'Roteiro.pdf', kind: 'pdf', size: 100 }],
  groupAttachments: [{ id: 12, name: 'Pacote.apkg', kind: 'arquivo', size: 100 }],
  prevId: 1,
  nextId: 3,
};
const course = {
  id: 5,
  name: 'Curso Exemplo',
  status: 'confirmado',
  missing: false,
  percent: 0,
  totalLessons: 3,
  completedLessons: 0,
  warnings: [],
  root: { id: 1, name: 'Curso Exemplo', kind: 'normal', lessons: [], attachments: [], groups: [] },
};

function stubFetch() {
  const calls: { url: string; init?: RequestInit }[] = [];
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string, init?: RequestInit) => {
      calls.push({ url, init });
      const ok = (body: unknown) => ({ ok: true, status: 200, statusText: 'OK', json: async () => body });
      if (url === '/api/lessons/2') return ok(lesson);
      if (url === '/api/courses/5') return ok(course);
      if (url === '/api/progress/2') return ok({ positionSec: 120, durationSec: 600, completed: true });
      return { ok: false, status: 404, statusText: 'Not Found', json: async () => ({}) };
    }),
  );
  return calls;
}

describe('LessonPage', () => {
  it('mostra o player, os anexos e a navegação', async () => {
    stubFetch();
    renderRoute(<LessonPage />, '/aula/:id', '/aula/2');
    expect(await screen.findByRole('heading', { name: 'Segunda aula' })).toBeInTheDocument();
    expect(document.querySelector('video')).toHaveAttribute('src', '/media/2');
    expect(screen.getByRole('link', { name: 'Roteiro.pdf' })).toHaveAttribute('href', '/files/11');
    expect(screen.getByRole('link', { name: 'Pacote.apkg' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Anterior/ })).toHaveAttribute('href', '/aula/1');
    expect(screen.getByRole('link', { name: /Próxima/ })).toHaveAttribute('href', '/aula/3');
  });

  it('marca como concluída enviando completed=true', async () => {
    const calls = stubFetch();
    renderRoute(<LessonPage />, '/aula/:id', '/aula/2');
    fireEvent.click(await screen.findByRole('button', { name: 'Marcar como concluída' }));
    await waitFor(() => {
      const put = calls.find((c) => c.url === '/api/progress/2');
      expect(put).toBeDefined();
      expect(JSON.parse(String(put!.init!.body))).toEqual({ positionSec: 120, durationSec: 600, completed: true });
    });
    expect(await screen.findByRole('button', { name: 'Desmarcar como concluída' })).toBeInTheDocument();
  });
});
