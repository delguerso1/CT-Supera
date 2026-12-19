import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import RegrasDesafio from './RegrasDesafio';
import DesafioAnoPublico from './DesafioAnoPublico';
import DesafioAluno from './DesafioAluno';
import DesafioGerente from './DesafioGerente';
import api from '../services/api';

jest.mock('../services/api', () => ({
  __esModule: true,
  default: { get: jest.fn(), post: jest.fn(), put: jest.fn() },
}));

beforeEach(() => {
  api.get.mockReset();
  api.post.mockReset();
  api.put.mockReset();
});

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

test('Desafio 2027 mostra rankings e regras, sem a agenda de torneios', async () => {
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
  expect(await screen.findByText('Ninguém pontuou neste turno ainda.')).toBeVisible();
  expect(screen.getByRole('button', { name: /Regras do Desafio/ })).toBeInTheDocument();
  expect(screen.queryByText('Nenhum torneio de 2027 anunciado ainda.')).not.toBeInTheDocument();
  expect(api.get).toHaveBeenCalledWith('pontuacao/publico/', { params: { ano: 2027 } });
});

test('Desafio 2027 lista top 5 e pódio anual', async () => {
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
  expect(await screen.findAllByText('Ana S.')).toHaveLength(2);
  expect(screen.queryByText('Torneio de Verão')).not.toBeInTheDocument();
});

test('vista de torneios 2027 lista a agenda sem rankings', async () => {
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
  render(<DesafioAnoPublico ano={2027} vista="torneios" />);
  expect(await screen.findByText('Torneio de Verão')).toBeVisible();
  expect(screen.getByText(/Inscrições abertas/)).toBeVisible();
  expect(screen.queryByText('Ana S.')).not.toBeInTheDocument();
});


const rankingFake = (n, prefixo = 'Aluno') =>
  Array.from({ length: n }, (_, i) => ({
    aluno_id: i + 1,
    nome: `${prefixo} ${i + 1}`,
    pontos: 100 - i,
    posicao: i + 1,
    presencas_confirmadas: 10,
    checkins_confirmados: 9,
    mensalidades_ate_vencimento: 3,
    faltas: 1,
  }));

test('Regras do Desafio alinhadas à esquerda', () => {
  const { container } = render(
    <div style={{ textAlign: 'center' }}>
      <RegrasDesafio />
    </div>
  );
  const regras = container.querySelector('[aria-label="Regras do Desafio"]');
  expect(regras.style.textAlign).toBe('left');
  const item = screen.getByText(/aluno mensalista/i).closest('li');
  expect(item.closest('ul').style.textAlign).toBe('left');
});

test('ranking do gerente pagina de 10 em 10 com última página parcial', async () => {
  api.get.mockResolvedValue({
    data: {
      competicao: { nome: 'Desafio CT Supera 2027', premio_turno: '', premio_anual: '' },
      ranking_turno1: rankingFake(25),
      ranking_turno2: rankingFake(3, 'Segundo'),
      ranking_anual: rankingFake(25, 'Anual'),
      alunos: [],
      lancamentos_recentes: [],
      eventos: [],
      regras: [],
    },
  });
  render(<DesafioGerente />);
  expect(await screen.findByText('Aluno 1')).toBeVisible();
  expect(screen.getByText('Aluno 10')).toBeVisible();
  expect(screen.queryByText('Aluno 11')).not.toBeInTheDocument();
  expect(screen.getAllByText('Página 1 de 3 · 25 itens').length).toBe(2); // turno 1 + anual
  // Ranking com 3 alunos não mostra controles.
  expect(screen.queryByLabelText('Paginação: ranking do 2º turno')).not.toBeInTheDocument();

  fireEvent.click(screen.getByRole('button', { name: 'Próxima página: ranking do 1º turno' }));
  expect(screen.getByText('Aluno 11')).toBeVisible();
  expect(screen.queryByText('Aluno 1')).not.toBeInTheDocument();
  expect(screen.getByText('Página 2 de 3 · 25 itens')).toBeVisible();

  fireEvent.click(screen.getByRole('button', { name: 'Próxima página: ranking do 1º turno' }));
  expect(screen.getByText('Aluno 25')).toBeVisible();
  expect(screen.getByText('Página 3 de 3 · 25 itens')).toBeVisible();
  expect(screen.getByRole('button', { name: 'Próxima página: ranking do 1º turno' })).toBeDisabled();

  fireEvent.click(screen.getByRole('button', { name: 'Página anterior: ranking do 1º turno' }));
  expect(screen.getByText('Página 2 de 3 · 25 itens')).toBeVisible();
});

