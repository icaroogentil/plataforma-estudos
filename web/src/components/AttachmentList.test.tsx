// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest';
import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { AttachmentList } from './AttachmentList';

describe('AttachmentList', () => {
  it('não renderiza nada sem anexos', () => {
    const { container } = render(<AttachmentList title="Anexos" attachments={[]} />);
    expect(container).toBeEmptyDOMElement();
  });

  it('PDF abre em nova aba, áudio tem player e o resto baixa', () => {
    render(
      <AttachmentList
        title="Anexos"
        attachments={[
          { id: 1, name: 'Roteiro.pdf', kind: 'pdf', size: 2048 },
          { id: 2, name: 'Faixa.mp3', kind: 'audio', size: 1024 },
          { id: 3, name: 'Pacote.apkg', kind: 'arquivo', size: 5 * 1024 * 1024 },
        ]}
      />,
    );
    const pdf = screen.getByRole('link', { name: 'Roteiro.pdf' });
    expect(pdf).toHaveAttribute('href', '/files/1');
    expect(pdf).toHaveAttribute('target', '_blank');
    const file = screen.getByRole('link', { name: 'Pacote.apkg' });
    expect(file).toHaveAttribute('href', '/files/3');
    expect(file).toHaveAttribute('download');
    const audio = document.querySelector('audio');
    expect(audio).toHaveAttribute('src', '/files/2');
    expect(screen.getByText('Faixa.mp3')).toBeInTheDocument();
  });
});
