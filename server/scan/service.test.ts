import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type { Probe } from '../media/probe';
import { openDb } from '../store/db';
import { getLibrary } from '../store/library';
import { saveProgress } from '../store/progress';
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
    expect(a.info.join('\n')).toMatch(
      /Curso Exemplo: 2 aula\(s\) com o índice no fim do arquivo; o vídeo toca normalmente, só pode demorar um pouco mais para começar/,
    );
    expect(a.warnings.join('\n')).not.toMatch(/índice/);

    const db2 = openDb(':memory:');
    const b = await new ScanService({ root, db: db2, probe: probeOf({ durationSec: null, indexAtEnd: false }) }).run();
    expect(b.warnings.join('\n')).toMatch(/Curso Exemplo: 2 aula\(s\) sem duração medida/);
  });

  it('ignora pastas vazias e pastas só com arquivos de sistema', async () => {
    fs.mkdirSync(path.join(root, 'Vazia'));
    fs.mkdirSync(path.join(root, 'So Subpastas', 'Interna'), { recursive: true });
    fs.mkdirSync(path.join(root, 'So Sistema'));
    for (const f of ['.DS_Store', 'Thumbs.db', 'desktop.ini']) fs.writeFileSync(path.join(root, 'So Sistema', f), 'x');
    const db = openDb(':memory:');
    const result = await new ScanService({ root, db, probe: probeOf({ durationSec: 1, indexAtEnd: false }) }).run();
    expect(result.courses).toBe(1);
    expect(result.newCourses).toBe(1);
    expect(getLibrary(db).map((c) => c.name)).toEqual(['Curso Exemplo']);
  });

  it('curso cadastrado que fica vazio vira ausente, mantém o progresso e volta com os arquivos', async () => {
    const db = openDb(':memory:');
    const service = new ScanService({ root, db, probe: probeOf({ durationSec: 100, indexAtEnd: false }) });
    await service.run();
    const lessonId = (db.prepare('SELECT id FROM lesson ORDER BY id').get() as { id: number }).id;
    saveProgress(db, lessonId, { positionSec: 10, durationSec: 100 }, 1);

    const mod = path.join(root, 'Curso Exemplo', 'Módulo 01');
    const backup = path.join(root, '..', path.basename(root) + '-backup');
    fs.renameSync(mod, backup);
    const empty = await service.run();
    expect(empty.courses).toBe(0);
    expect(getLibrary(db)[0].missing).toBe(true);
    expect(db.prepare('SELECT COUNT(*) AS n FROM progress WHERE lesson_id = ?').get(lessonId)).toEqual({ n: 1 });

    fs.renameSync(backup, mod);
    const back = await service.run();
    expect(back.courses).toBe(1);
    expect(getLibrary(db)[0].missing).toBe(false);
    expect(db.prepare('SELECT position_sec FROM progress WHERE lesson_id = ?').get(lessonId)).toEqual({ position_sec: 10 });
  });

  it('pasta só com anexos continua sendo um curso', async () => {
    fs.mkdirSync(path.join(root, 'So Anexos'));
    fs.writeFileSync(path.join(root, 'So Anexos', 'Apostila.pdf'), 'pdf');
    const db = openDb(':memory:');
    const result = await new ScanService({ root, db, probe: probeOf({ durationSec: 1, indexAtEnd: false }) }).run();
    expect(result.courses).toBe(2);
    expect(getLibrary(db).map((c) => c.name)).toContain('So Anexos');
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
        expect(result.warnings.filter((w) => w.startsWith('Curso Exemplo: 1 arquivo(s) ilegível(is)') && w.includes('Bloqueada'))).toHaveLength(1);
        const lib = getLibrary(db);
        expect(lib.map((c) => c.name)).toEqual(['Curso Exemplo', 'Curso Zeta']);
        expect(lib.every((c) => !c.missing)).toBe(true);
        expect(lib[1].totalLessons).toBe(1);
      } finally {
        fs.chmodSync(bad, 0o755);
      }
    },
  );

  it.skipIf(process.platform === 'win32' || process.getuid?.() === 0)(
    'agrega arquivos ilegíveis em um único aviso com código e exemplos',
    async () => {
      const dir = path.join(root, 'Curso Beta');
      fs.mkdirSync(dir);
      const files = ['B01 - A.mp4', 'B02 - B.mp4', 'B03 - C.mp4', 'B04 - D.mp4'];
      for (const f of files) fs.writeFileSync(path.join(dir, f), `conteudo-${f}`);
      const locked = files.slice(0, 3).map((f) => path.join(dir, f));
      for (const f of locked) fs.chmodSync(f, 0o000);
      try {
        const db = openDb(':memory:');
        const service = new ScanService({ root, db, probe: probeOf({ durationSec: 10, indexAtEnd: false }) });
        const result = await service.run();
        const agg = result.warnings.filter((w) => w.includes('ilegível(is)'));
        expect(agg).toHaveLength(1);
        expect(agg[0]).toContain('Curso Beta: 3 arquivo(s) ilegível(is)');
        expect(agg[0]).toContain('EACCES');
        expect(agg[0]).toContain('Manter sempre neste dispositivo');
        expect(agg[0].match(/B0\d - \w\.mp4/g)!.length).toBeLessThanOrEqual(3);
        expect(result.warnings.filter((w) => w.includes('arquivo ilegível:'))).toEqual([]);
        const beta = getLibrary(db).find((c) => c.name === 'Curso Beta')!;
        expect(beta.totalLessons).toBe(4);
      } finally {
        for (const f of locked) fs.chmodSync(f, 0o644);
      }
    },
  );

  it('arquivo sem vínculo vira informação, não aviso', async () => {
    const mod = path.join(root, 'Curso Exemplo', 'Módulo 01');
    fs.writeFileSync(path.join(mod, 'Solto sem relacao.pdf'), 'x');
    const db = openDb(':memory:');
    const service = new ScanService({ root, db, probe: probeOf({ durationSec: 10, indexAtEnd: false }) });
    const result = await service.run();
    expect(result.info.some((i) => /vínculo/.test(i) && !i.includes('⚠'))).toBe(true);
    expect(result.warnings.filter((w) => /vínculo/.test(w))).toEqual([]);
  });
});
