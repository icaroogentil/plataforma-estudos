// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ToastProvider, useToast, type ToastOptions } from './Toast';

function Trigger({ options }: { options: ToastOptions }) {
  const { show, dismiss } = useToast();
  return (
    <>
      <button type="button" onClick={() => show(options)}>disparar</button>
      <button type="button" onClick={() => dismiss()}>limpar</button>
    </>
  );
}

function setup(options: ToastOptions) {
  render(
    <ToastProvider>
      <Trigger options={options} />
    </ToastProvider>,
  );
}
const fire = () => fireEvent.click(screen.getByRole('button', { name: 'disparar' }));

beforeEach(() => vi.useFakeTimers());
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe('Toast', () => {
  it('as regiões vivas existem desde o início, vazias', () => {
    setup({ message: 'x' });
    expect(screen.getByRole('status')).toBeEmptyDOMElement();
    expect(screen.getByRole('status')).toHaveAttribute('aria-live', 'polite');
    expect(screen.getByRole('alert')).toBeEmptyDOMElement();
    expect(screen.getByRole('alert')).toHaveAttribute('aria-live', 'assertive');
  });

  it('mensagem comum aparece na região polite', () => {
    setup({ message: 'Curso confirmado' });
    fire();
    expect(screen.getByRole('status')).toHaveTextContent('Curso confirmado');
    expect(screen.getByRole('alert')).toBeEmptyDOMElement();
  });

  it('erro aparece na região assertive', () => {
    setup({ message: 'Falhou', tone: 'error' });
    fire();
    expect(screen.getByRole('alert')).toHaveTextContent('Falhou');
    expect(screen.getByRole('status')).toBeEmptyDOMElement();
  });

  it('ação "Desfazer" dispara o callback e fecha o toast', () => {
    const onAction = vi.fn();
    setup({ message: 'Aula concluída', action: { label: 'Desfazer', onAction } });
    fire();
    fireEvent.click(screen.getByRole('button', { name: 'Desfazer' }));
    expect(onAction).toHaveBeenCalledTimes(1);
    expect(screen.queryByText('Aula concluída')).not.toBeInTheDocument();
  });

  it('fecha sozinho após 5 s (sem ação)', () => {
    setup({ message: 'Oi' });
    fire();
    act(() => void vi.advanceTimersByTime(4999));
    expect(screen.getByText('Oi')).toBeInTheDocument();
    act(() => void vi.advanceTimersByTime(2));
    expect(screen.queryByText('Oi')).not.toBeInTheDocument();
  });

  it('com ação dura 10 s', () => {
    setup({ message: 'Oi', action: { label: 'Desfazer', onAction: () => {} } });
    fire();
    act(() => void vi.advanceTimersByTime(9999));
    expect(screen.getByText('Oi')).toBeInTheDocument();
    act(() => void vi.advanceTimersByTime(2));
    expect(screen.queryByText('Oi')).not.toBeInTheDocument();
  });

  it('durationMs configurável; 0 deixa persistente', () => {
    setup({ message: 'Rápido', durationMs: 1000 });
    fire();
    act(() => void vi.advanceTimersByTime(1001));
    expect(screen.queryByText('Rápido')).not.toBeInTheDocument();
    cleanup();
    setup({ message: 'Fixo', durationMs: 0 });
    fire();
    act(() => void vi.advanceTimersByTime(60000));
    expect(screen.getByText('Fixo')).toBeInTheDocument();
  });

  it('pausa o relógio com o ponteiro em cima e retoma ao sair', () => {
    setup({ message: 'Oi' });
    fire();
    const toast = screen.getByText('Oi').closest('.toast') as HTMLElement;
    act(() => void vi.advanceTimersByTime(3000));
    fireEvent.mouseEnter(toast);
    act(() => void vi.advanceTimersByTime(20000));
    expect(screen.getByText('Oi')).toBeInTheDocument();
    fireEvent.mouseLeave(toast);
    act(() => void vi.advanceTimersByTime(5001));
    expect(screen.queryByText('Oi')).not.toBeInTheDocument();
  });

  it('um por vez: o novo substitui o anterior', () => {
    function Two() {
      const { show } = useToast();
      return <button type="button" onClick={() => { show({ message: 'Primeiro' }); show({ message: 'Segundo' }); }}>dois</button>;
    }
    render(<ToastProvider><Two /></ToastProvider>);
    fireEvent.click(screen.getByRole('button', { name: 'dois' }));
    expect(screen.queryByText('Primeiro')).not.toBeInTheDocument();
    expect(screen.getByText('Segundo')).toBeInTheDocument();
  });

  it('botão de fechar remove o toast; dismiss() também', () => {
    setup({ message: 'Oi', durationMs: 0 });
    fire();
    fireEvent.click(screen.getByRole('button', { name: 'Fechar aviso' }));
    expect(screen.queryByText('Oi')).not.toBeInTheDocument();
    fire();
    fireEvent.click(screen.getByRole('button', { name: 'limpar' }));
    expect(screen.queryByText('Oi')).not.toBeInTheDocument();
  });

  it('useToast fora do provider lança erro claro', () => {
    const spy = vi.spyOn(console, 'error').mockImplementation(() => {});
    expect(() => render(<Trigger options={{ message: 'x' }} />)).toThrow(/ToastProvider/);
    spy.mockRestore();
  });
});
