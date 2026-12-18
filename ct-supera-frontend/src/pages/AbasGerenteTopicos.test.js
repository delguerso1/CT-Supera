import { fireEvent, render, screen } from '@testing-library/react';
import GerenciarCandidaturasTrabalho from './GerenciarCandidaturasTrabalho';
import ControleFinanceiro from './ControleFinanceiro';
import api from '../services/api';

jest.mock('../services/api', () => ({
  __esModule: true,
  default: { get: jest.fn(), post: jest.fn(), put: jest.fn(), delete: jest.fn() },
  normalizeDrfNextUrl: (url) => url,
}));

beforeEach(() => {
  jest.clearAllMocks();
  api.get.mockImplementation((url) => {
    if (url === 'cts/trabalhe-conosco/') {
      return Promise.resolve({
        data: [
          {
            id: 1,
            nome_completo: 'Ana Candidata',
            email: 'ana@exemplo.com',
            telefone: '21999999999',
            tipo_vaga_display: 'Professor',
            mensagem: 'Quero trabalhar no CT.',
            data_envio: '2026-12-18T10:00:00',
          },
        ],
      });
    }
    if (url === 'financeiro/dashboard/') {
      return Promise.resolve({
        data: {
          meses: [12],
          total_pago: 1000,
          total_despesas: 200,
          total_salarios: 300,
          total_salarios_pagos: 300,
          saldo_final: 500,
          mensalidades: [],
          despesas: [],
          salarios: [],
        },
      });
    }
    return Promise.resolve({ data: [] });
  });
});

test('Trabalhe conosco: candidaturas abertas e mensagens retraídas', async () => {
  render(<GerenciarCandidaturasTrabalho />);
  expect(await screen.findByText('Ana Candidata')).toBeVisible();
  expect(
    screen.getByRole('button', { name: /Candidaturas recebidas/ })
  ).toHaveAttribute('aria-expanded', 'true');
  const mensagens = screen.getByRole('button', { name: /Mensagens/ });
  expect(mensagens).toHaveAttribute('aria-expanded', 'false');
  expect(screen.getByText(/Quero trabalhar no CT/)).not.toBeVisible();
  fireEvent.click(mensagens);
  expect(screen.getByText(/Quero trabalhar no CT/)).toBeVisible();
});

test('Controle Financeiro: resumo aberto e demais tópicos retraídos', async () => {
  render(<ControleFinanceiro user={{ tipo: 'gerente' }} onDataChange={jest.fn()} />);
  expect(await screen.findByText('Total Recebido:')).toBeVisible();
  expect(screen.getByRole('button', { name: /Resumo do mês/ })).toHaveAttribute(
    'aria-expanded',
    'true'
  );
  for (const nome of [/Aumento de mensalidade/, /Mensalidades/, /Despesas/, /Salários/]) {
    expect(screen.getByRole('button', { name: nome })).toHaveAttribute(
      'aria-expanded',
      'false'
    );
  }
  const mensalidades = screen.getByRole('button', { name: /Mensalidades/ });
  fireEvent.click(mensalidades);
  expect(screen.getByPlaceholderText('Buscar por nome do aluno…')).toBeVisible();
});
