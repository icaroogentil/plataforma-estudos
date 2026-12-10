// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { AfterLesson } from '../courseTree';
import { EndCard } from './EndCard';

const proxima: AfterLesson = { kind: 'next', nextId: 7, title: 'Present Perfect Continuous', durationSec: 468, nextModule: null, endedModule: null };

function Where() {
  const l = useLocation();
  return <p data-testid="where">{l.pathname + l.search}</p>;
}

function setup(after: AfterLesson, onReplay = vi.fn()) {
  render(
    <MemoryRouter initialEntries={['/aula/6']}>
      <Routes>
        <Route path="/aula/:id" element={<><EndCard after={after} courseId={5} courseName="Curso Exemplo" onReplay={onReplay} /><Where /></>} />
        <Route path="*" element={<Where />} />
      </Routes>
    </MemoryRouter>,
  );
  return { onReplay };
}

const where = () => screen.getByTestId('where').textContent;
/** Avança de segundo em segundo, deixando o React reagendar o timer entre um passo e outro. */
const tick = (ms: number) => {
  for (let i = 0; i < Math.round(ms / 1000); i++) act(() => void vi.advanceTimersByTime(1000));
};

beforeEach(() => vi.useFakeTimers());
afterEach(() => {
  cleanup();
  vi.useRealTimers();
  localStorage.clear();
});