test('próximos torneios públicos paginam acima de 10', async () => {
  const eventos = Array.from({ length: 12 }, (_, i) => ({
    id: i + 1,
    nome: `Torneio ${i + 1}`,
    data: '2027-03-13',
    descricao: '',
    status: 'anunciado',
    status_display: 'Anunciado',
  }));
  api.get.mockResolvedValue({
    data: {
      ano: 2027,
      competicao: { nome: 'Desafio CT Supera 2027', premio_turno: '', premio_anual: '' },
      turno_atual: 1,
      top5_turno: [],
      podio_anual: [],
      eventos,
      regras: [],
    },
  });
  render(<DesafioAnoPublico ano={2027} vista="torneios" />);
  expect(await screen.findByText('Torneio 10')).toBeVisible();
  expect(screen.queryByText('Torneio 11')).not.toBeInTheDocument();
  fireEvent.click(
    screen.getByRole('button', { name: 'Próxima página: próximos torneios de 2027' })
  );
  expect(screen.getByText('Torneio 12')).toBeVisible();
  expect(screen.getByText('Página 2 de 2 · 12 itens')).toBeVisible();
});

test('extrato do aluno busca página no backend', async () => {
  const pagina = (n, totalPaginas, total, itens) => ({
    data: {
      competicao: { nome: 'Desafio CT Supera 2027', premio_turno: '', premio_anual: '' },
      turno_atual: 1,
      meus_pontos_turno: 70,
      minha_posicao_turno: 2,
      meus_pontos_anual: 70,
      minha_posicao_anual: 2,
      bonus_anual: { status: 'provisorio', pontos: 15, mensalidades_pagas_em_dia: 3, minimo_mensalidades: 3 },
      top5_turno: [],
      podio_anual: [],
      extrato: { itens, pagina: n, por_pagina: 10, total, total_paginas: totalPaginas },
      regras: [],
    },
  });
  const lanc = (id) => ({
    id,
    data_referencia: '2027-02-01',
    descricao: `Lançamento ${id}`,
    escopo: 'turno',
    pontos: 7,
  });
  api.get
    .mockResolvedValueOnce(pagina(1, 2, 12, Array.from({ length: 10 }, (_, i) => lanc(i + 1))))
    .mockResolvedValueOnce(pagina(2, 2, 12, [lanc(11), lanc(12)]));
  render(<DesafioAluno />);
  // Abre o tópico do extrato.
  fireEvent.click(await screen.findByRole('button', { name: /Meu extrato de pontos/ }));
  expect(screen.getByText('Lançamento 10')).toBeVisible();
  expect(screen.queryByText('Lançamento 11')).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'Próxima página: extrato de pontos' }));
  expect(await screen.findByText('Lançamento 12')).toBeVisible();
  expect(api.get).toHaveBeenLastCalledWith('pontuacao/meu/', {
    params: { extrato_pagina: 2 },
  });
});

const dadosAluno = (pagina, itens) => ({
  data: {
    competicao: { nome: 'Desafio CT Supera 2027', premio_turno: '', premio_anual: '' },
    turno_atual: 1,
    meus_pontos_turno: 70,
    minha_posicao_turno: 2,
    meus_pontos_anual: 70,
    minha_posicao_anual: 2,
    bonus_anual: { status: 'provisorio', pontos: 15, mensalidades_pagas_em_dia: 3, minimo_mensalidades: 3 },
    top5_turno: [{ aluno_id: 1, nome: 'Ana S.', pontos: 70, posicao: 1 }],
    podio_anual: [{ aluno_id: 1, nome: 'Ana S.', pontos: 70, posicao: 1 }],
    extrato: { itens, pagina, por_pagina: 10, total: 12, total_paginas: 2 },
    regras: [],
  },
});

