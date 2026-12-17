import React from 'react';

// Evita tela branca: se alguma página quebrar ao renderizar,
// mostra uma mensagem amigável com botão para recarregar.
class ErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false };
  }

  static getDerivedStateFromError() {
    return { hasError: true };
  }

  componentDidCatch(error, info) {
    console.error('Erro de renderização:', error, info);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div style={{ padding: '3rem 1.5rem', textAlign: 'center' }}>
          <h2>Algo deu errado por aqui</h2>
          <p>Tente recarregar a página. Se continuar, fale com a equipe do CT Supera.</p>
          <button
            type="button"
            onClick={() => window.location.reload()}
            style={{
              marginTop: '1rem',
              padding: '0.7rem 1.6rem',
              border: 'none',
              borderRadius: '8px',
              background: '#17647c',
              color: '#fff',
              fontWeight: 600,
              cursor: 'pointer',
            }}
          >
            Recarregar página
          </button>
        </div>
      );
    }
    return this.props.children;
  }
}

export default ErrorBoundary;
