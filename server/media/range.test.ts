import { describe, expect, it } from 'vitest';
import { parseRange } from './range';

describe('parseRange', () => {
  it('sem cabeçalho devolve o arquivo todo', () => {
    expect(parseRange(undefined, 100)).toEqual({ kind: 'full' });
  });
  it('intervalo fechado', () => {
    expect(parseRange('bytes=0-9', 100)).toEqual({ kind: 'partial', start: 0, end: 9 });
  });
  it('intervalo aberto até o fim', () => {
    expect(parseRange('bytes=90-', 100)).toEqual({ kind: 'partial', start: 90, end: 99 });
  });
  it('sufixo (últimos N bytes)', () => {
    expect(parseRange('bytes=-10', 100)).toEqual({ kind: 'partial', start: 90, end: 99 });
    expect(parseRange('bytes=-500', 100)).toEqual({ kind: 'partial', start: 0, end: 99 });
  });
  it('limita o fim ao tamanho do arquivo', () => {
    expect(parseRange('bytes=50-500', 100)).toEqual({ kind: 'partial', start: 50, end: 99 });
  });
  it('início além do fim é inválido', () => {
    expect(parseRange('bytes=100-', 100)).toEqual({ kind: 'invalid' });
    expect(parseRange('bytes=500-600', 100)).toEqual({ kind: 'invalid' });
  });
  it('fim antes do início é inválido', () => {
    expect(parseRange('bytes=10-5', 100)).toEqual({ kind: 'invalid' });
  });
  it('"bytes=-" e sufixo zero são inválidos', () => {
    expect(parseRange('bytes=-', 100)).toEqual({ kind: 'invalid' });
    expect(parseRange('bytes=-0', 100)).toEqual({ kind: 'invalid' });
  });
  it('vários intervalos ou sintaxe estranha viram resposta completa', () => {
    expect(parseRange('bytes=0-1,5-6', 100)).toEqual({ kind: 'full' });
    expect(parseRange('lixo', 100)).toEqual({ kind: 'full' });
  });
});
