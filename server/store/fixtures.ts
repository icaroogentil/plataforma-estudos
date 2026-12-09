import { buildCourse } from '../scanner/build';
import type { FsNode } from '../scanner/types';
import { applyScan } from './apply-scan';
import type { Db } from './db';

export const f = (name: string, size = 1): FsNode => ({ type: 'file', name, size });
export const d = (name: string, ...children: FsNode[]): FsNode => ({ type: 'dir', name, children });

export const SEED_FINGERPRINTS = new Map<string, string>([
  ['Módulo 01/M01V01 - Introdução.mp4', 'fp1'],
  ['Módulo 01/M01V02 - Segunda aula.mp4', 'fp2'],
  ['Módulo 01/Materiais do Módulo 01/M01V02 Roteiro.pdf', 'fp3'],
  ['Módulo 01/Materiais do Módulo 01/Pacote.apkg', 'fp4'],
  ['Módulo 02/M02V01 - Terceira aula.mp4', 'fp5'],
]);

export function seedTree(): FsNode[] {
  return [
    d(
      'Módulo 01',
      f('M01V01 - Introdução.mp4', 10),
      f('M01V02 - Segunda aula.mp4', 20),
      d('Materiais do Módulo 01', f('M01V02 Roteiro.pdf', 5), f('Pacote.apkg', 7)),
    ),
    d('Módulo 02', f('M02V01 - Terceira aula.mp4', 30)),
  ];
}

/** Cria o curso "Curso Exemplo". Aulas ganham ids 1, 2, 3 nesta ordem. */
export function seedCourse(db: Db, dirName = 'Curso Exemplo') {
  const course = buildCourse(dirName, seedTree());
  return applyScan(db, { dirName, course, fingerprints: SEED_FINGERPRINTS, now: 1000 });
}
