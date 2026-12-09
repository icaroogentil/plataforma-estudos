import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { listCourseDirs, walkDir } from './walk';

let root: string;
beforeEach(() => {
  root = fs.mkdtempSync(path.join(os.tmpdir(), 'walk-'));
});
afterEach(() => {
  fs.rmSync(root, { recursive: true, force: true });
});

describe('walkDir', () => {
  it('devolve arquivos com tamanho e pastas aninhadas', async () => {
    fs.mkdirSync(path.join(root, 'Módulo 01', 'Materiais'), { recursive: true });
    fs.writeFileSync(path.join(root, 'Módulo 01', 'a.mp4'), '12345');
    fs.writeFileSync(path.join(root, 'Módulo 01', 'Materiais', 'b.pdf'), '12');

    const nodes = await walkDir(root);
    expect(nodes).toHaveLength(1);
    const mod = nodes[0];
    expect(mod.type).toBe('dir');
    if (mod.type !== 'dir') throw new Error('esperava pasta');
    expect(mod.name).toBe('Módulo 01');
    const names = mod.children.map((c) => c.name).sort();
    expect(names).toEqual(['Materiais', 'a.mp4']);
    const video = mod.children.find((c) => c.name === 'a.mp4');
    expect(video).toEqual({ type: 'file', name: 'a.mp4', size: 5 });
  });
});

describe('listCourseDirs', () => {
  it('lista só as pastas diretas, em ordem natural, sem ocultas', async () => {
    fs.mkdirSync(path.join(root, 'Curso 10'));
    fs.mkdirSync(path.join(root, 'Curso 2'));
    fs.mkdirSync(path.join(root, '.oculta'));
    fs.writeFileSync(path.join(root, 'solto.txt'), 'x');
    expect(await listCourseDirs(root)).toEqual(['Curso 2', 'Curso 10']);
  });
});
