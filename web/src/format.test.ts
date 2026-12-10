import { describe, expect, it } from 'vitest';
import { durationIso, durationSpoken, formatDataHora, formatDuration, formatRestante, formatRelativo, formatSize } from './format';

describe('formatDuration', () => {
  it('formata minutos e horas', () => {
    expect(formatDuration(0)).toBe('0:00');
    expect(formatDuration(65)).toBe('1:05');
    expect(formatDuration(3725)).toBe('1:02:05');
  });
});

describe('formatSize', () => {
  it('formata bytes, KB, MB e GB', () => {
    expect(formatSize(512)).toBe('512 B');
    expect(formatSize(1536)).toBe('1,5 KB');
    expect(formatSize(5 * 1024 * 1024)).toBe('5,0 MB');
    expect(formatSize(3 * 1024 * 1024 * 1024)).toBe('3,0 GB');
    expect(formatSize(150 * 1024)).toBe('150 KB');
    expect(formatSize(1024 * 1024 * 1.25)).toBe('1,3 MB');
  });
});

describe('formatRelativo', () => {
  const now = new Date(2026, 11, 10, 15, 0, 0).getTime();
  const diasAtras = (n: number, hora = 9) => new Date(2026, 11, 10 - n, hora, 0, 0).getTime();

  it('hoje e ontem pelo dia do calendário, não por 24 h', () => {
    expect(formatRelativo(now - 60_000, now)).toBe('hoje');
    expect(formatRelativo(diasAtras(0, 0), now)).toBe('hoje');
    expect(formatRelativo(diasAtras(1, 23), now)).toBe('ontem');
  });

  it('dias, semanas e meses', () => {
    expect(formatRelativo(diasAtras(2), now)).toBe('há 2 dias');
    expect(formatRelativo(diasAtras(6), now)).toBe('há 6 dias');
    expect(formatRelativo(diasAtras(7), now)).toBe('há 1 semana');
    expect(formatRelativo(diasAtras(15), now)).toBe('há 2 semanas');
    expect(formatRelativo(diasAtras(30), now)).toBe('há 1 mês');
    expect(formatRelativo(diasAtras(75), now)).toBe('há 2 meses');
  });

  it('datas futuras ou inválidas contam como hoje', () => {
    expect(formatRelativo(now + 3 * 86_400_000, now)).toBe('hoje');
    expect(formatRelativo(-5, now)).not.toBe('hoje');
    expect(formatRelativo(Number.NaN, now)).toBe('hoje');
  });
});

describe('formatDataHora', () => {
  const now = new Date(2026, 11, 10, 15, 0, 0).getTime();
  it('usa hoje/ontem com a hora e a data completa nos demais casos', () => {
    expect(formatDataHora(new Date(2026, 11, 10, 14, 2).getTime(), now)).toBe('hoje, 14:02');
    expect(formatDataHora(new Date(2026, 11, 9, 8, 5).getTime(), now)).toBe('ontem, 08:05');
    expect(formatDataHora(new Date(2026, 10, 1, 8, 5).getTime(), now)).toMatch(/^01\/11\/2026,? 08:05$/);
  });
});

describe('formatRestante', () => {
  it('horas e minutos, omitindo minutos zerados', () => {
    expect(formatRestante(12 * 3600 + 40 * 60)).toBe('12 h 40 min');
    expect(formatRestante(2 * 3600)).toBe('2 h');
    expect(formatRestante(3600 + 29)).toBe('1 h');
  });
  it('abaixo de 1 h, só minutos (arredonda para cima); abaixo de 1 min, "menos de 1 min"', () => {
    expect(formatRestante(45 * 60)).toBe('45 min');
    expect(formatRestante(45 * 60 + 1)).toBe('46 min');
    expect(formatRestante(20)).toBe('menos de 1 min');
  });
});

describe('durationIso e durationSpoken', () => {
  it('ISO 8601 para o atributo datetime', () => {
    expect(durationIso(512)).toBe('PT8M32S');
    expect(durationIso(3725)).toBe('PT1H2M5S');
  });
  it('texto falado em português', () => {
    expect(durationSpoken(512)).toBe('8 minutos e 32 segundos');
    expect(durationSpoken(60)).toBe('1 minuto');
    expect(durationSpoken(3725)).toBe('1 hora, 2 minutos e 5 segundos');
  });
});
