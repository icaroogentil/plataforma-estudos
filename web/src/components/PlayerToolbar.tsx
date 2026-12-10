import { useEffect, useState, type RefObject } from 'react';
import { Icon } from './Icon';

export const VELOCIDADES = [0.75, 1, 1.25, 1.5, 1.75, 2] as const;

export function formatarVelocidade(rate: number): string {
  return `${String(rate).replace('.', ',')}x`;
}

interface Props {
  videoRef: RefObject<HTMLVideoElement | null>;
  rate: number;
  onRateChange: (rate: number) => void;
  /** Move o ponto de reprodução (negativo volta). O player aplica os limites. */
  onSeek: (deltaSec: number) => void;
  /** Botão "Modo teatro" (à direita, junto do PiP); o CSS mostra só no desktop (≥ 900 px). */
  teatro?: { ativo: boolean; onToggle: () => void };
}

/** Controles extras do player, fora dos controles nativos para não brigar com eles. */
export function PlayerToolbar({ videoRef, rate, onRateChange, onSeek, teatro }: Props) {
  const pipSuportado = typeof document !== 'undefined' && document.pictureInPictureEnabled === true;
  const [emPip, setEmPip] = useState(false);

  useEffect(() => {
    const video = videoRef.current;
    if (!video || !pipSuportado) return;
    const entrou = () => setEmPip(true);
    const saiu = () => setEmPip(false);
    video.addEventListener('enterpictureinpicture', entrou);
    video.addEventListener('leavepictureinpicture', saiu);
    return () => {
      video.removeEventListener('enterpictureinpicture', entrou);
      video.removeEventListener('leavepictureinpicture', saiu);
    };
  }, [videoRef, pipSuportado]);

  const alternarPip = async () => {
    const video = videoRef.current;
    if (!video) return;
    try {
      if (document.pictureInPictureElement === video) await document.exitPictureInPicture();
      else await video.requestPictureInPicture();
    } catch {
      // vídeo sem metadados, política do navegador ou PiP indisponível: nada a fazer
    }
  };

  // Velocidades fora da lista (ex.: 0,5x do menu nativo) entram como opção extra para o seletor refletir o real.
  const opcoes = (VELOCIDADES as readonly number[]).includes(rate)
    ? [...VELOCIDADES]
    : [...VELOCIDADES, rate].sort((a, b) => a - b);

  return (
    <div className="player-toolbar">
      <button type="button" className="pt-btn" aria-label="Voltar 5 segundos" onClick={() => onSeek(-5)}>
        <Icon name="rotate-ccw" />
        <span aria-hidden="true">5 s</span>
      </button>
      <button type="button" className="pt-btn" aria-label="Avançar 10 segundos" onClick={() => onSeek(10)}>
        <span aria-hidden="true">10 s</span>
        <Icon name="rotate-cw" />
      </button>
      <label className="pt-speed">
        <span className="pt-speed-label">Velocidade</span>
        <select value={String(rate)} onChange={(e) => onRateChange(Number(e.target.value))}>
          {opcoes.map((r) => (
            <option key={r} value={String(r)}>
              {formatarVelocidade(r)}
            </option>
          ))}
        </select>
      </label>
      {pipSuportado ? (
        <button
          type="button"
          className="pt-btn pt-pip"
          aria-label="Picture-in-Picture"
          aria-pressed={emPip}
          onClick={() => void alternarPip()}
        >
          <Icon name="pip" />
        </button>
      ) : null}
      {teatro ? (
        <button type="button" className="pt-btn pt-theater" aria-pressed={teatro.ativo} onClick={teatro.onToggle}>
          <Icon name="sidebar" size={18} />
          <span>Modo teatro</span>
        </button>
      ) : null}
    </div>
  );
}
