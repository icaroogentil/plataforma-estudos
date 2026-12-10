import { Banner, type BannerTone } from './Banner';

export interface InterpretedWarning {
  tone: Extract<BannerTone, 'info' | 'warn'>;
  title: string;
  /** "O que significa", em linguagem simples; null = texto desconhecido, mostrado como veio. */
  meaning: string | null;
  /** "O que fazer"; null = nada a fazer. */
  action: string | null;
}

const SEM_VINCULO = /^(\d+) arquivos? (?:foi|foram) para o grupo por não (?:ter|terem) vínculo/;

/** Transforma o texto do servidor (`warnings` mistura avisos e notas) em algo que o usuário entende. */
export function interpretWarning(text: string): InterpretedWarning {
  const sv = SEM_VINCULO.exec(text);
  if (sv) {
    const n = Number(sv[1]);
    return {
      tone: 'info',
      title: `${n} ${n === 1 ? 'arquivo sem aula correspondente' : 'arquivos sem aula correspondente'}`,
      meaning:
        (n === 1 ? 'Este arquivo está' : 'Estes arquivos estão') +
        ' junto do módulo, em "Materiais". O app não conseguiu ligá-' +
        (n === 1 ? 'lo' : 'los') +
        ' a uma aula específica; isso não atrapalha o estudo.',
      action: null,
    };
  }
  if (text.startsWith('Padrão de código inválido')) {
    return {
      tone: 'warn',
      title: text,
      meaning:
        'O padrão que identifica o código de cada aula, definido nos ajustes, não é válido. Por isso, materiais podem não ter sido ligados às aulas certas.',
      action: 'Corrija com `npm run ajustes` e atualize a biblioteca.',
    };
  }
  return { tone: 'warn', title: text, meaning: null, action: null };
}

export function ReviewWarnings({ warnings }: { warnings: string[] }) {
  if (warnings.length === 0) return null;
  return (
    <section className="review-warnings" aria-labelledby="review-warnings-title">
      <h2 id="review-warnings-title" className="review-h2">
        {warnings.length === 1 ? '1 aviso' : `${warnings.length} avisos`}
      </h2>
      {warnings.map((w, i) => {
        const r = interpretWarning(w);
        return (
          <Banner key={`${i}-${w}`} tone={r.tone}>
            <p className="review-warning-title">{r.title}</p>
            {r.meaning ? (
              <p className="review-warning-line">
                <strong>O que significa</strong> {r.meaning}
              </p>
            ) : null}
            {r.action ? (
              <p className="review-warning-line">
                <strong>O que fazer</strong> {r.action}
              </p>
            ) : null}
          </Banner>
        );
      })}
    </section>
  );
}
