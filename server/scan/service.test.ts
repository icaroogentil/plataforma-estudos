import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type { Probe } from '../media/probe';
import { openDb } from '../store/db';
import { getLibrary } from '../store/library';
import { ScanService } from './service';

let root: string;
beforeEach(() => {
  root = fs.mkdtempSync(path.join(os.tmpdir(), 'scan-'));
  const mod = path.join(root, 'Curso Exemplo', 'Módulo 01');
  fs.mkdirSync(path.join(mod, 'Materiais'), { recursive: true });
  fs.writeFileSync(path.join(mod, 'M01V01 - Introdução.mp4'), 'video-1');
  fs.writeFileSync(path.join(mod, 'M01V02 - Segunda.mp4'), 'video-22');
  fs.writeFileSync(path.join(mod, 'Materiais', 'M01V01 Notas.pdf'), 'pdf');
});
afterEach(() => {
  fs.rmSync(root, { recursive: true, force: true });
});

const probeOf = (result: { durationSec: number | null; indexAtEnd: boolean }): Probe => ({
  probe: async () => result,
});

describe('ScanService', () => {
  it('varre, grava e reporta o resultado', async () => {
    const db = openDb(':memory:');
    const service = new ScanService({ root, db, probe: probeOf({ durationSec: 100, indexAtEnd: false }) });
    const result = await service.run();
    expect(result.courses).toBe(1);
    expect(result.newCourses).toBe(1);
    expect(result.warnings).toEqual([]);
    expect(result.info[0]).toMatch(/Curso Exemplo: bitrate médio/);
    expect(getLibrary(db)[0].totalLessons).toBe(2);
    expect(service.getStatus().running).toBe(false);
    expect(service.getStatus().result).toEqual(result);
  });

  it('não repete a sondagem em uma segunda varredura', async () => {
    const db = openDb(':memory:');
    let calls = 0;
    const probe: Probe = {
      probe: async () => {
        calls += 1;
        return { durationSec: 50, indexAtEnd: false };
      },
    };
    const service = new ScanService({ root, db, probe });
    await service.run();
    expect(calls).toBe(2);
    const again = await service.run();
    expect(calls).toBe(2);
    expect(again.newCourses).toBe(0);
  });

  it('avisa sobre índice no fim e aulas sem duração', async () => {
    const db = openDb(':memory:');
    const a = await new ScanService({ root, db, probe: probeOf({ durationSec: 10, indexAtEnd: true }) }).run();
    expect(a.warnings.join('\n')).toMatch(/Curso Exemplo: 2 aula\(s\) com índice \(moov\) no fim/);

    const db2 = openDb(':memory:');
    const b = await new ScanService({ root, db: db2, probe: probeOf({ durationSec: null, indexAtEnd: false }) }).run();
    expect(b.warnings.join('\n')).toMatch(/Curso Exemplo: 2 aula\(s\) sem duração medida/);
  });

  it('marca como ausente o curso cuja pasta sumiu', async () => {
    const db = openDb(':memory:');
    const service = new ScanService({ root, db, probe: probeOf({ durationSec: 1, indexAtEnd: false }) });
    await service.run();
    fs.rmSync(path.join(root, 'Curso Exemplo'), { recursive: true });
    await service.run();
    expect(getLibrary(db)[0].missing).toBe(true);
  });

  it('duas chamadas simultâneas compartilham a mesma varredura', async () => {
    const db = openDb(':memory:');
    const service = new ScanService({ root, db, probe: probeOf({ durationSec: 1, indexAtEnd: false }) });
    const a = service.run();
    const b = service.run();
    expect(a).toBe(b);
    expect(service.getStatus().running).toBe(true);
    await a;
  });

  it('registra o erro e relança quando a raiz não existe', async () => {
    const db = openDb(':memory:');
    const service = new ScanService({
      root: path.join(root, 'nao-existe'),
      db,
      probe: probeOf({ durationSec: 1, indexAtEnd: false }),
    });
    await expect(service.run()).rejects.toThrow();
    expect(service.getStatus().running).toBe(false);
    expect(service.getStatus().error).toBeTruthy();
  });

  it.skipIf(process.platform === 'win32' || process.getuid?.() === 0)(
    'subpasta ilegível não impede a varredura do curso seguinte e gera aviso',
    async () => {
      const bad = path.join(root, 'Curso Exemplo', 'Bloqueada');
      fs.mkdirSync(bad);
      const other = path.join(root, 'Curso Zeta');
      fs.mkdirSync(other);
      fs.writeFileSync(path.join(other, 'Z01 - Aula.mp4'), 'zzz');
      fs.chmodSync(bad, 0o000);
      try {
        const db = openDb(':memory:');
        const service = new ScanService({ root, db, probe: probeOf({ durationSec: 10, indexAtEnd: false }) });
        const result = await service.run();
        expect(result.courses).toBe(2);
        expect(result.warnings).toContain('Curso Exemplo: ilegível: Bloqueada');
        const lib = getLibrary(db);
        expect(lib.map((c) => c.name)).toEqual(['Curso Exemplo', 'Curso Zeta']);
        expect(lib.every((c) => !c.missing)).toBe(true);
        expect(lib[1].totalLessons).toBe(1);
      } finally {
        fs.chmodSync(bad, 0o755);
      }
    },
  );
});
