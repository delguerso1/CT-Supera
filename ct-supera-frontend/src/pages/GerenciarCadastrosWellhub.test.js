import { render, screen } from '@testing-library/react';
import GerenciarCadastrosWellhub from './GerenciarCadastrosWellhub';
import api from '../services/api';

jest.mock('../services/api', () => ({
  __esModule: true,
  default: { get: jest.fn(), post: jest.fn(), patch: jest.fn() },
}));

beforeEach(() => {
  jest.clearAllMocks();
  api.get.mockImplementation((url) => {
    if (url === 'wellhub/cadastros/') {
      return Promise.resolve({
        data: [
          {
            id: 9,
            nome_completo: 'Bia Souza',
            email: 'bia@test.com',
            telefone: '',
            ultima_reserva: null,
            ultimo_checkin_avulso: {
              id: 5,
              data: '18/12/2026',
              horario: '08:07',
              turma_horario: '08:00',
              ct_nome: 'Praia de Itaipuaçu',
            },
            checkins_avulsos: [],
          },
        ],
      });
    }
    return Promise.resolve({ data: [] });
  });
});

test('aba Wellhub do gerente mostra check-in sem reserva', async () => {
  render(<GerenciarCadastrosWellhub />);
  expect(await screen.findByText('Bia Souza')).toBeVisible();
  expect(screen.getByText(/Check-in sem reserva: 18\/12\/2026 às 08:07/)).toBeVisible();
  expect(screen.getByText(/turma 08:00/)).toBeVisible();
});
