import path from 'node:path';

/** Junta partes à raiz e garante que o resultado continua dentro dela. */
export function resolveSafe(root: string, ...parts: string[]): string {
  const base = path.resolve(root);
  const full = path.resolve(base, ...parts);
  if (full !== base && !full.startsWith(base + path.sep)) {
    throw new Error('Caminho fora da raiz de cursos');
  }
  return full;
}
