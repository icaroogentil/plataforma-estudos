const collator = new Intl.Collator('pt-BR', { numeric: true, sensitivity: 'base' });

export function firstNumber(name: string): number | null {
  const m = name.match(/\d+/);
  return m ? Number(m[0]) : null;
}

/** Ordem natural: primeiro número decide; sem número vem depois; desempate pelo nome completo. */
export function compareNatural(a: string, b: string): number {
  const na = firstNumber(a);
  const nb = firstNumber(b);
  if (na !== null && nb !== null && na !== nb) return na - nb;
  if (na !== null && nb === null) return -1;
  if (na === null && nb !== null) return 1;
  return collator.compare(a, b) || (a < b ? -1 : a > b ? 1 : 0);
}
