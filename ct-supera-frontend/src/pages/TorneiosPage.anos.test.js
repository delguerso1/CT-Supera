import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import TorneiosPage from './TorneiosPage';
import api from '../services/api';

// virtual: o Jest do CRA não resolve os exports do react-router-dom v7.
jest.mock(
  'react-router-dom',
  () => {
    const ReactLocal = require('react');
    return {
      useSearchParams: () => {
        const [search, setSearch] = ReactLocal.useState(global.__searchTorneios || '');
        return [
          new URLSearchParams(search),
          (next) => {
            const texto = new URLSearchParams(next).toString();
            global.__searchTorneios = texto;
            setSearch(texto);
          },
        ];
      },
    };
  },
  { virtual: true }
);

jest.mock('../services/api', () => ({
  __esModule: true,
  default: { get: jest.fn(), put: jest.fn() },
  mediaProfileBackgroundImageUrl: () => 'none',
}));

function mockApi() {
  api.get.mockImplementation((url) => {
    if (url === 'pontuacao/publico/') {
      return Promise.resolve({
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
    }
    return Promise.resolve({ data: [] });
  });
}

function renderizar(rota) {
  mockApi();
  global.__searchTorneios = rota.includes('?') ? rota.split('?')[1] : '';
  return render(<TorneiosPage />);
}

test('ano 2026 abre a Maratona existente', async () => {
  renderizar('/torneios?ano=2026');
  expect(await screen.findByRole('heading', { name: '5ª Maratona' })).toBeInTheDocument();
  expect(screen.getByRole('button', { name: '2026' })).toHaveAttribute('aria-pressed', 'true');
  expect(screen.getByRole('button', { name: '2027' })).toBeInTheDocument();
});

test('ano 2027 abre a lista com Desafio e próximos torneios', async () => {
  renderizar('/torneios?ano=2027');
  expect(await screen.findByRole('heading', { name: 'O que você quer ver?' })).toBeInTheDocument();
  expect(screen.getByRole('button', { name: /Desafio CT Supera 2027/ })).toBeInTheDocument();
  expect(screen.getByRole('button', { name: /Próximos torneios de 2027/ })).toBeInTheDocument();
  expect(screen.queryByRole('heading', { name: 'Desafio CT Supera 2027' })).not.toBeInTheDocument();
});

test('card do Desafio 2027 abre hero, rankings e regras', async () => {
  renderizar('/torneios?ano=2027');
  fireEvent.click(await screen.findByRole('button', { name: /Desafio CT Supera 2027/ }));
  expect(
    await screen.findByRole('heading', { name: 'Desafio CT Supera 2027' })
  ).toBeInTheDocument();
  expect(screen.getByRole('heading', { name: /Top 5 do 1º turno/ })).toBeInTheDocument();
  expect(screen.getByRole('heading', { name: 'Pódio anual' })).toBeInTheDocument();
  expect(screen.getByRole('button', { name: /Regras do Desafio/ })).toBeInTheDocument();
  expect(screen.queryByText('Nenhum torneio de 2027 anunciado ainda.')).not.toBeInTheDocument();
});

test('card de próximos torneios 2027 abre hero e a agenda', async () => {
  renderizar('/torneios?ano=2027');
  fireEvent.click(await screen.findByRole('button', { name: /Próximos torneios de 2027/ }));
  expect(
    await screen.findByRole('heading', { name: 'Próximos torneios de 2027' })
  ).toBeInTheDocument();
  expect(await screen.findByText('Nenhum torneio de 2027 anunciado ainda.')).toBeVisible();
  expect(screen.queryByRole('button', { name: /Regras do Desafio/ })).not.toBeInTheDocument();
});

test('seletor troca de ano e padrão segue o ano corrente', async () => {
  const anoAtual = new Date().getFullYear();
  renderizar('/torneios');
  const esperado = anoAtual <= 2026 ? '5ª Maratona' : 'O que você quer ver?';
  expect(await screen.findByRole('heading', { name: esperado })).toBeInTheDocument();

  fireEvent.click(screen.getByRole('button', { name: '2027' }));
  expect(await screen.findByRole('heading', { name: 'O que você quer ver?' })).toBeInTheDocument();

  fireEvent.click(screen.getByRole('button', { name: '2026' }));
  expect(await screen.findByRole('heading', { name: '5ª Maratona' })).toBeInTheDocument();
});
