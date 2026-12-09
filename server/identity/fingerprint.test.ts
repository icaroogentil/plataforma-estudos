import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fingerprint } from './fingerprint';

const MiB = 1024 * 1024;
let dir: string;
beforeEach(() => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), 'fp-'));
});
afterEach(() => {
  fs.rmSync(dir, { recursive: true, force: true });
});

const write = (name: string, data: Buffer | string) => {
  const p = path.join(dir, name);
  fs.writeFileSync(p, data);
  return p;
};

describe('fingerprint', () => {
  it('é igual para o mesmo conteúdo com nome diferente', async () => {
    const a = write('a.bin', 'conteudo');
    const b = write('b.bin', 'conteudo');
    expect(await fingerprint(a)).toBe(await fingerprint(b));
  });

  it('muda quando o conteúdo de um arquivo pequeno muda', async () => {
    const a = write('a.bin', 'conteudo-1');
    const b = write('b.bin', 'conteudo-2');
    expect(await fingerprint(a)).not.toBe(await fingerprint(b));
  });

  it('em arquivo grande, lê o começo e o fim', async () => {
    const base = Buffer.alloc(5 * MiB, 1);
    const changedHead = Buffer.from(base);
    changedHead[0] = 9;
    const changedTail = Buffer.from(base);
    changedTail[changedTail.length - 1] = 9;
    const fp = await fingerprint(write('base.bin', base));
    expect(await fingerprint(write('head.bin', changedHead))).not.toBe(fp);
    expect(await fingerprint(write('tail.bin', changedTail))).not.toBe(fp);
  });

  it('inclui o tamanho no resultado', async () => {
    const fp = await fingerprint(write('t.bin', '12345'));
    expect(fp.startsWith('5:')).toBe(true);
  });

  it('aceita arquivo vazio', async () => {
    const fp = await fingerprint(write('vazio.bin', ''));
    expect(fp.startsWith('0:')).toBe(true);
  });
});
