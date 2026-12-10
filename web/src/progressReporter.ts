export interface ProgressReporter {
  /** Chamado a cada `timeupdate`; só envia se já passou o intervalo. */
  tick(positionSec: number, durationSec: number): void;
  /** Envia agora (pausa, fim, aba escondida, desmontagem). */
  flush(positionSec: number, durationSec: number): void;
}

/** `send` recebe também o instante da observação (ms, relógio do aparelho); quem envia converte em idade (`observedAgoMs`). */
export function createProgressReporter(
  send: (positionSec: number, durationSec: number, observedAt: number) => void,
  intervalMs: number,
  now: () => number,
): ProgressReporter {
  let lastSentAt = now();
  return {
    tick(positionSec, durationSec) {
      const t = now();
      if (t - lastSentAt >= intervalMs) {
        lastSentAt = t;
        send(positionSec, durationSec, t);
      }
    },
    flush(positionSec, durationSec) {
      lastSentAt = now();
      send(positionSec, durationSec, lastSentAt);
    },
  };
}

/** Espera antes da nova tentativa de envio: 5 s, 10 s, 20 s… até no máximo 60 s. */
export function backoffMs(tentativa: number): number {
  return Math.min(60_000, 5_000 * 2 ** Math.max(0, tentativa));
}
