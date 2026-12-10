import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type { FastifyInstance } from 'fastify';
import type { CourseTreeDto, LessonDetailDto, LibraryCourseDto, ProgressDto } from '../shared/dto';
import { buildApp } from './app';
import { ScanService } from './scan/service';
import { openDb } from './store/db';

let root: string;
let app: FastifyInstance;
let scan: ScanService;

const mod = () => path.join(root, 'Curso Exemplo', 'Módulo 01');

beforeEach(async () => {
  root = fs.mkdtempSync(path.join(os.tmpdir(), 'app-'));
  fs.mkdirSync(path.join(mod(), 'Materiais do Módulo 01'), { recursive: true });
  fs.writeFileSync(path.join(mod(), 'M01V01 - Introdução.mp4'), '0123456789');
  fs.writeFileSync(path.join(mod(), 'M01V02 - Segunda aula.mp4'), 'abcdefghijklmnop');
  fs.writeFileSync(path.join(mod(), 'Materiais do Módulo 01', 'M01V02 Roteiro.pdf'), '%PDF-fake');
  fs.writeFileSync(path.join(mod(), 'Materiais do Módulo 01', 'Faixa.mp3'), 'ID3fake');
  fs.writeFileSync(path.join(mod(), 'Materiais do Módulo 01', 'Pacote.apkg'), 'apkg');

  const db = openDb(':memory:');
  scan = new ScanService({ root, db, probe: { probe: async () => ({ durationSec: 100, indexAtEnd: false }) } });
  app = await buildApp({ db, scan, coursesRoot: root });
  await scan.run();
});
afterEach(async () => {
  await app.close();
  fs.rmSync(root, { recursive: true, force: true });
});

const json = async <T>(url: string): Promise<T> => (await app.inject({ method: 'GET', url })).json() as T;

