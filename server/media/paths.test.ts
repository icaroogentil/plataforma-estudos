import { describe, expect, it } from 'vitest';
import path from 'node:path';
import { resolveSafe } from './paths';

const root = path.resolve('/tmp/cursos-teste');

describe('resolveSafe', () => {
  it('junta partes dentro da raiz', () => {
    expect(resolveSafe(root, 'Curso', 'Módulo 01', 'a.mp4')).toBe(path.join(root, 'Curso', 'Módulo 01', 'a.mp4'));
  });
  it('bloqueia ../', () => {
    expect(() => resolveSafe(root, 'Curso', '../../etc/passwd')).toThrow(/fora da raiz/);
    expect(() => resolveSafe(root, '..')).toThrow(/fora da raiz/);
  });
  it('bloqueia caminho absoluto', () => {
    expect(() => resolveSafe(root, path.resolve('/etc/passwd'))).toThrow(/fora da raiz/);
  });
  it('bloqueia irmão com o mesmo prefixo', () => {
    expect(() => resolveSafe(root, '..', 'cursos-teste-outro', 'x')).toThrow(/fora da raiz/);
  });

  it('funciona com a raiz do disco/sistema de arquivos como base', () => {
    const fsRoot = path.parse(process.cwd()).root;
    expect(resolveSafe(fsRoot, 'Curso', 'a.mp4')).toBe(path.join(fsRoot, 'Curso', 'a.mp4'));
    expect(resolveSafe(fsRoot)).toBe(path.resolve(fsRoot));
    expect(() => resolveSafe(fsRoot, '..', 'x')).not.toThrow(); // acima da raiz continua na raiz
    expect(() => resolveSafe(fsRoot, path.resolve(fsRoot, 'a'), '..', '..')).not.toThrow();
  });
  it('permite nomes que começam com ".." e bloqueia o pai', () => {
    expect(resolveSafe(root, '..abc', 'x')).toBe(path.join(root, '..abc', 'x'));
    expect(() => resolveSafe(root, '..')).toThrow(/fora da raiz/);
  });
});
