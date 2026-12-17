import { render, screen } from '@testing-library/react';
import ErrorBoundary from './ErrorBoundary';

function Quebra() {
  throw new Error('falha simulada');
}

test('mostra mensagem amigável quando a página quebra', () => {
  jest.spyOn(console, 'error').mockImplementation(() => {});
  render(
    <ErrorBoundary>
      <Quebra />
    </ErrorBoundary>
  );
  expect(screen.getByText(/Algo deu errado/i)).toBeInTheDocument();
  console.error.mockRestore();
});

test('renderiza o conteúdo normalmente sem erro', () => {
  render(
    <ErrorBoundary>
      <p>conteúdo ok</p>
    </ErrorBoundary>
  );
  expect(screen.getByText('conteúdo ok')).toBeInTheDocument();
});
