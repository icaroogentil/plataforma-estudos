import fs from 'node:fs';
import Fastify, { type FastifyInstance, type FastifyReply } from 'fastify';
import fastifyStatic from '@fastify/static';
import type { SaveProgressBody } from '../shared/dto';
import { buildFileResponse } from './media/file-response';
import { contentTypeFor, dispositionFor } from './media/mime';
import { resolveSafe } from './media/paths';
import type { ScanService } from './scan/service';
import { confirmCourse } from './store/courses';
import type { Db } from './store/db';
import { getAttachmentFile, getCourseTree, getLessonDetail, getLessonFile, getLibrary } from './store/library';
import { saveProgress } from './store/progress';

export interface AppDeps {
  db: Db;
  scan: ScanService;
  coursesRoot: string;
  webDist?: string;
  logFile?: string;
}

const idParam = (v: unknown): number | null => {
  if (typeof v !== 'string' || !/^\d+$/.test(v)) return null;
  const n = Number(v);
  return Number.isSafeInteger(n) && n > 0 ? n : null;
};

function parseProgressBody(raw: unknown): SaveProgressBody | null {
  if (raw === null || typeof raw !== 'object') return null;
  const o = raw as Record<string, unknown>;
  const ok = (x: unknown): x is number => typeof x === 'number' && Number.isFinite(x) && x >= 0;
  if (!ok(o.positionSec) || !ok(o.durationSec)) return null;
  if (o.completed !== undefined && typeof o.completed !== 'boolean') return null;
  if (o.clientUpdatedAt !== undefined && !ok(o.clientUpdatedAt)) return null;
  const body: SaveProgressBody = { positionSec: o.positionSec, durationSec: o.durationSec, completed: o.completed };
  if (o.clientUpdatedAt !== undefined) body.clientUpdatedAt = o.clientUpdatedAt;
  return body;
}

export async function buildApp(deps: AppDeps): Promise<FastifyInstance> {
  const { db, scan, coursesRoot, webDist, logFile } = deps;
  const app = Fastify({ logger: logFile ? { level: 'info', file: logFile } : false });

  const safeAbs = (dirName: string, relPath: string): string | null => {
    try {
      return resolveSafe(coursesRoot, dirName, relPath);
    } catch {
      return null;
    }
  };

  const serve = async (
    reply: FastifyReply,
    rangeHeader: string | undefined,
    abs: string | null,
    opts: { contentType: string; disposition?: string },
  ) => {
    if (!abs) return reply.code(404).send({ error: 'arquivo não encontrado' });
    const r = await buildFileResponse(rangeHeader, abs, opts);
    reply.code(r.status).headers(r.headers);
    return reply.send(r.body);
  };

  app.get('/api/library', async () => getLibrary(db));

  app.get('/api/courses/:id', async (req, reply) => {
    const id = idParam((req.params as { id: string }).id);
    const tree = id ? getCourseTree(db, id) : null;
    if (!tree) return reply.code(404).send({ error: 'curso não encontrado' });
    return tree;
  });

  app.post('/api/courses/:id/confirm', async (req, reply) => {
    const id = idParam((req.params as { id: string }).id);
    if (!id || !confirmCourse(db, id)) return reply.code(404).send({ error: 'curso não encontrado' });
    return { ok: true };
  });

  app.get('/api/lessons/:id', async (req, reply) => {
    const id = idParam((req.params as { id: string }).id);
    const lesson = id ? getLessonDetail(db, id) : null;
    if (!lesson) return reply.code(404).send({ error: 'aula não encontrada' });
    return lesson;
  });

  app.put('/api/progress/:lessonId', async (req, reply) => {
    const id = idParam((req.params as { lessonId: string }).lessonId);
    if (!id || !getLessonFile(db, id)) return reply.code(404).send({ error: 'aula não encontrada' });
    const body = parseProgressBody(req.body);
    if (!body) return reply.code(400).send({ error: 'corpo inválido' });
    return saveProgress(db, id, body, Date.now());
  });

  app.post('/api/scan', async (_req, reply) => {
    scan
      .run()
      .then((result) => app.log.info({ scan: result }, 'varredura concluída'))
      .catch((err) => app.log.error({ err }, 'falha na varredura')); // o erro também fica em GET /api/scan
    return reply.code(202).send({ started: true });
  });
  app.get('/api/scan', async () => scan.getStatus());

  app.get('/media/:id', async (req, reply) => {
    const id = idParam((req.params as { id: string }).id);
    const file = id ? getLessonFile(db, id) : null;
    if (!file) return reply.code(404).send({ error: 'aula não encontrada' });
    return serve(reply, req.headers.range, safeAbs(file.dirName, file.relPath), {
      contentType: contentTypeFor(file.relPath),
    });
  });

  app.get('/files/:id', async (req, reply) => {
    const id = idParam((req.params as { id: string }).id);
    const file = id ? getAttachmentFile(db, id) : null;
    if (!file) return reply.code(404).send({ error: 'anexo não encontrado' });
    return serve(reply, req.headers.range, safeAbs(file.dirName, file.relPath), {
      contentType: contentTypeFor(file.name),
      disposition: dispositionFor(file.name, file.kind),
    });
  });

  if (webDist && fs.existsSync(webDist)) {
    await app.register(fastifyStatic, { root: webDist });
    app.setNotFoundHandler((req, reply) => {
      if (req.method === 'GET' && !/^\/(api|media|files)\//.test(req.url)) return reply.sendFile('index.html');
      return reply.code(404).send({ error: 'não encontrado' });
    });
  }

  return app;
}