describe('EndCard: com próxima aula e reprodução automática (padrão)', () => {
  it('mostra a próxima aula, a contagem e os três botões', () => {
    setup(proxima);
    expect(screen.getByText('A seguir')).toBeInTheDocument();
    expect(screen.getByText('Present Perfect Continuous', { selector: '.endcard-title' })).toBeInTheDocument();
    expect(screen.getByText(/7:48/)).toBeInTheDocument();
    expect(screen.getByText('Próxima aula em 8 s')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Ir agora' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Cancelar' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Assistir de novo' })).toBeInTheDocument();
  });

  it('após 8 s navega para a próxima aula com ?play=1 (usa o nextId recebido)', () => {
    setup(proxima);
    tick(7000);
    expect(where()).toBe('/aula/6');
    expect(screen.getByText('Próxima aula em 1 s')).toBeInTheDocument();
    tick(1000);
    expect(where()).toBe('/aula/7?play=1');
  });

  it('"Ir agora" navega na hora', () => {
    setup(proxima);
    fireEvent.click(screen.getByRole('button', { name: 'Ir agora' }));
    expect(where()).toBe('/aula/7?play=1');
  });

  it('"Cancelar" interrompe a contagem, tira o botão e mantém os demais', () => {
    setup(proxima);
    tick(3000);
    fireEvent.click(screen.getByRole('button', { name: 'Cancelar' }));
    tick(20000);
    expect(where()).toBe('/aula/6');
    expect(screen.queryByRole('button', { name: 'Cancelar' })).toBeNull();
    expect(screen.queryByText(/Próxima aula em/)).toBeNull();
    expect(screen.getByRole('button', { name: 'Ir agora' })).toHaveFocus();
    expect(screen.getByRole('button', { name: 'Assistir de novo' })).toBeInTheDocument();
  });

  it('Esc cancela a contagem', () => {
    setup(proxima);
    fireEvent.keyDown(document, { key: 'Escape' });
    tick(20000);
    expect(where()).toBe('/aula/6');
    expect(screen.queryByText(/Próxima aula em/)).toBeNull();
  });

  it('"Assistir de novo" chama onReplay e para a contagem', () => {
    const { onReplay } = setup(proxima);
    fireEvent.click(screen.getByRole('button', { name: 'Assistir de novo' }));
    expect(onReplay).toHaveBeenCalledTimes(1);
    tick(20000);
    expect(where()).toBe('/aula/6');
  });

  it('o leitor de tela é avisado no início e ao cancelar, não a cada segundo', () => {
    setup(proxima);
    const status = screen.getByRole('status');
    expect(status).toHaveTextContent('Próxima aula em 8 segundos: Present Perfect Continuous');
    const antes = status.textContent;
    tick(4000);
    expect(status.textContent).toBe(antes);
    fireEvent.click(screen.getByRole('button', { name: 'Cancelar' }));
    expect(status).toHaveTextContent('Reprodução automática cancelada');
  });

  it('o número da contagem fica fora da árvore de acessibilidade', () => {
    setup(proxima);
    expect(screen.getByText('Próxima aula em 8 s').closest('[aria-hidden]')).toHaveAttribute('aria-hidden', 'true');
  });
});

describe('EndCard: preferência', () => {
  it('desligada: sem contagem, com "Próxima aula" e "Assistir de novo"', () => {
    localStorage.setItem('estudos.autoProxima', 'false');
    setup(proxima);
    tick(30000);
    expect(where()).toBe('/aula/6');
    expect(screen.queryByText(/Próxima aula em/)).toBeNull();
    expect(screen.queryByRole('button', { name: 'Cancelar' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Próxima aula' }));
    expect(where()).toBe('/aula/7?play=1');
  });

  it('o interruptor reflete e persiste a preferência', () => {
    setup(proxima);
    const sw = screen.getByRole('switch', { name: 'Reproduzir a próxima automaticamente' });
    expect(sw).toBeChecked();
    fireEvent.click(sw);
    expect(localStorage.getItem('estudos.autoProxima')).toBe('false');
    expect(screen.queryByText(/Próxima aula em/)).toBeNull();
    tick(30000);
    expect(where()).toBe('/aula/6');
    fireEvent.click(sw);
    expect(localStorage.getItem('estudos.autoProxima')).toBe('true');
    expect(screen.getByText('Próxima aula em 8 s')).toBeInTheDocument();
  });
});

describe('EndCard: troca de módulo e fim', () => {
  it('próxima em outro módulo: avisa o fim do módulo e o próximo', () => {
    setup({ ...proxima, nextModule: 'Módulo 04', endedModule: 'Módulo 03' });
    expect(screen.getByText('Fim do módulo Módulo 03')).toBeInTheDocument();
    expect(screen.getByText('Próximo módulo · Módulo 04')).toBeInTheDocument();
    tick(8000);
    expect(where()).toBe('/aula/7?play=1');
  });

  it('último do curso com tudo concluído: mensagem de conclusão e links, sem contagem', () => {
    setup({ kind: 'end', pending: 0 });
    expect(screen.getByText('Você concluiu o curso')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Voltar ao curso' })).toHaveAttribute('href', '/curso/5');
    expect(screen.getByRole('link', { name: 'Biblioteca' })).toHaveAttribute('href', '/');
    expect(screen.getByRole('button', { name: 'Assistir de novo' })).toBeInTheDocument();
    expect(screen.queryByRole('switch')).toBeNull();
    tick(30000);
    expect(where()).toBe('/aula/6');
  });

  it('último do curso com pendências: fim do curso e quantas faltam', () => {
    setup({ kind: 'end', pending: 3 });
    expect(screen.getByText('Você chegou ao fim do curso')).toBeInTheDocument();
    expect(screen.getByText('Faltam 3 aulas não concluídas')).toBeInTheDocument();
    expect(screen.queryByText('Você concluiu o curso')).toBeNull();
  });

  it('uma pendência no singular', () => {
    setup({ kind: 'end', pending: 1 });
    expect(screen.getByText('Falta 1 aula não concluída')).toBeInTheDocument();
  });
});

describe('EndCard: acessibilidade', () => {
  it('é um grupo nomeado, não um modal, e o interruptor tem nome acessível', () => {
    setup(proxima);
    expect(screen.getByRole('group', { name: 'Fim da aula' })).toBeInTheDocument();
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(screen.getByRole('switch', { name: 'Reproduzir a próxima automaticamente' })).toBeInTheDocument();
  });
});

describe('EndCard: celular em retrato (compacto)', () => {
  const COMPACTO = '(max-width: 767px) and (orientation: portrait)';
  beforeEach(() => {
    vi.stubGlobal('matchMedia', (q: string) => ({ matches: q === COMPACTO, media: q, addEventListener() {}, removeEventListener() {} }));
  });
  afterEach(() => vi.unstubAllGlobals());

  it('esconde "Assistir de novo" e o interruptor atrás do botão Mais', () => {
    setup(proxima);
    expect(screen.getByRole('button', { name: 'Ir agora' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Cancelar' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Assistir de novo' })).toBeNull();
    expect(screen.queryByRole('switch')).toBeNull();
    const mais = screen.getByRole('button', { name: 'Mais' });
    expect(mais).toHaveAttribute('aria-expanded', 'false');
    fireEvent.click(mais);
    expect(mais).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getByRole('button', { name: 'Assistir de novo' })).toBeInTheDocument();
    expect(screen.getByRole('switch', { name: /Reproduzir a próxima automaticamente/ })).toBeInTheDocument();
  });

  it('o "Assistir de novo" dentro do Mais ainda reinicia o vídeo', () => {
    const { onReplay } = setup(proxima);
    fireEvent.click(screen.getByRole('button', { name: 'Mais' }));
    fireEvent.click(screen.getByRole('button', { name: 'Assistir de novo' }));
    expect(onReplay).toHaveBeenCalledTimes(1);
  });

  it('no fim do curso também compacta o "Assistir de novo"', () => {
    setup({ kind: 'end', pending: 0 });
    expect(screen.queryByRole('button', { name: 'Assistir de novo' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Mais' }));
    expect(screen.getByRole('button', { name: 'Assistir de novo' })).toBeInTheDocument();
  });
});