test('falha ao paginar o extrato mantém o painel do aluno visível', async () => {
  const lanc = (id) => ({
    id,
    data_referencia: '2027-02-01',
    descricao: `Lançamento ${id}`,
    escopo: 'turno',
    pontos: 7,
  });
  api.get
    .mockResolvedValueOnce(dadosAluno(1, Array.from({ length: 10 }, (_, i) => lanc(i + 1))))
    .mockRejectedValueOnce(new Error('falha de rede'))
    .mockResolvedValueOnce(dadosAluno(2, [lanc(11), lanc(12)]));
  render(<DesafioAluno />);
  expect(await screen.findByText('Pontos no ano')).toBeVisible();
  fireEvent.click(screen.getByRole('button', { name: /Meu extrato de pontos/ }));
  expect(screen.getByText('Lançamento 10')).toBeVisible();
  fireEvent.click(screen.getByRole('button', { name: 'Próxima página: extrato de pontos' }));
  expect(
    await screen.findByText('Não foi possível carregar esta página do extrato. Tente de novo.')
  ).toBeVisible();
  expect(screen.getByText('Pontos no ano')).toBeVisible();
  expect(screen.getByText('Lançamento 10')).toBeVisible();
  expect(screen.getAllByText('Ana S.').length).toBeGreaterThanOrEqual(1);
  expect(
    screen.queryByText('Não foi possível carregar o Desafio agora. Tente de novo em instantes.')
  ).not.toBeInTheDocument();

  fireEvent.click(screen.getByRole('button', { name: 'Próxima página: extrato de pontos' }));
  expect(await screen.findByText('Lançamento 12')).toBeVisible();
  expect(api.get).toHaveBeenLastCalledWith('pontuacao/meu/', {
    params: { extrato_pagina: 2 },
  });
  expect(
    screen.queryByText('Não foi possível carregar esta página do extrato. Tente de novo.')
  ).not.toBeInTheDocument();
});

const dadosGerente = (premioTurno = '', premioAnual = '') => ({
  data: {
    competicao: {
      nome: 'Desafio CT Supera 2027',
      premio_turno: premioTurno,
      premio_anual: premioAnual,
    },
    ranking_turno1: rankingFake(2),
    ranking_turno2: rankingFake(1, 'Segundo'),
    ranking_anual: rankingFake(2, 'Anual'),
    alunos: [{ id: 1, nome: 'Ana Silva' }],
    lancamentos_recentes: [],
    eventos: [
      {
        id: 9,
        nome: 'Torneio de Verão',
        data: '2027-03-13',
        status: 'inscricoes_abertas',
        status_display: 'Inscrições abertas',
      },
    ],
    regras: [],
  },
});

test('edição de prêmios não salva sobrevive a outro lançamento', async () => {
  api.get.mockResolvedValue(dadosGerente());
  api.post.mockResolvedValue({ data: { id: 1, pontos: 30, duplicado: false } });
  render(<DesafioGerente />);
  fireEvent.click(await screen.findByRole('button', { name: /Prêmios/ }));
  const premioTurno = screen.getByPlaceholderText('Ex.: camisa do CT');
  fireEvent.change(premioTurno, { target: { value: 'Camisa rascunho' } });
  expect(premioTurno).toHaveValue('Camisa rascunho');

  fireEvent.click(screen.getByRole('button', { name: /Torneios do ano/ }));
  fireEvent.change(screen.getAllByLabelText('Aluno')[0], { target: { value: '1' } });
  fireEvent.change(screen.getByLabelText('Torneio'), { target: { value: '9' } });
  fireEvent.click(screen.getByRole('button', { name: 'Lançar pontos' }));
  expect(await screen.findByText('Pontos de torneio lançados (só pódio anual).')).toBeVisible();
  expect(screen.getByPlaceholderText('Ex.: camisa do CT')).toHaveValue('Camisa rascunho');
});

test('lançamento duplicado de torneio não finge que a colocação mudou', async () => {
  api.get.mockResolvedValue(dadosGerente());
  api.post.mockResolvedValue({ data: { id: 1, pontos: 30, duplicado: true } });
  render(<DesafioGerente />);
  fireEvent.click(await screen.findByRole('button', { name: /Torneios do ano/ }));
  fireEvent.change(screen.getAllByLabelText('Aluno')[0], { target: { value: '1' } });
  fireEvent.change(screen.getByLabelText('Torneio'), { target: { value: '9' } });
  fireEvent.click(screen.getByRole('button', { name: 'Lançar pontos' }));
  expect(
    await screen.findByText(
      'Este aluno já tem esses pontos de torneio lançados. A pontuação não foi alterada.'
    )
  ).toBeVisible();
  expect(screen.queryByText('Pontos de torneio lançados (só pódio anual).')).not.toBeInTheDocument();
});
