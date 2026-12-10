// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import type { ScanStatusDto } from '../../../shared/dto';
import { ScanSummary } from './ScanSummary';

const base: ScanStatusDto = { running: false, startedAt: null, finishedAt: Date.now(), error: null, result: { courses: 3, newCourses: 1, warnings: [], info: [] } };

describe('ScanSummary', () => {
  it('não renderiza nada antes da primeira varredura', () => {
    const { container } = render(<ScanSummary scan={{ ...base, finishedAt: null, result: null }} />);
    expect(container).toBeEmptyDOMElement();
  });

  it('mostra a linha de resumo com cursos e novos', () => {
    render(<ScanSummary scan={base} />);
    expect(screen.getByText(/Última varredura: hoje, \d\d:\d\d/)).toHaveTextContent('3 cursos · 1 novo');
    expect(screen.queryByText(/aviso/)).not.toBeInTheDocument();
  });

  it('avisos agrupados por curso, recolhidos por padrão, e expandem', () => {
    const scan = { ...base, result: { ...base.result!, warnings: ['Curso A: 2 aulas sem duração', 'Curso A: arquivo ausente', 'Curso B: moov no fim'], info: ['Curso C: bitrate médio 900 kbps'] } };
    render(<ScanSummary scan={scan} />);
    const resumo = screen.getByText('3 avisos');
    const detalhes = resumo.closest('details')!;
    expect(detalhes).not.toHaveAttribute('open');
    expect(detalhes.querySelectorAll('[data-testid="scan-group"]')).toHaveLength(2);
    expect(screen.getByText('Curso A', { selector: 'h3' })).toBeInTheDocument();
    expect(screen.getByText('2 aulas sem duração')).toBeInTheDocument();
    fireEvent.click(resumo);
    expect(detalhes).toHaveAttribute('open');
  });

  it('informações técnicas ficam num bloco discreto e recolhido', () => {
    const scan = { ...base, result: { ...base.result!, info: ['Curso A: bitrate médio 900 kbps'] } };
    render(<ScanSummary scan={scan} />);
    const det = screen.getByText(/Informações técnicas/).closest('details')!;
    expect(det).not.toHaveAttribute('open');
    expect(det).toHaveTextContent('bitrate médio 900 kbps');
  });

  it('mensagem sem prefixo vai para o grupo Geral', () => {
    render(<ScanSummary scan={{ ...base, result: { ...base.result!, warnings: ['algo estranho'] } }} />);
    expect(screen.getByText('Geral', { selector: 'h3' })).toBeInTheDocument();
    expect(screen.getByText('1 aviso')).toBeInTheDocument();
  });

  it('erro da varredura vira banner de perigo com nova tentativa', () => {
    const onRetry = vi.fn();
    render(<ScanSummary scan={{ ...base, error: 'disco cheio', result: null }} onRetry={onRetry} />);
    expect(screen.getByRole('alert')).toHaveTextContent('A varredura falhou: disco cheio');
    fireEvent.click(screen.getByRole('button', { name: 'Tentar de novo' }));
    expect(onRetry).toHaveBeenCalled();
  });
});
