import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { loadConfig } from './config';

let dir: string;
beforeEach(() => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cfg-'));
});
afterEach(() => {
  fs.rmSync(dir, { recursive: true, force: true });
});

describe('loadConfig', () => {
  it('exige COURSES_ROOT', () => {
    expect(() => loadConfig({})).toThrow(/COURSES_ROOT/);
  });

  it('rejeita uma pasta que não existe', () => {
    expect(() => loadConfig({ COURSES_ROOT: path.join(dir, 'nao-existe') })).toThrow(/não é uma pasta/);
  });

  it('aplica os valores padrão', () => {
    const cfg = loadConfig({ COURSES_ROOT: dir });
    expect(cfg.coursesRoot).toBe(path.resolve(dir));
    expect(cfg.port).toBe(3000);
    expect(cfg.host).toBe('127.0.0.1');
    expect(cfg.ffprobePath).toBe('ffprobe');
    expect(cfg.dataDir).toBe(path.resolve('./data'));
  });

  it('respeita as variáveis informadas', () => {
    const cfg = loadConfig({ COURSES_ROOT: dir, PORT: '4100', DATA_DIR: path.join(dir, 'd'), FFPROBE_PATH: 'X' });
    expect(cfg.port).toBe(4100);
    expect(cfg.dataDir).toBe(path.join(dir, 'd'));
    expect(cfg.ffprobePath).toBe('X');
  });

  it('valida PORT', () => {
    expect(() => loadConfig({ COURSES_ROOT: dir, PORT: 'abc' })).toThrow(/PORT/);
    expect(() => loadConfig({ COURSES_ROOT: dir, PORT: '70000' })).toThrow(/PORT/);
  });
});
