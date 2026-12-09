import path from 'node:path';

/** Junta partes à raiz e garante que o resultado continua dentro dela. */
export function resolveSafe(root: string, ...parts: string[]): string {
  const base = path.resolve(root);
  const full = path.resolve(base, ...parts);
  const rel = path.relative(base, full);
  if (rel === '..' || rel.startsWith('..' + path.sep) || path.isAbsolute(rel)) {
    throw new Error('Caminho fora da raiz de cursos');
  }
  return full;
}
