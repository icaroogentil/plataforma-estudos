import fs from 'node:fs';
import path from 'node:path';

export interface Config {
  coursesRoot: string;
  dataDir: string;
  port: number;
  host: '127.0.0.1';
  ffprobePath: string;
  webDist: string;
}

export function loadConfig(env: NodeJS.ProcessEnv = process.env): Config {
  const root = env.COURSES_ROOT;
  if (!root) throw new Error('COURSES_ROOT não definido (veja .env.example)');
  const coursesRoot = path.resolve(root);
  if (!fs.existsSync(coursesRoot) || !fs.statSync(coursesRoot).isDirectory()) {
    throw new Error(`COURSES_ROOT não é uma pasta: ${coursesRoot}`);
  }
  const port = env.PORT ? Number(env.PORT) : 3000;
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error(`PORT inválida: ${env.PORT}`);
  }
  return {
    coursesRoot,
    dataDir: path.resolve(env.DATA_DIR ?? './data'),
    port,
    host: '127.0.0.1',
    ffprobePath: env.FFPROBE_PATH ?? 'ffprobe',
    webDist: path.resolve('web/dist'),
  };
}
