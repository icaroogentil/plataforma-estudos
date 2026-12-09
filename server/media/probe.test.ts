import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createFfprobe, moovBeforeMdat } from './probe';

function atom(type: string, payload = 8): Buffer {
  const b = Buffer.alloc(8 + payload);
  b.writeUInt32BE(8 + payload, 0);
  b.write(type, 4, 'latin1');
  return b;
}

let dir: string;
beforeEach(() => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), 'probe-'));
});
afterEach(() => {
  fs.rmSync(dir, { recursive: true, force: true });
});
const write = (name: string, ...parts: Buffer[]) => {
  const p = path.join(dir, name);
  fs.writeFileSync(p, Buffer.concat(parts));
  return p;
};

describe('moovBeforeMdat', () => {
  it('true quando o moov vem antes do mdat', async () => {
    expect(await moovBeforeMdat(write('ok.mp4', atom('ftyp'), atom('moov'), atom('mdat', 100)))).toBe(true);
  });
  it('false quando o mdat vem antes do moov', async () => {
    expect(await moovBeforeMdat(write('fim.mp4', atom('ftyp'), atom('mdat', 100), atom('moov')))).toBe(false);
  });
  it('true quando não encontra nenhum dos dois', async () => {
    expect(await moovBeforeMdat(write('vazio.mp4', atom('ftyp')))).toBe(true);
  });
});

describe('createFfprobe', () => {
  it('não lança quando o ffprobe não existe e ainda detecta índice no fim', async () => {
    const probe = createFfprobe('ffprobe-que-nao-existe-xyz');
    const file = write('x.mp4', atom('ftyp'), atom('mdat', 100), atom('moov'));
    expect(await probe.probe(file)).toEqual({ durationSec: null, indexAtEnd: true });
  });

  it('não procura índice em contêineres que não são MP4', async () => {
    const probe = createFfprobe('ffprobe-que-nao-existe-xyz');
    const file = write('x.mkv', atom('ftyp'), atom('mdat', 100), atom('moov'));
    expect(await probe.probe(file)).toEqual({ durationSec: null, indexAtEnd: false });
  });
});
