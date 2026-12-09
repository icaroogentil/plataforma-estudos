import fs from 'node:fs';
import path from 'node:path';
import { buildApp } from './app';
import { loadConfig } from './config';
import { createFfprobe } from './media/probe';
import { ScanService } from './scan/service';
import { openDb } from './store/db';

const config = loadConfig();
fs.mkdirSync(config.dataDir, { recursive: true });

const db = openDb(path.join(config.dataDir, 'estudos.sqlite'));
const scan = new ScanService({ root: config.coursesRoot, db, probe: createFfprobe(config.ffprobePath) });
const app = await buildApp({
  db,
  scan,
  coursesRoot: config.coursesRoot,
  webDist: config.webDist,
  logFile: path.join(config.dataDir, 'servidor.log'),
});

await app.listen({ port: config.port, host: config.host });
console.log(`Servidor em http://${config.host}:${config.port}`);

scan
  .run()
  .then((r) => app.log.info({ scan: r }, 'varredura inicial concluída'))
  .catch((err) => app.log.error({ err }, 'falha na varredura inicial'));