describe('API', () => {
  it('lista a biblioteca e a árvore do curso', async () => {
    const lib = await json<LibraryCourseDto[]>('/api/library');
    expect(lib).toHaveLength(1);
    expect(lib[0]).toMatchObject({ name: 'Curso Exemplo', status: 'novo', percent: 0, totalLessons: 2 });
    const tree = await json<CourseTreeDto>(`/api/courses/${lib[0].id}`);
    expect(tree.root.groups[0].lessons.map((l) => l.title)).toEqual(['Introdução', 'Segunda aula']);
    expect((await app.inject({ method: 'GET', url: '/api/courses/999' })).statusCode).toBe(404);
  });

  it('serve vídeo com Range e rejeita ids inválidos', async () => {
    const full = await app.inject({ method: 'GET', url: '/media/1' });
    expect(full.statusCode).toBe(200);
    expect(full.body).toBe('0123456789');

    const part = await app.inject({ method: 'GET', url: '/media/1', headers: { range: 'bytes=2-5' } });
    expect(part.statusCode).toBe(206);
    expect(part.body).toBe('2345');
    expect(part.headers['content-range']).toBe('bytes 2-5/10');

    expect((await app.inject({ method: 'GET', url: '/media/1', headers: { range: 'bytes=99-' } })).statusCode).toBe(416);
    expect((await app.inject({ method: 'GET', url: '/media/999' })).statusCode).toBe(404);
    expect((await app.inject({ method: 'GET', url: '/media/abc' })).statusCode).toBe(404);
    expect((await app.inject({ method: 'GET', url: '/media/..%2F..%2Fsegredo' })).statusCode).toBe(404);
  });

  it('serve anexos com o tipo e a disposição certos', async () => {
    const lesson = await json<LessonDetailDto>('/api/lessons/2');
    expect(lesson.attachments.map((a) => a.name)).toEqual(['M01V02 Roteiro.pdf']);
    const pdf = await app.inject({ method: 'GET', url: `/files/${lesson.attachments[0].id}` });
    expect(pdf.headers['content-type']).toBe('application/pdf');
    expect(String(pdf.headers['content-disposition'])).toMatch(/^inline;/);

    const groupAtt = Object.fromEntries(lesson.groupAttachments.map((a) => [a.name, a]));
    const mp3 = await app.inject({ method: 'GET', url: `/files/${groupAtt['Faixa.mp3'].id}`, headers: { range: 'bytes=0-2' } });
    expect(mp3.statusCode).toBe(206);
    expect(mp3.headers['content-type']).toBe('audio/mpeg');
    const apkg = await app.inject({ method: 'GET', url: `/files/${groupAtt['Pacote.apkg'].id}` });
    expect(String(apkg.headers['content-disposition'])).toMatch(/^attachment;/);
    expect((await app.inject({ method: 'GET', url: '/files/999' })).statusCode).toBe(404);
  });

  it('grava progresso, conclui automaticamente e atualiza a biblioteca', async () => {
    const put = await app.inject({ method: 'PUT', url: '/api/progress/1', payload: { positionSec: 95, durationSec: 100 } });
    expect(put.statusCode).toBe(200);
    expect(put.json<ProgressDto>().completed).toBe(true);
    const lib = await json<LibraryCourseDto[]>('/api/library');
    expect(lib[0].percent).toBe(50);
    expect(lib[0].continueLessonId).toBe(2);

    const manual = await app.inject({
      method: 'PUT',
      url: '/api/progress/1',
      payload: { positionSec: 95, durationSec: 100, completed: false },
    });
    expect(manual.json<ProgressDto>().completed).toBe(false);
  });

  it('valida o corpo do progresso e a aula', async () => {
    const bad = await app.inject({ method: 'PUT', url: '/api/progress/1', payload: { positionSec: 'x', durationSec: 1 } });
    expect(bad.statusCode).toBe(400);
    const neg = await app.inject({ method: 'PUT', url: '/api/progress/1', payload: { positionSec: -1, durationSec: 1 } });
    expect(neg.statusCode).toBe(400);
    const none = await app.inject({ method: 'PUT', url: '/api/progress/999', payload: { positionSec: 1, durationSec: 1 } });
    expect(none.statusCode).toBe(404);
  });

  it('aceita clientUpdatedAt opcional, valida e ignora gravação mais antiga', async () => {
    const put = (payload: unknown) => app.inject({ method: 'PUT', url: '/api/progress/1', payload: payload as object });
    for (const bad of [-1, 'x', null, Number.MAX_VALUE * 10]) {
      expect((await put({ positionSec: 1, durationSec: 100, clientUpdatedAt: bad })).statusCode).toBe(400);
    }
    const novo = await put({ positionSec: 60, durationSec: 100, clientUpdatedAt: Date.now() });
    expect(novo.statusCode).toBe(200);
    const velho = await put({ positionSec: 5, durationSec: 100, clientUpdatedAt: Date.now() - 86_400_000 });
    expect(velho.statusCode).toBe(200);
    expect(velho.json<ProgressDto>()).toEqual({ positionSec: 60, durationSec: 100, completed: false });
    expect((await json<LessonDetailDto>('/api/lessons/1')).positionSec).toBe(60);
  });

  it('mantém o progresso quando um arquivo é renomeado e a pasta é atualizada', async () => {
    await app.inject({ method: 'PUT', url: '/api/progress/1', payload: { positionSec: 20, durationSec: 100, completed: true } });
    fs.renameSync(path.join(mod(), 'M01V01 - Introdução.mp4'), path.join(mod(), 'M01V01 - Abertura.mp4'));

    const started = await app.inject({ method: 'POST', url: '/api/scan' });
    expect(started.statusCode).toBe(202);
    await scan.run();

    const lesson = await json<LessonDetailDto>('/api/lessons/1');
    expect(lesson.title).toBe('Abertura');
    expect(lesson.completed).toBe(true);
    expect((await json<LibraryCourseDto[]>('/api/library'))[0].totalLessons).toBe(2);
  });

  it('confirma o curso novo e expõe o estado da varredura', async () => {
    const [course] = await json<LibraryCourseDto[]>('/api/library');
    expect((await app.inject({ method: 'POST', url: `/api/courses/${course.id}/confirm` })).statusCode).toBe(200);
    expect((await json<LibraryCourseDto[]>('/api/library'))[0].status).toBe('confirmado');
    expect((await app.inject({ method: 'POST', url: '/api/courses/999/confirm' })).statusCode).toBe(404);

    const status = await json<{ running: boolean; result: { courses: number } | null }>('/api/scan');
    expect(status.running).toBe(false);
    expect(status.result?.courses).toBe(1);
  });

  it('aceita somente ids decimais estritos', async () => {
    const get = async (url: string) => (await app.inject({ method: 'GET', url })).statusCode;
    for (const url of ['/media/0x1', '/media/1%20', '/media/01x', '/files/0x1', '/api/lessons/0x1', '/api/courses/1e0']) {
      expect(await get(url), url).toBe(404);
    }
    expect(await get('/media/1')).toBe(200);
  });
});
