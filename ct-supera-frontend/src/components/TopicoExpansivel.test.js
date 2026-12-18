import React, { useState } from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import TopicoExpansivel from './TopicoExpansivel';

function ConteudoComEstado() {
  const [valor, setValor] = useState('');
  return (
    <label>
      Filtro
      <input value={valor} onChange={(e) => setValor(e.target.value)} />
    </label>
  );
}

test('começa retraído, expande e retrai pelo cabeçalho com aria-expanded', () => {
  render(
    <TopicoExpansivel titulo="Exportar PDF" descricao="PDFs do período">
      <button type="button">Gerar PDF</button>
    </TopicoExpansivel>
  );

  const cabecalho = screen.getByRole('button', { name: /Exportar PDF/ });
  expect(cabecalho).toHaveAttribute('aria-expanded', 'false');
  expect(screen.getByText('Gerar PDF')).not.toBeVisible();

  fireEvent.click(cabecalho);
  expect(cabecalho).toHaveAttribute('aria-expanded', 'true');
  expect(screen.getByText('Gerar PDF')).toBeVisible();

  fireEvent.click(cabecalho);
  expect(cabecalho).toHaveAttribute('aria-expanded', 'false');
  expect(screen.getByText('Gerar PDF')).not.toBeVisible();
});

test('inicialmenteAberto começa expandido', () => {
  render(
    <TopicoExpansivel titulo="Receita Mensal" inicialmenteAberto>
      <p>Gráfico</p>
    </TopicoExpansivel>
  );
  expect(screen.getByRole('button', { name: /Receita Mensal/ })).toHaveAttribute(
    'aria-expanded',
    'true'
  );
  expect(screen.getByText('Gráfico')).toBeVisible();
});

test('retrair não perde estado/filtro já preenchido', () => {
  render(
    <TopicoExpansivel titulo="Presenças" inicialmenteAberto>
      <ConteudoComEstado />
    </TopicoExpansivel>
  );

  fireEvent.change(screen.getByLabelText(/Filtro/), { target: { value: 'turma 18h' } });
  const cabecalho = screen.getByRole('button', { name: /Presenças/ });
  fireEvent.click(cabecalho);
  expect(screen.getByLabelText(/Filtro/)).not.toBeVisible();
  fireEvent.click(cabecalho);
  expect(screen.getByLabelText(/Filtro/)).toHaveValue('turma 18h');
});

test('tópicos são independentes', () => {
  render(
    <>
      <TopicoExpansivel titulo="Um">
        <p>Conteúdo um</p>
      </TopicoExpansivel>
      <TopicoExpansivel titulo="Dois">
        <p>Conteúdo dois</p>
      </TopicoExpansivel>
    </>
  );

  fireEvent.click(screen.getByRole('button', { name: /Um/ }));
  expect(screen.getByText('Conteúdo um')).toBeVisible();
  expect(screen.getByText('Conteúdo dois')).not.toBeVisible();
});
