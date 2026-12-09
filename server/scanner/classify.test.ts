import { describe, expect, it } from 'vitest';
import { attachmentKind, baseName, isIgnoredName, isMaterialDirName, isVideo } from './classify';

describe('classify', () => {
  it('reconhece vídeos por extensão, sem diferenciar maiúsculas', () => {
    expect(isVideo('a.MP4')).toBe(true);
    expect(isVideo('a.mkv')).toBe(true);
    expect(isVideo('a.pdf')).toBe(false);
  });

  it('classifica anexos', () => {
    expect(attachmentKind('x.PDF')).toBe('pdf');
    expect(attachmentKind('x.mp3')).toBe('audio');
    expect(attachmentKind('x.m4a')).toBe('audio');
    expect(attachmentKind('x.apkg')).toBe('arquivo');
    expect(attachmentKind('x.mp4')).toBe('arquivo');
  });

  it('ignora arquivos ocultos e de sistema', () => {
    expect(isIgnoredName('.DS_Store')).toBe(true);
    expect(isIgnoredName('Thumbs.db')).toBe(true);
    expect(isIgnoredName('desktop.ini')).toBe(true);
    expect(isIgnoredName('.oculto')).toBe(true);
    expect(isIgnoredName('aula.mp4')).toBe(false);
  });

  it('reconhece pastas de materiais', () => {
    expect(isMaterialDirName('Materiais do Módulo 01')).toBe(true);
    expect(isMaterialDirName('Material de apoio')).toBe(true);
    expect(isMaterialDirName('MATERIAIS')).toBe(true);
    expect(isMaterialDirName('Módulo 01')).toBe(false);
  });

  it('baseName remove só a última extensão', () => {
    expect(baseName('Aula 1.5.mp4')).toBe('Aula 1.5');
    expect(baseName('semextensao')).toBe('semextensao');
  });
});
