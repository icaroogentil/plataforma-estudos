import fs from 'node:fs';
import path from 'node:path';
import { parseOverrides } from '../scanner/overrides';
import { findCourseByDir, getOverrides, setOverrides } from '../store/courses';
import { openDb } from '../store/db';

const [dirName, file] = process.argv.slice(2);
if (!dirName) {
  console.error('Uso: npm run ajustes -- "<nome da pasta do curso>" [arquivo.json]');
  process.exit(1);
}

const dataDir = path.resolve(process.env.DATA_DIR ?? './data');
fs.mkdirSync(dataDir, { recursive: true });
const db = openDb(path.join(dataDir, 'estudos.sqlite'));

const course = findCourseByDir(db, dirName);
if (!course) {
  console.error(`Curso "${dirName}" ainda não foi varrido. Inicie o servidor uma vez e tente de novo.`);
  process.exit(1);
}

if (!file) {
  console.log(JSON.stringify(getOverrides(db, dirName), null, 2));
  process.exit(0);
}

try {
  const rules = parseOverrides(JSON.parse(fs.readFileSync(file, 'utf8')));
  setOverrides(db, course.id, rules);
  console.log('Ajustes salvos. Clique em "Atualizar" na interface para reaplicá-los.');
} catch (err) {
  console.error(`Ajustes inválidos: ${err instanceof Error ? err.message : String(err)}`);
  process.exit(1);
}
