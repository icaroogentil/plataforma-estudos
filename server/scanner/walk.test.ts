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

describe('walkDir com pasta ilegível', () => {
  it.skipIf(process.platform === 'win32' || process.getuid?.() === 0)(
    'ignora a pasta sem permissão, avisa pelo callback e segue com as demais',
    async () => {
      const bad = path.join(root, 'bloqueada');
      fs.mkdirSync(bad);
      fs.writeFileSync(path.join(root, 'ok.mp4'), 'x');
      fs.chmodSync(bad, 0o000);
      const errors: string[] = [];
      try {
        const nodes = await walkDir(root, (p) => errors.push(p));
        expect(nodes.map((n) => n.name).sort()).toEqual(['bloqueada', 'ok.mp4']);
        const dir = nodes.find((n) => n.name === 'bloqueada');
        expect(dir).toEqual({ type: 'dir', name: 'bloqueada', children: [] });
        expect(errors).toEqual([bad]);
      } finally {
        fs.chmodSync(bad, 0o755);
      }
    },
  );
});

describe('listCourseDirs pastas de sistema', () => {
  it('ignora $RECYCLE.BIN e System Volume Information', async () => {
    fs.mkdirSync(path.join(root, '$RECYCLE.BIN'));
    fs.mkdirSync(path.join(root, 'System Volume Information'));
    fs.mkdirSync(path.join(root, 'Curso A'));
    expect(await listCourseDirs(root)).toEqual(['Curso A']);
  });
});
