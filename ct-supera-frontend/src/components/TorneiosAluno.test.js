import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import TorneiosAluno from './TorneiosAluno';
import api from '../services/api';

jest.mock('../services/api', () => ({
  __esModule: true,
  default: { get: jest.fn(), post: jest.fn() },
}));

const evento = (valor) => ({
  id: 3,
  nome: 'Open interno',
  data: '2027-04-10',
  prazo_inscricao: '2027-04-01',
  valor_inscricao: valor,
  publico: 'alunos',
  publico_display: 'Somente alunos',
  regras: '',
  status: 'inscricoes_abertas',
  status_display: 'Inscrições abertas',
  inscricoes_abertas: true,
});

function mockCarga(valor) {
  api.get.mockImplementation((url) => {
    if (url === 'torneios/eventos/') return Promise.resolve({ data: [evento(valor)] });
    if (url === 'torneios/inscricoes/minhas/') return Promise.resolve({ data: [] });
    return Promise.reject(new Error(`url inesperada: ${url}`));
  });
}

test('inscrição gratuita não pede pagamento', async () => {
  mockCarga('0.00');
  api.post.mockResolvedValue({ data: { id: 11, status: 'pago', valor: '0.00' } });
  render(<TorneiosAluno />);
  fireEvent.change(await screen.findByLabelText('Nome do parceiro(a)'), {
    target: { value: 'Bia' },
  });
  fireEvent.click(screen.getByRole('button', { name: 'Inscrever dupla' }));
  expect(await screen.findByText('Inscrição feita. A dupla já está confirmada.')).toBeVisible();
  expect(
    screen.queryByText('Inscrição feita. Conclua o pagamento para confirmar a dupla.')
  ).not.toBeInTheDocument();
});

test('inscrição paga pede para concluir o pagamento', async () => {
  mockCarga('80.00');
  api.post.mockResolvedValue({ data: { id: 12, status: 'pendente', valor: '80.00' } });
  render(<TorneiosAluno />);
  fireEvent.change(await screen.findByLabelText('Nome do parceiro(a)'), {
    target: { value: 'Bia' },
  });
  fireEvent.click(screen.getByRole('button', { name: 'Inscrever dupla' }));
  expect(
    await screen.findByText('Inscrição feita. Conclua o pagamento para confirmar a dupla.')
  ).toBeVisible();
});
