import { describe, expect, it } from 'vitest';
import { compareNatural } from './natural';

const sorted = (xs: string[]) => [...xs].sort(compareNatural);

describe('compareNatural', () => {
  it('compara números como números (10th depois de 1st)', () => {
    expect(sorted(['10th week 09-07-2019', '1st week 26-02-2019', '2nd week 05-03-2019'])).toEqual([
      '1st week 26-02-2019',
      '2nd week 05-03-2019',
      '10th week 09-07-2019',
    ]);
  });

  it('coloca nomes com número antes dos sem número', () => {
    expect(sorted(['Bônus', '02 - B', '01 - A'])).toEqual(['01 - A', '02 - B', 'Bônus']);
  });

  it('ignora acentos e maiúsculas e ordena pelo número', () => {
    expect(sorted(['Modulo 04', 'Módulo 03'])).toEqual(['Módulo 03', 'Modulo 04']);
  });

  it('desempata pelo nome completo quando o primeiro número é igual', () => {
    expect(sorted(['M01V10 x', 'M01V09 y', 'M01V02 z'])).toEqual(['M01V02 z', 'M01V09 y', 'M01V10 x']);
  });
});
