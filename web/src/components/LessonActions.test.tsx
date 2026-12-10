// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import { LessonActions } from './LessonActions';

function montar(props: Partial<Parameters<typeof LessonActions>[0]> = {}) {
  const onToggle = vi.fn();
  render(
    <MemoryRouter>
      <LessonActions completed={false} prevId={1} nextId={3} nextTitle="Terceira" onToggle={onToggle} {...props} />
    </MemoryRouter>,
  );
  return onToggle;
}

describe('LessonActions', () => {
  it('toggleDisabled desabilita Concluir sem mudar o nome acessível', () => {
    const onToggle = montar({ toggleDisabled: true });
    const b = screen.getByRole('button', { name: 'Marcar como concluída' });
    expect(b).toBeDisabled();
    expect(b).toHaveAttribute('aria-disabled', 'true');
    fireEvent.click(b);
    expect(onToggle).not.toHaveBeenCalled();
  });

  it('por padrão Concluir fica habilitado', () => {
    montar();
    const b = screen.getByRole('button', { name: 'Marcar como concluída' });
    expect(b).toBeEnabled();
    expect(b).not.toHaveAttribute('aria-disabled');
  });

  it('Anterior e Próxima são links para as aulas vizinhas; a próxima mostra o título como dica', () => {
    montar();
    expect(screen.getByRole('link', { name: /Anterior/ })).toHaveAttribute('href', '/aula/1');
    const prox = screen.getByRole('link', { name: /Próxima/ });
    expect(prox).toHaveAttribute('href', '/aula/3');
    expect(prox).toHaveAttribute('title', 'Próxima: Terceira');
  });

  it('sem anterior/próxima os botões ficam desabilitados e não são links', () => {
    montar({ prevId: null, nextId: null });
    expect(screen.queryByRole('link')).toBeNull();
    expect(screen.getByRole('button', { name: /Anterior/ })).toBeDisabled();
    expect(screen.getByRole('button', { name: /Próxima/ })).toBeDisabled();
  });

  it('Concluir tem um só mecanismo de estado (rótulo), sem aria-pressed, e chama onToggle', () => {
    const onToggle = montar();
    const btn = screen.getByRole('button', { name: 'Marcar como concluída' });
    expect(btn).not.toHaveAttribute('aria-pressed');
    fireEvent.click(btn);
    expect(onToggle).toHaveBeenCalledTimes(1);
  });

  it('concluída: rótulo de desmarcar, sem aria-pressed, e Próxima vira primária', () => {
    montar({ completed: true });
    expect(screen.getByRole('button', { name: 'Desmarcar como concluída' })).not.toHaveAttribute('aria-pressed');
    expect(screen.getByRole('link', { name: /Próxima/ })).toHaveClass('btn-primary');
  });

  it('é um grupo nomeado (barra de ações da aula)', () => {
    montar();
    expect(screen.getByRole('group', { name: 'Ações da aula' })).toBeInTheDocument();
  });
});
