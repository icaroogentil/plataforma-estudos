export interface ProgressReporter {
  /** Chamado a cada `timeupdate`; só envia se já passou o intervalo. */
  tick(positionSec: number, durationSec: number): void;
  /** Envia agora (pausa, fim, aba escondida, desmontagem). */
  flush(positionSec: number, durationSec: number): void;
}

export function createProgressReporter(
  send: (positionSec: number, durationSec: number) => void,
  intervalMs: number,
  now: () => number,
): ProgressReporter {
  let lastSentAt = now();
  return {
    tick(positionSec, durationSec) {
      if (now() - lastSentAt >= intervalMs) {
        lastSentAt = now();
        send(positionSec, durationSec);
      }
    },
    flush(positionSec, durationSec) {
      lastSentAt = now();
      send(positionSec, durationSec);
    },
  };
}
