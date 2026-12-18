import React from 'react';
import { render, screen } from '@testing-library/react';
import RegrasDesafio from './RegrasDesafio';
import DesafioAnoPublico from './DesafioAnoPublico';
import api from '../services/api';

jest.mock('../services/api', () => ({
  __esModule: true,
  default: { get: jest.fn() },
}));

test('Regras do Desafio apresenta as regras aprovadas', () => {
  render(<RegrasDesafio />);
  expect(screen.getByRole('button', { name: /Regras do Desafio/ })).toBeInTheDocument();
  expect(screen.getByText(/aluno mensalista/i)).toBeVisible();
  expect(screen.getByText(/Wellhub não entra/i)).toBeVisible();
  expect(screen.getByText(/Aula completa: 7 pontos/)).toBeVisible();
  expect(screen.getByText(/Presença sem check-in: 2 pontos/)).toBeVisible();
  expect(screen.getByText(/Check-in sem aula confirmada: 1 ponto/)).toBeVisible();
  expect(screen.getByText(/até o vencimento: 20 pontos/)).toBeVisible();
  expect(screen.getByText(/até 5 dias após o vencimento: 10 pontos/)).toBeVisible();
  expect(screen.getByText(/não zera/i)).toBeVisible();
  expect(screen.getByText(/5 melhores do ranking geral/)).toBeVisible();
  expect(screen.getByText(/participar vale/)).toBeVisible();
  expect(screen.getByText(/teto de 60/)).toBeVisible();
  expect(screen.getByText(/mínimo de 3 mensalidades/)).toBeVisible();
  // Prêmio em branco até o cliente decidir.
  expect(screen.getAllByText(/a definir pela direção do CT/).length).toBeGreaterThanOrEqual(2);
});

test('Desafio 2027 sem torneios mostra estado vazio e regras', async () => {
  api.get.mockResolvedValue({
    data: {
      ano: 2027,
      competicao: { nome: 'Desafio CT Supera 2027', premio_turno: '', premio_anual: '' },
      turno_atual: 1,
      top5_turno: [],
      podio_anual: [],
      eventos: [],
      regras: [],
    },
  });
  render(<DesafioAnoPublico ano={2027} />);
  expect(await screen.findByText('Nenhum torneio de 2027 anunciado ainda.')).toBeVisible();
  expect(screen.getByRole('button', { name: /Regras do Desafio/ })).toBeInTheDocument();
  expect(api.get).toHaveBeenCalledWith('pontuacao/publico/', { params: { ano: 2027 } });
});

test('Desafio 2027 lista torneio cadastrado e top 5', async () => {
  api.get.mockResolvedValue({
    data: {
      ano: 2027,
      competicao: { nome: 'Desafio CT Supera 2027', premio_turno: 'Camisa', premio_anual: '' },
      turno_atual: 1,
      top5_turno: [{ aluno_id: 1, nome: 'Ana S.', pontos: 27, posicao: 1 }],
      podio_anual: [{ aluno_id: 1, nome: 'Ana S.', pontos: 27, posicao: 1 }],
      eventos: [
        {
          id: 9,
          nome: 'Torneio de Verão',
          data: '2027-03-13',
          descricao: '',
          status: 'inscricoes_abertas',
          status_display: 'Inscrições abertas',
        },
      ],
      regras: [],
    },
  });
  render(<DesafioAnoPublico ano={2027} />);
  expect(await screen.findByText('Torneio de Verão')).toBeVisible();
  expect(screen.getByText(/Inscrições abertas/)).toBeVisible();
  expect(screen.getAllByText('Ana S.').length).toBeGreaterThanOrEqual(2);
});
