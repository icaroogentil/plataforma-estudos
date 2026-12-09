import { describe, expect, it } from 'vitest';
import { extractCode, lessonTitle } from './code';

describe('extractCode', () => {
  it('extrai prefixo alfanumérico seguido de número', () => {
    expect(extractCode('M01V03 - A técnica.mp4')).toBe('M01V03');
    expect(extractCode('m01v03 roteiro.pdf')).toBe('M01V03');
  });

  it('devolve null quando não há código', () => {
    expect(extractCode('AULA 1 - PRIMEIROS PASSOS.mp4')).toBeNull();
    expect(extractCode('KITCHEN+SENTENCE+PACK+01.apkg')).toBeNull();
    expect(extractCode('Fichário1.pdf')).toBeNull();
    expect(extractCode('01 - Baralho.apkg')).toBeNull();
  });

  it('aceita padrão customizado (primeiro grupo de captura)', () => {
    expect(extractCode('01 - Aula.mp4', /^(\d+)/i)).toBe('01');
  });
});

describe('lessonTitle', () => {
  it('remove o código e separadores iniciais', () => {
    expect(lessonTitle('M01V07 -  Como instalar.mp4', 'M01V07')).toBe('Como instalar');
  });

  it('mantém o nome quando não há código', () => {
    expect(lessonTitle('Aula.mp4', null)).toBe('Aula');
  });

  it('volta ao nome base quando sobra título vazio', () => {
    expect(lessonTitle('M01V09.mp4', 'M01V09')).toBe('M01V09');
  });
});
