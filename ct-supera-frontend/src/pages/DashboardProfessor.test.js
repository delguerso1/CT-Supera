import { fireEvent, render, screen } from '@testing-library/react';
import DashboardProfessor from './DashboardProfessor';
import api from '../services/api';

jest.mock(
  'react-router-dom',
  () => ({
    useNavigate: () => jest.fn(),
  }),
  { virtual: true }
);

jest.mock('../services/api', () => ({
  __esModule: true,
  default: { get: jest.fn(), post: jest.fn(), put: jest.fn(), delete: jest.fn() },
  mediaProfileBackgroundImageUrl: () => undefined,
}));

const professor = {
  id: 7,
  first_name: 'Paulo',
  last_name: 'Professor',
  email: 'paulo@exemplo.com',
  telefone: '21999999999',
  endereco: 'Rua Exemplo, 1',
  data_nascimento: '1990-01-15',
  ativo: true,
  foto_perfil: null,
};

const turmas = [
  {
    id: 11,
    ct: 3,
    ct_nome: 'Centro Itaipuaçu',
    professor_nomes: ['Paulo Professor'],
    dias_semana_nomes: ['Segunda', 'Quarta'],
    horario: '19:00',
    alunos_count: 8,
    capacidade_maxima: 12,
  },
];

beforeEach(() => {
  jest.clearAllMocks();
  api.get.mockImplementation((url) => {
    if (url === 'turmas/') return Promise.resolve({ data: turmas });
    if (url === 'funcionarios/painel-professor/') {
      return Promise.resolve({ data: professor });
    }
    if (url === 'funcionarios/verificar-checkin/11/') {
      return Promise.resolve({
        data: {
          data: '2026-12-18',
          alunos: [
            { id: 21, nome: 'Ana Aluna', tipo: 'aluno', checkin_realizado: true },
          ],
        },
      });
    }
    if (url === 'wellhub/checkins-avulsos/') {
      return Promise.resolve({
        data: [
          {
            id: 5,
            cadastro_nome: 'Bia Souza',
            horario: '19:07',
            turma_horario: '19:00',
            ct_nome: 'Centro Itaipuaçu',
          },
        ],
      });
    }
    if (url === 'funcionarios/observacao-aula/11/') {
      return Promise.resolve({ data: { pode_editar: true, texto: '' } });
    }
    return Promise.resolve({ data: [] });
  });
});

function renderProfessor() {
  return render(<DashboardProfessor user={{ id: 7, tipo: 'professor' }} />);
}

test('Dashboard do professor: saudação clara e tópicos abertos retraíveis', async () => {
  const { container } = renderProfessor();
  expect(await screen.findByText('Olá, Paulo')).toBeVisible();
  expect(container.querySelector('.professor-ui')).not.toBeNull();
  expect(screen.getByText('CT SUPERA')).toBeVisible();

  const indicadores = screen.getByRole('button', { name: /Indicadores/ });
  expect(indicadores).toHaveAttribute('aria-expanded', 'true');
  expect(screen.getByText('Turmas Ativas')).toBeVisible();

  const centros = screen.getByRole('button', { name: /Centros de Treinamento/ });
  expect(centros).toHaveAttribute('aria-expanded', 'true');
  expect(screen.getByText('Centro Itaipuaçu')).toBeVisible();

  fireEvent.click(centros);
  expect(centros).toHaveAttribute('aria-expanded', 'false');
  expect(screen.getByText('Centro Itaipuaçu')).not.toBeVisible();
  fireEvent.click(centros);
  expect(screen.getByText('Centro Itaipuaçu')).toBeVisible();
});

test('Minhas Turmas: escolher centro, ver turma e abrir presença/observação', async () => {
  renderProfessor();
  expect(await screen.findByText('Olá, Paulo')).toBeVisible();

  fireEvent.click(screen.getByText('Minhas Turmas'));
  expect(
    screen.getByRole('button', { name: /Selecione um Centro de Treinamento/ })
  ).toHaveAttribute('aria-expanded', 'true');

  fireEvent.click(screen.getByText('Centro Itaipuaçu'));
  expect(
    screen.getByRole('button', { name: /Turmas do Centro: Centro Itaipuaçu/ })
  ).toHaveAttribute('aria-expanded', 'true');
  expect(screen.getByText('19:00')).toBeVisible();
  // Sem coluna de professores: a tabela fica mais estreita e o botão
  // Registrar Presença é alcançável sem rolagem lateral.
  expect(
    screen.queryByRole('columnheader', { name: 'Professor' })
  ).not.toBeInTheDocument();
  expect(screen.getByRole('columnheader', { name: 'Turma' })).toBeVisible();
  expect(screen.getByRole('columnheader', { name: 'Ações' })).toBeVisible();
  expect(screen.getByRole('button', { name: 'Registrar Presença' })).toBeVisible();

  fireEvent.click(screen.getByRole('button', { name: 'Registrar Presença' }));
  expect(await screen.findByText('Ana Aluna')).toBeVisible();
  expect(screen.getByText(/Observação da aula/)).toBeVisible();

  const checkbox = screen.getByLabelText('Presença: Ana Aluna');
  fireEvent.click(checkbox);
  expect(checkbox).toBeChecked();

  const observacao = screen.getByPlaceholderText(/dinâmica aplicada/);
  fireEvent.change(observacao, { target: { value: 'Aula de saque.' } });
  expect(observacao).toHaveValue('Aula de saque.');
});

test('Meu Perfil: foto e dados em tópicos, edição preservada ao retrair', async () => {
  renderProfessor();
  expect(await screen.findByText('Olá, Paulo')).toBeVisible();

  fireEvent.click(screen.getByText('Meu Perfil'));
  expect(screen.getByRole('button', { name: /Foto de Perfil/ })).toHaveAttribute(
    'aria-expanded',
    'true'
  );
  const dados = screen.getByRole('button', { name: /Dados pessoais/ });
  expect(dados).toHaveAttribute('aria-expanded', 'true');
  expect(screen.getByText('paulo@exemplo.com')).toBeVisible();

  fireEvent.click(screen.getByRole('button', { name: 'Editar Perfil' }));
  const telefone = screen.getByDisplayValue('21999999999');
  fireEvent.change(telefone, { target: { value: '21888888888' } });

  fireEvent.click(dados);
  expect(screen.getByDisplayValue('21888888888')).not.toBeVisible();
  fireEvent.click(dados);
  expect(screen.getByDisplayValue('21888888888')).toBeVisible();
});

test('Minhas Turmas: check-in Wellhub sem reserva aparece no centro', async () => {
  renderProfessor();
  expect(await screen.findByText('Olá, Paulo')).toBeVisible();

  fireEvent.click(screen.getByText('Minhas Turmas'));
  fireEvent.click(screen.getByText('Centro Itaipuaçu'));

  expect(
    screen.getByRole('button', { name: /Check-ins Wellhub sem reserva/ })
  ).toHaveAttribute('aria-expanded', 'true');
  expect(await screen.findByText('Bia Souza')).toBeVisible();
  expect(screen.getByText(/check-in às 19:07/)).toBeVisible();
  expect(screen.getByText('Wellhub sem reserva')).toBeVisible();
  expect(screen.getByText('Turma das 19:00')).toBeVisible();
});
