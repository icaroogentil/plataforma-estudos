// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { CourseToolbar } from './CourseToolbar';

function setup(over: Partial<Parameters<typeof CourseToolbar>[0]> = {}) {
  const props = {
    texto: '',
    onTexto: vi.fn(),
    resultados: null as number | null,
    ocultarConcluidas: false,
    onOcultarConcluidas: vi.fn(),
    onExpandirTudo: vi.fn(),
    onRecolherTudo: vi.fn(),
    ...over,
  };
  const view = render(<CourseToolbar {...props} />);
  return { props, ...view };
}

const campo = () => screen.getByRole('searchbox', { name: 'Buscar neste curso' });

describe('CourseToolbar: busca', () => {
  it('campo de busca com rótulo acessível e sem botão de limpar quando vazio', () => {
    setup();
    expect(campo()).toHaveAttribute('type', 'search');
    expect(screen.queryByRole('button', { name: 'Limpar busca' })).toBeNull();
  });

  it('campo de busca sem autocompletar nem corretor ortográfico, com name', () => {
    setup();
    expect(campo()).toHaveAttribute('name', 'busca');
    expect(campo()).toHaveAttribute('autocomplete', 'off');
    expect(campo()).toHaveAttribute('spellcheck', 'false');
  });

  it('avisa o texto só depois de uma pausa curta (debounce), com o último valor', async () => {
    const { props } = setup();
    fireEvent.change(campo(), { target: { value: 'pr' } });
    fireEvent.change(campo(), { target: { value: 'pre' } });
    expect(props.onTexto).not.toHaveBeenCalled();
    await waitFor(() => expect(props.onTexto).toHaveBeenCalledTimes(1));
    expect(props.onTexto).toHaveBeenCalledWith('pre');
    expect(campo()).toHaveValue('pre');
  });

  it('Esc limpa na hora (sem esperar o debounce) e mantém o foco no campo', () => {
    const { props } = setup({ texto: 'abc' });
    campo().focus();
    fireEvent.keyDown(campo(), { key: 'Escape' });
    expect(props.onTexto).toHaveBeenCalledWith('');
    expect(campo()).toHaveValue('');
    expect(campo()).toHaveFocus();
  });

  it('Esc com o campo vazio não faz nada', () => {
    const { props } = setup();
    fireEvent.keyDown(campo(), { key: 'Escape' });
    expect(props.onTexto).not.toHaveBeenCalled();
  });

  it('botão limpar esvazia na hora e devolve o foco ao campo', () => {
    const { props } = setup({ texto: 'abc' });
    fireEvent.click(screen.getByRole('button', { name: 'Limpar busca' }));
    expect(props.onTexto).toHaveBeenCalledWith('');
    expect(campo()).toHaveValue('');
    expect(campo()).toHaveFocus();
  });

  it('acompanha o texto vindo de fora (Limpar filtros da página)', () => {
    const { rerender, props } = setup({ texto: 'abc' });
    expect(campo()).toHaveValue('abc');
    rerender(<CourseToolbar {...props} texto="" />);
    expect(campo()).toHaveValue('');
  });

  it('a tecla / fora de campos de texto foca a busca', () => {
    setup();
    fireEvent.keyDown(document.body, { key: '/' });
    expect(campo()).toHaveFocus();
  });

  it('a tecla / dentro de outro campo, ou com modificador, não rouba o foco', () => {
    setup();
    const outro = document.createElement('input');
    document.body.appendChild(outro);
    outro.focus();
    fireEvent.keyDown(outro, { key: '/' });
    expect(outro).toHaveFocus();
    outro.blur();
    fireEvent.keyDown(document.body, { key: '/', ctrlKey: true });
    expect(campo()).not.toHaveFocus();
    outro.remove();
  });
});

describe('CourseToolbar: contagem viva', () => {
  const regiao = () => screen.getByRole('status');

  it('a região viva é polida, existe sempre e fica vazia sem busca', () => {
    setup();
    expect(regiao()).toHaveAttribute('aria-live', 'polite');
    expect(regiao()).toHaveTextContent('');
  });

  it('plural, singular e nenhum resultado', () => {
    const { rerender, props } = setup({ texto: 'aula', resultados: 12 });
    expect(regiao()).toHaveTextContent('12 resultados');
    rerender(<CourseToolbar {...props} texto="aula" resultados={1} />);
    expect(regiao()).toHaveTextContent('1 resultado');
    expect(regiao()).not.toHaveTextContent('resultados');
    rerender(<CourseToolbar {...props} texto="xyz" resultados={0} />);
    expect(regiao()).toHaveTextContent('Nenhum resultado para “xyz”');
  });
});

describe('CourseToolbar: filtros e ações', () => {
  it('interruptor "Ocultar concluídas" reflete e avisa a mudança', () => {
    const { props } = setup({ ocultarConcluidas: true });
    const sw = screen.getByRole('switch', { name: 'Ocultar concluídas' });
    expect(sw).toBeChecked();
    fireEvent.click(sw);
    expect(props.onOcultarConcluidas).toHaveBeenCalledWith(false);
  });

  it('Expandir tudo e Recolher tudo chamam os callbacks', () => {
    const { props } = setup();
    fireEvent.click(screen.getByRole('button', { name: 'Expandir tudo' }));
    fireEvent.click(screen.getByRole('button', { name: 'Recolher tudo' }));
    expect(props.onExpandirTudo).toHaveBeenCalledTimes(1);
    expect(props.onRecolherTudo).toHaveBeenCalledTimes(1);
  });

  it('durante a busca com texto, Expandir/Recolher tudo ficam desabilitados', () => {
    setup({ texto: 'abc', resultados: 2 });
    expect(screen.getByRole('button', { name: 'Expandir tudo' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Recolher tudo' })).toBeDisabled();
  });
});
