import { fireEvent, render, screen } from '@testing-library/react';
import PainelGerenteIndicadores from './PainelGerenteIndicadores';
import api from '../services/api';

jest.mock('../services/api', () => ({
  __esModule: true,
  default: { get: jest.fn() },
}));

beforeEach(() => {
  jest.clearAllMocks();
});

const dados = {
  receita_mensal: [
    { ano: 2026, mes: 7, rotulo: 'jul/26', rotulo_longo: 'julho de 2026', total: 0, quantidade: 0 },
    { ano: 2026, mes: 8, rotulo: 'ago/26', rotulo_longo: 'agosto de 2026', total: 1500, quantidade: 10 },
    { ano: 2026, mes: 9, rotulo: 'set/26', rotulo_longo: 'setembro de 2026', total: 1650, quantidade: 11 },
    { ano: 2026, mes: 10, rotulo: 'out/26', rotulo_longo: 'outubro de 2026', total: 1800, quantidade: 12 },
    { ano: 2026, mes: 11, rotulo: 'nov/26', rotulo_longo: 'novembro de 2026', total: 1800, quantidade: 12 },
    { ano: 2026, mes: 12, rotulo: 'dez/26', rotulo_longo: 'dezembro de 2026', total: 1950, quantidade: 13 },
  ],
  receita_total_6_meses: 8700,
  ocupacao_turmas: [
    {
      id: 1,
      ct_nome: 'Praia',
      dias_semana: ['Segunda-feira'],
      horario: '18:00',
      capacidade_maxima: 2,
      capacidade_definida: true,
      alunos_ativos: 2,
      vagas_disponiveis: 0,
      percentual_ocupacao: 100,
      cheia: true,
    },
    {
      id: 2,
      ct_nome: 'Praia',
      dias_semana: ['Terça-feira'],
      horario: '19:00',
      capacidade_maxima: 0,
      capacidade_definida: false,
      alunos_ativos: 3,
      vagas_disponiveis: null,
      percentual_ocupacao: null,
      cheia: false,
    },
  ],
  precisa_atencao: {
    mensalidades_atrasadas: 4,
    precadastros_pendentes: 2,
    parq_pendente: 1,
    contrato_pendente: 3,
    parq_ou_contrato_pendente: 3,
    turmas_cheias: 1,
  },
};

test('Dashboard: Precisa de atenção + Ocupação, sem Receita Mensal', async () => {
  api.get.mockResolvedValue({ data: dados });
  const onAbrirSecao = jest.fn();
  render(<PainelGerenteIndicadores variante="dashboard" onAbrirSecao={onAbrirSecao} />);

  expect(await screen.findByText('Precisa de atenção')).toBeInTheDocument();
  expect(screen.getByText('Ocupação das turmas')).toBeInTheDocument();
  expect(screen.queryByText('Receita Mensal')).not.toBeInTheDocument();
  expect(screen.queryByText('dez/26')).not.toBeInTheDocument();
  expect(screen.getByText('Cheia')).toBeInTheDocument();
  expect(screen.getByText('capacidade não definida')).toBeInTheDocument();
  expect(api.get).toHaveBeenCalledWith('funcionarios/painel-gerente/indicadores/');

  fireEvent.click(screen.getByText('Mensalidades atrasadas'));
  expect(onAbrirSecao).toHaveBeenCalledWith('financeiro');
});

test('Relatórios: só Receita Mensal, sem atenção nem ocupação', async () => {
  api.get.mockResolvedValue({ data: dados });
  render(<PainelGerenteIndicadores variante="relatorios" />);

  expect(await screen.findByText('Receita Mensal')).toBeInTheDocument();
  expect(screen.getByText('dez/26')).toBeInTheDocument();
  expect(screen.queryByText('Precisa de atenção')).not.toBeInTheDocument();
  expect(screen.queryByText('Ocupação das turmas')).not.toBeInTheDocument();
  expect(api.get).toHaveBeenCalledWith('funcionarios/painel-gerente/indicadores/');
});

test('Dashboard: turma sem alunos fica escondida da ocupação', async () => {
  api.get.mockResolvedValue({
    data: {
      ...dados,
      ocupacao_turmas: [
        ...dados.ocupacao_turmas,
        {
          id: 3,
          ct_nome: 'Vazia',
          dias_semana: ['Quarta-feira'],
          horario: '07:00',
          capacidade_maxima: 10,
          capacidade_definida: true,
          alunos_ativos: 0,
          vagas_disponiveis: 10,
          percentual_ocupacao: 0,
          cheia: false,
        },
      ],
    },
  });
  render(<PainelGerenteIndicadores variante="dashboard" onAbrirSecao={jest.fn()} />);

  expect(await screen.findByText('Ocupação das turmas')).toBeInTheDocument();
  expect(screen.queryByText(/Vazia/)).not.toBeInTheDocument();
  expect(screen.queryByText(/07:00/)).not.toBeInTheDocument();
  // Turmas com alunos continuam, inclusive capacidade não definida.
  expect(screen.getByText('Cheia')).toBeInTheDocument();
  expect(screen.getByText('capacidade não definida')).toBeInTheDocument();
});

test('Dashboard: nenhuma turma com alunos mostra estado vazio', async () => {
  api.get.mockResolvedValue({ data: { ...dados, ocupacao_turmas: [] } });
  render(<PainelGerenteIndicadores variante="dashboard" onAbrirSecao={jest.fn()} />);

  expect(
    await screen.findByText('Nenhuma turma com alunos cadastrados.')
  ).toBeInTheDocument();
  expect(screen.getByText('Precisa de atenção')).toBeInTheDocument();
});

test('falha da API no Dashboard mostra aviso sem quebrar a tela', async () => {
  api.get.mockRejectedValue(new Error('rede'));
  render(<PainelGerenteIndicadores variante="dashboard" onAbrirSecao={jest.fn()} />);
  expect(
    await screen.findByText(/Não foi possível carregar Ocupação e Precisa de atenção/i)
  ).toBeInTheDocument();
});

test('falha da API em Relatórios mostra aviso da Receita Mensal', async () => {
  api.get.mockRejectedValue(new Error('rede'));
  render(<PainelGerenteIndicadores variante="relatorios" />);
  expect(
    await screen.findByText(/Não foi possível carregar a Receita Mensal/i)
  ).toBeInTheDocument();
});
