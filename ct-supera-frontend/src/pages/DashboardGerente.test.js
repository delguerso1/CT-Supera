import { fireEvent, render, screen } from '@testing-library/react';
import DashboardGerente from './DashboardGerente';
import api from '../services/api';

jest.mock('../services/api', () => ({
  __esModule: true,
  default: { get: jest.fn() },
  mediaProfileBackgroundImageUrl: () => 'none',
}));

// virtual: o Jest do CRA não resolve os exports do react-router-dom v7.
// navigate estável: uma função nova a cada render recarregaria o dashboard.
const mockNavigate = jest.fn();
const mockSetSearchParams = jest.fn();
jest.mock(
  'react-router-dom',
  () => ({
    useNavigate: () => mockNavigate,
    useSearchParams: () => [new URLSearchParams(), mockSetSearchParams],
  }),
  { virtual: true }
);

// Seções pesadas do gerente viram stubs: o foco aqui é o shell da nova UI
// e a localização dos painéis (Receita em Relatórios; atenção/ocupação
// no Dashboard).
jest.mock('./CadastroUsuario', () => () => <div>Gestão de usuários existente</div>);
jest.mock('./ControleFinanceiro', () => () => <div>Financeiro existente</div>);
jest.mock('./RelatoriosGerente', () => () => <div>Relatórios existentes</div>);
jest.mock('./CadastroCentroTreinamento', () => () => <div>Centros existentes</div>);
jest.mock('./CadastroTurmas', () => () => <div>Turmas existentes</div>);
jest.mock('./GerenciarCandidaturasTrabalho', () => () => <div>Candidaturas existentes</div>);
jest.mock('./GerenciarCadastrosWellhub', () => () => <div>Wellhub existente</div>);

const painelGerente = {
  first_name: 'Carlos',
  last_name: 'Supera',
  email: 'carlos@exemplo.com',
  ativo: true,
  alunos_ativos: 148,
  alunos_inativos: 3,
  professores: 6,
  mensalidades_pendentes: 23,
  mensalidades_atrasadas_mes_corrente: 9,
  mensalidades_atrasadas_mais_30_dias: 2,
  mensalidades_pagas: 115,
  precadastros: 6,
  turmas: [],
  atividades_recentes: [],
};

const indicadores = {
  receita_mensal: [
    { ano: 2026, mes: 12, rotulo: 'dez/26', rotulo_longo: 'dezembro de 2026', total: 1950, quantidade: 13 },
  ],
  receita_total_6_meses: 1950,
  ocupacao_turmas: [],
  precisa_atencao: {
    mensalidades_atrasadas: 9,
    precadastros_pendentes: 6,
    parq_pendente: 1,
    contrato_pendente: 3,
    parq_ou_contrato_pendente: 3,
    turmas_cheias: 1,
  },
};

beforeEach(() => {
  jest.clearAllMocks();
  localStorage.setItem('token', 'token-de-teste');
  api.get.mockImplementation((url) => {
    if (url === 'funcionarios/painel-gerente/indicadores/') {
      return Promise.resolve({ data: indicadores });
    }
    return Promise.resolve({ data: painelGerente });
  });
});

test('nova UI do gerente: saudação clara, escopo .gerente-ui e painéis no Dashboard sem Receita', async () => {
  const { container } = render(
    <DashboardGerente user={{ tipo: 'gerente', first_name: 'Carlos' }} />
  );

  expect(await screen.findByText('Olá, Carlos')).toBeInTheDocument();
  expect(container.querySelector('.gerente-ui')).not.toBeNull();
  expect(container.querySelector('.gerente-sidebar')).not.toBeNull();
  expect(screen.getByText('CT SUPERA')).toBeInTheDocument();
  expect(screen.getByText('Gestão')).toBeInTheDocument();

  expect(await screen.findByText('Precisa de atenção')).toBeInTheDocument();
  expect(screen.getByText('Ocupação das turmas')).toBeInTheDocument();
  expect(screen.queryByText('Receita Mensal')).not.toBeInTheDocument();
});

test('Receita Mensal aparece só na aba Relatórios', async () => {
  render(<DashboardGerente user={{ tipo: 'gerente', first_name: 'Carlos' }} />);
  expect(await screen.findByText('Precisa de atenção')).toBeInTheDocument();

  fireEvent.click(screen.getByText('Relatórios'));

  expect(await screen.findByText('Receita Mensal')).toBeInTheDocument();
  expect(screen.getByText('Relatórios existentes')).toBeInTheDocument();
  expect(screen.queryByText('Precisa de atenção')).not.toBeInTheDocument();
  expect(screen.queryByText('Ocupação das turmas')).not.toBeInTheDocument();

  // Receita Mensal é o primeiro tópico da aba e já vem expandido;
  // dá para retrair e reexpandir pelo cabeçalho.
  const cabecalho = screen.getByRole('button', { name: /Receita Mensal/ });
  expect(cabecalho).toHaveAttribute('aria-expanded', 'true');
  expect(await screen.findByText('dez/26')).toBeVisible();
  fireEvent.click(cabecalho);
  expect(cabecalho).toHaveAttribute('aria-expanded', 'false');
  expect(screen.getByText('dez/26')).not.toBeVisible();
  fireEvent.click(cabecalho);
  expect(screen.getByText('dez/26')).toBeVisible();
});

test('Dashboard e Meu Perfil em tópicos expansíveis no padrão de Relatórios', async () => {
  render(<DashboardGerente user={{ tipo: 'gerente', first_name: 'Carlos' }} />);
  expect(await screen.findByText('Precisa de atenção')).toBeInTheDocument();

  // Indicadores e Precisa de atenção abertos; Ocupação e Atividades retraídos.
  expect(screen.getByRole('button', { name: /Indicadores/ })).toHaveAttribute('aria-expanded', 'true');
  expect(screen.getByRole('button', { name: /Precisa de atenção/ })).toHaveAttribute('aria-expanded', 'true');
  const ocupacao = screen.getByRole('button', { name: /Ocupação das turmas/ });
  expect(ocupacao).toHaveAttribute('aria-expanded', 'false');
  expect(screen.getByText('Nenhuma turma com alunos cadastrados.')).not.toBeVisible();
  fireEvent.click(ocupacao);
  expect(screen.getByText('Nenhuma turma com alunos cadastrados.')).toBeVisible();
  expect(screen.getByRole('button', { name: /Atividades Recentes/ })).toHaveAttribute('aria-expanded', 'false');

  // Meu Perfil: Foto e Dados pessoais como tópicos, ambos abertos.
  fireEvent.click(screen.getByText('Meu Perfil'));
  expect(await screen.findByRole('button', { name: /Foto de Perfil/ })).toHaveAttribute('aria-expanded', 'true');
  const dados = screen.getByRole('button', { name: /Dados pessoais/ });
  expect(dados).toHaveAttribute('aria-expanded', 'true');
  expect(screen.getByText('Editar Perfil')).toBeVisible();
  fireEvent.click(dados);
  expect(screen.getByText('Editar Perfil')).not.toBeVisible();
});
