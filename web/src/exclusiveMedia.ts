/**
 * Coordenador de mídia exclusiva: só um áudio/vídeo toca por vez na página.
 *
 * Mecanismo (o mais simples que cumpre o requisito): um único ouvinte de `play` no documento, na fase de captura
 * (o evento `play` não borbulha). Quando qualquer <audio> ou <video> começa a tocar, pausa todos os outros elementos
 * de mídia do documento. Não precisa de registro, contexto nem refs: serve ao vídeo da aula e aos áudios anexos.
 *
 * `installExclusiveMedia` conta instalações; quem monta (ex.: AttachmentList) chama no efeito e desinstala no cleanup.
 */
let installs = 0;

function onPlay(e: Event): void {
  const target = e.target;
  if (!(target instanceof HTMLMediaElement)) return;
  document.querySelectorAll<HTMLMediaElement>('audio, video').forEach((m) => {
    if (m === target) return;
    try {
      m.pause();
    } catch {
      // ambiente sem suporte a mídia
    }
  });
}

export function installExclusiveMedia(): () => void {
  if (installs === 0) document.addEventListener('play', onPlay, true);
  installs += 1;
  let done = false;
  return () => {
    if (done) return;
    done = true;
    installs -= 1;
    if (installs === 0) document.removeEventListener('play', onPlay, true);
  };
}
