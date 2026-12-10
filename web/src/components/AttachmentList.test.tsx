// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { TreeAttachmentDto } from '../../../shared/dto';
import { AttachmentList } from './AttachmentList';

const pdf: TreeAttachmentDto = { id: 1, name: 'Roteiro.pdf', kind: 'pdf', size: 2048 };
const mp3: TreeAttachmentDto = { id: 2, name: 'Faixa.mp3', kind: 'audio', size: 1024 };
const deck: TreeAttachmentDto = { id: 3, name: 'Pacote.apkg', kind: 'arquivo', size: 5 * 1024 * 1024 };
const zip: TreeAttachmentDto = { id: 4, name: 'Codigo.zip', kind: 'arquivo', size: 300 };

function withPause(el: Element) {
  const pause = vi.fn();
  Object.defineProperty(el, 'pause', { value: pause, configurable: true });
  return pause;
}

afterEach(() => {
  vi.unstubAllGlobals();
  document.body.innerHTML = '';
});

describe('AttachmentList', () => {
  it('não renderiza nada sem anexos', () => {
    const { container } = render(<AttachmentList title="Anexos" attachments={[]} />);
    expect(container).toBeEmptyDOMElement();
  });

  it('PDF abre em nova aba e avisa por texto oculto', () => {
    render(<AttachmentList title="Anexos" attachments={[pdf]} />);
    const link = screen.getByRole('link', { name: /Roteiro\.pdf/ });
    expect(link).toHaveAttribute('href', '/files/1');
    expect(link).toHaveAttribute('target', '_blank');
    expect(link).toHaveAttribute('rel', expect.stringContaining('noopener'));
    expect(link).toHaveAccessibleName(/abre em nova aba/);
    expect(screen.getByText(/^PDF · 2,0 KB$/)).toBeInTheDocument();
  });

  it('arquivo comum baixa (download) e tem rótulo genérico', () => {
    render(<AttachmentList title="Anexos" attachments={[zip]} />);
    const link = screen.getByRole('link', { name: /Codigo\.zip/ });
    expect(link).toHaveAttribute('href', '/files/4');
    expect(link).toHaveAttribute('download');
    expect(link).not.toHaveAttribute('target');
    expect(screen.getByText(/^Arquivo · 300 B$/)).toBeInTheDocument();
    expect(screen.queryByText(/Deck do Anki/)).toBeNull();
  });

  it('.apkg ganha o rótulo "Deck do Anki" e a dica do Anki/AnkiDroid', () => {
    render(<AttachmentList title="Anexos" attachments={[{ ...deck, name: 'Deck Módulo.APKG' }]} />);
    const link = screen.getByRole('link', { name: /Deck Módulo\.APKG/ });
    expect(link).toHaveAttribute('download');
    expect(screen.getByText(/^Deck do Anki · 5,0 MB$/)).toBeInTheDocument();
    expect(screen.getByText(/Anki ou no AnkiDroid/)).toBeInTheDocument();
  });

  it('áudio só monta o <audio> sob demanda, com preload=none e controles', () => {
    render(<AttachmentList title="Anexos" attachments={[mp3]} />);
    expect(document.querySelector('audio')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: /Ouvir.*Faixa\.mp3/ }));
    const audio = document.querySelector('audio') as HTMLAudioElement;
    expect(audio).toHaveAttribute('src', '/files/2');
    expect(audio).toHaveAttribute('preload', 'none');
    expect(audio).toHaveAttribute('controls');
    expect(audio.autoplay).toBe(true);
    expect(audio).toHaveAccessibleName('Faixa.mp3');
    expect(screen.queryByRole('button', { name: /Ouvir/ })).toBeNull();
  });

  it('o botão do áudio permanece (o foco não se perde) e fecha o player', () => {
    render(<AttachmentList title="Anexos" attachments={[mp3]} />);
    const ouvir = screen.getByRole('button', { name: /Ouvir.*Faixa\.mp3/ });
    ouvir.focus();
    fireEvent.click(ouvir);
    expect(ouvir).toBeInTheDocument();
    expect(ouvir).toHaveFocus();
    expect(ouvir).toHaveAccessibleName(/Fechar.*Faixa\.mp3/);
    fireEvent.click(ouvir);
    expect(document.querySelector('audio')).toBeNull();
    expect(ouvir).toHaveAccessibleName(/Ouvir.*Faixa\.mp3/);
  });

  it('listas colapsáveis com o mesmo título não repetem ids', () => {
    const quatro = [pdf, deck, zip, { id: 9, name: 'Extra.pdf', kind: 'pdf' as const, size: 1 }];
    const { container } = render(
      <>
        <AttachmentList title="Materiais do módulo" attachments={quatro} collapsible />
        <AttachmentList title="Materiais do módulo" attachments={quatro} collapsible />
      </>,
    );
    const ids = Array.from(container.querySelectorAll('[id]')).map((e) => e.id);
    expect(ids.length).toBeGreaterThanOrEqual(2);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('muitos áudios não montam nenhum player até o toque', () => {
    const many = Array.from({ length: 12 }, (_, i) => ({ id: 100 + i, name: `a${i}.mp3`, kind: 'audio' as const, size: 1 }));
    render(<AttachmentList title="Anexos" attachments={many} />);
    expect(document.querySelectorAll('audio')).toHaveLength(0);
    expect(screen.getAllByRole('button', { name: /Ouvir/ })).toHaveLength(12);
  });

  it('tocar um segundo áudio pausa o primeiro', () => {
    const outro: TreeAttachmentDto = { id: 5, name: 'Outra.mp3', kind: 'audio', size: 10 };
    render(<AttachmentList title="Anexos" attachments={[mp3, outro]} />);
    fireEvent.click(screen.getByRole('button', { name: /Ouvir.*Faixa\.mp3/ }));
    fireEvent.click(screen.getByRole('button', { name: /Ouvir.*Outra\.mp3/ }));
    const [first, second] = Array.from(document.querySelectorAll('audio'));
    const pauseFirst = withPause(first);
    const pauseSecond = withPause(second);
    fireEvent.play(second);
    expect(pauseFirst).toHaveBeenCalledTimes(1);
    expect(pauseSecond).not.toHaveBeenCalled();
  });

  it('tocar um áudio pausa o vídeo da página; e o vídeo voltando a tocar pausa o áudio', () => {
    render(
      <>
        <video data-testid="v" />
        <AttachmentList title="Anexos" attachments={[mp3]} />
      </>,
    );
    fireEvent.click(screen.getByRole('button', { name: /Ouvir/ }));
    const audio = document.querySelector('audio') as HTMLAudioElement;
    const video = screen.getByTestId('v');
    const pauseVideo = withPause(video);
    const pauseAudio = withPause(audio);
    fireEvent.play(audio);
    expect(pauseVideo).toHaveBeenCalledTimes(1);
    fireEvent.play(video);
    expect(pauseAudio).toHaveBeenCalledTimes(1);
  });

  it('mostra o título e uma linha por anexo', () => {
    render(<AttachmentList title="Desta aula" attachments={[pdf, deck]} />);
    expect(screen.getByRole('heading', { name: /Desta aula/ })).toBeInTheDocument();
    expect(within(screen.getByRole('list')).getAllByRole('listitem')).toHaveLength(2);
  });

  describe('collapsible', () => {
    const quatro = [pdf, deck, zip, { id: 9, name: 'Extra.pdf', kind: 'pdf' as const, size: 1 }];
    const mobile = (matches: boolean) =>
      vi.stubGlobal('matchMedia', (q: string) => ({ matches, media: q, addEventListener() {}, removeEventListener() {} }));

    it('no celular, com mais de 3 itens, começa recolhido e abre pelo botão', () => {
      mobile(true);
      render(<AttachmentList title="Do módulo" attachments={quatro} collapsible />);
      const toggle = screen.getByRole('button', { name: /Do módulo/ });
      expect(toggle).toHaveAttribute('aria-expanded', 'false');
      expect(toggle).toHaveTextContent('(4)');
      expect(screen.queryByRole('list')).toBeNull();
      fireEvent.click(toggle);
      expect(toggle).toHaveAttribute('aria-expanded', 'true');
      expect(screen.getAllByRole('listitem')).toHaveLength(4);
    });

    it('com até 3 itens, ou no desktop, começa aberto', () => {
      mobile(true);
      const { unmount } = render(<AttachmentList title="Do módulo" attachments={[pdf, deck]} collapsible />);
      expect(screen.getAllByRole('listitem')).toHaveLength(2);
      unmount();
      mobile(false);
      render(<AttachmentList title="Do módulo" attachments={quatro} collapsible />);
      expect(screen.getAllByRole('listitem')).toHaveLength(4);
    });
  });

  describe('destaque da busca', () => {
    const livro: TreeAttachmentDto = { id: 7, name: 'Apostila Avançada.pdf', kind: 'pdf', size: 10 };

    it('destaca com <mark> o termo no nome (sem acento/maiúsculas) e mantém o nome acessível completo', () => {
      const { container } = render(<AttachmentList title="Anexos" attachments={[livro]} highlight="AVANCADA" />);
      expect(Array.from(container.querySelectorAll('mark')).map((m) => m.textContent)).toEqual(['Avançada']);
      expect(container.querySelector('.att-name')).toHaveTextContent('Apostila Avançada.pdf');
      expect(screen.getByRole('link', { name: /Abrir Apostila Avançada\.pdf \(abre em nova aba\)/ })).toBeInTheDocument();
    });

    it('sem termo (ou vazio) não há <mark>', () => {
      const { container, rerender } = render(<AttachmentList title="Anexos" attachments={[livro]} />);
      expect(container.querySelector('mark')).toBeNull();
      rerender(<AttachmentList title="Anexos" attachments={[livro]} highlight="  " />);
      expect(container.querySelector('mark')).toBeNull();
    });
  });
});
