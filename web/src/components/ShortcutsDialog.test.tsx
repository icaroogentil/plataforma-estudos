// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest';
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { useState } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ShortcutsDialog } from './ShortcutsDialog';

// jsdom não implementa showModal/close: simula o essencial (atributo open, evento close).
beforeEach(() => {
  HTMLDialogElement.prototype.showModal = function showModal(this: HTMLDialogElement) {
    this.setAttribute('open', '');
  };
  HTMLDialogElement.prototype.close = function close(this: HTMLDialogElement) {
    this.removeAttribute('open');
    this.dispatchEvent(new Event('close'));
  };
});
afterEach(() => {
  cleanup();
  Reflect.deleteProperty(HTMLDialogElement.prototype, 'showModal');
  Reflect.deleteProperty(HTMLDialogElement.prototype, 'close');
});

function Pai() {
  const [aberto, setAberto] = useState(false);
  return (
    <>
      <button type="button" onClick={() => setAberto(true)}>abrir</button>
      <ShortcutsDialog open={aberto} onClose={() => setAberto(false)} />
    </>
  );
}

describe('ShortcutsDialog', () => {
  it('fechado não expõe nada', () => {
    render(<Pai />);
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('aberto é um dialog com título e tabelas de atalhos agrupadas', () => {
    render(<Pai />);
    fireEvent.click(screen.getByText('abrir'));
    const dlg = screen.getByRole('dialog', { name: 'Atalhos de teclado' });
    expect(dlg.tagName).toBe('DIALOG');
    expect(within(dlg).getAllByRole('table').length).toBeGreaterThanOrEqual(3);
    const teclas = [...dlg.querySelectorAll('kbd')].map((k) => k.textContent);
    for (const t of ['Espaço', 'K', '←', 'J', '<', '>', '0', '9', 'M', 'F', 'I', 'T', 'N', 'P', 'C', '/', '?', 'Esc', 'Shift']) {
      expect(teclas).toContain(t);
    }
    for (const a of ['Picture-in-Picture', 'Modo teatro', 'Mostrar atalhos', 'Tocar/pausar']) {
      expect(within(dlg).getByText(new RegExp(a))).toBeInTheDocument();
    }
  });

  it('move o foco para dentro ao abrir e restaura no gatilho ao fechar pelo botão', () => {
    render(<Pai />);
    const gatilho = screen.getByText('abrir');
    gatilho.focus();
    fireEvent.click(gatilho);
    const dlg = screen.getByRole('dialog');
    expect(dlg.contains(document.activeElement)).toBe(true);
    fireEvent.click(within(dlg).getByRole('button', { name: 'Fechar' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(gatilho).toHaveFocus();
  });

  it('Esc (evento cancel) fecha e restaura o foco', () => {
    render(<Pai />);
    const gatilho = screen.getByText('abrir');
    gatilho.focus();
    fireEvent.click(gatilho);
    const dlg = document.querySelector('dialog') as HTMLDialogElement;
    act(() => {
      dlg.dispatchEvent(new Event('cancel', { cancelable: true }));
    });
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(gatilho).toHaveFocus();
  });

  it('Esc pelo teclado fecha mesmo quando o navegador não trata (fallback)', () => {
    render(<Pai />);
    fireEvent.click(screen.getByText('abrir'));
    fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Escape' });
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('Tab no último elemento volta ao primeiro (foco preso)', () => {
    render(<Pai />);
    fireEvent.click(screen.getByText('abrir'));
    const dlg = screen.getByRole('dialog');
    const botoes = within(dlg).getAllByRole('button');
    botoes[botoes.length - 1].focus();
    const ev = fireEvent.keyDown(botoes[botoes.length - 1], { key: 'Tab' });
    expect(ev).toBe(false);
    expect(botoes[0]).toHaveFocus();
    fireEvent.keyDown(botoes[0], { key: 'Tab', shiftKey: true });
    expect(botoes[botoes.length - 1]).toHaveFocus();
  });

  it('clicar no fundo (fora do conteúdo) fecha', () => {
    render(<Pai />);
    fireEvent.click(screen.getByText('abrir'));
    fireEvent.click(screen.getByRole('dialog'));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('clicar dentro do conteúdo não fecha', () => {
    render(<Pai />);
    fireEvent.click(screen.getByText('abrir'));
    fireEvent.click(screen.getByRole('heading', { name: 'Atalhos de teclado' }));
    expect(screen.getByRole('dialog')).toBeInTheDocument();
  });

  it('chama onClose uma única vez por fechamento', () => {
    const onClose = vi.fn();
    const { rerender } = render(<ShortcutsDialog open onClose={onClose} />);
    fireEvent.click(screen.getByRole('button', { name: 'Fechar' }));
    expect(onClose).toHaveBeenCalledTimes(1);
    rerender(<ShortcutsDialog open={false} onClose={onClose} />);
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});
