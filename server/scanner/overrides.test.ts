import { describe, expect, it } from 'vitest';
import { parseOverrides } from './overrides';

describe('parseOverrides', () => {
  it('aceita um objeto válido', () => {
    expect(parseOverrides({ ignore: ['a'], forceGroup: ['b'], codePattern: '^\\d+' })).toEqual({
      ignore: ['a'],
      forceGroup: ['b'],
      codePattern: '^\\d+',
    });
  });

  it('aceita objeto vazio', () => {
    expect(parseOverrides({})).toEqual({});
  });

  it('rejeita o que não é objeto', () => {
    expect(() => parseOverrides([])).toThrow(/objeto/);
    expect(() => parseOverrides(null)).toThrow(/objeto/);
  });

  it('rejeita chaves desconhecidas (evita erro de digitação)', () => {
    expect(() => parseOverrides({ ignorar: ['a'] })).toThrow(/desconhecido/);
  });

  it('valida os tipos', () => {
    expect(() => parseOverrides({ ignore: 'a' })).toThrow(/lista de textos/);
    expect(() => parseOverrides({ forceGroup: [1] })).toThrow(/lista de textos/);
    expect(() => parseOverrides({ codePattern: 3 })).toThrow(/texto/);
    expect(() => parseOverrides({ codePattern: '(' })).toThrow();
  });

  it('normaliza barras invertidas e barra final em ignore e forceGroup', () => {
    expect(parseOverrides({ ignore: ['Mod 1\\Lixo\\', 'x/'], forceGroup: ['A\\Materiais/'] })).toEqual({
      ignore: ['Mod 1/Lixo', 'x'],
      forceGroup: ['A/Materiais'],
    });
  });
});
