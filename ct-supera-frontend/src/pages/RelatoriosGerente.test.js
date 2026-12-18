import { fireEvent, render, screen } from '@testing-library/react';
import RelatoriosGerente from './RelatoriosGerente';
import api from '../services/api';

jest.mock('../services/api', () => ({
  __esModule: true,
  default: { get: jest.fn() },
}));

// jsPDF não carrega no Jest (TextEncoder); aqui só a UI dos tópicos importa.
jest.mock('../utils/relatoriosPdf', () => ({
  downloadPdfRelatorioAlunos: jest.fn(),
  downloadPdfRelatorioFinanceiro: jest.fn(),
  downloadPdfRelatorioWellhub: jest.fn(),
  downloadPdfRelatorioExAlunosPendencias: jest.fn(),
}));

beforeEach(() => {
  jest.clearAllMocks();
  api.get.mockImplementation((url) => {
    if (url.startsWith('financeiro/dashboard/')) {
      return Promise.resolve({
        data: {
          total_pago: 1000,
          total_despesas: 100,
          total_salarios: 0,
          total_salarios_pagos: 0,
          saldo_final: 900,
          matriculas_no_mes: 1,
          desistencias_no_mes: 0,
          desistencias_alunos: [],
        },
      });
    }
    if (url.startsWith('financeiro/relatorio/por-centro/')) {
      return Promise.resolve({
        data: {
          atual: { centros: [], totais: {}, centros_com_wellhub: 0, wellhub_alunos: [] },
          comparacao: { centros: [], totais: {} },
        },
      });
    }
    if (url.startsWith('financeiro/relatorio/ex-alunos-pendencias/')) {
      return Promise.resolve({
        data: { total_ex_alunos: 0, total_parcelas: 0, valor_total: 0, itens: [] },
      });
    }
    return Promise.resolve({ data: [] });
  });
});

test('aba Relatórios em tópicos retraídos, expandindo um a um sem perder funções', async () => {
  render(<RelatoriosGerente user={{ tipo: 'gerente' }} />);

  const mensal = await screen.findByRole('button', { name: /Relatório mensal/ });
  const porCentro = screen.getByRole('button', {
    name: /Financeiro por centro de treinamento/,
  });
  const exportar = screen.getByRole('button', { name: /Exportar PDF/ });
  const presencas = screen.getByRole('button', {
    name: /Presenças e observações do professor/,
  });

  // Todos começam retraídos (a Receita Mensal, fora daqui, é a expandida).
  for (const cabecalho of [mensal, porCentro, exportar, presencas]) {
    expect(cabecalho).toHaveAttribute('aria-expanded', 'false');
  }
  expect(screen.getByText('Relatório de alunos (completo)')).not.toBeVisible();

  // Expandir Exportar PDF mostra os botões de gerar, sem abrir os outros.
  fireEvent.click(exportar);
  expect(exportar).toHaveAttribute('aria-expanded', 'true');
  expect(screen.getByText('Relatório de alunos (completo)')).toBeVisible();
  expect(screen.getByText('Relatório financeiro do período')).toBeVisible();
  expect(mensal).toHaveAttribute('aria-expanded', 'false');

  // Expandir o mensal mostra os indicadores e o seletor de mês/ano.
  fireEvent.click(mensal);
  expect(await screen.findByText('Mensalidades do mês')).toBeVisible();
  expect(screen.getAllByText('Recebido').length).toBeGreaterThan(0);

  // Retrair e reexpandir Presenças mantém os filtros montados.
  fireEvent.click(presencas);
  const filtroInicio = screen.getByPlaceholderText('01-04-2026');
  fireEvent.change(filtroInicio, { target: { value: '01-12-2026' } });
  fireEvent.click(presencas);
  expect(filtroInicio).not.toBeVisible();
  fireEvent.click(presencas);
  expect(screen.getByPlaceholderText('01-04-2026')).toHaveValue('01-12-2026');
});
