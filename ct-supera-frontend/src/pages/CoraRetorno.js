import React, { useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';

const REDIRECT_URI = 'https://ctsupera.com.br/integracao/cora/retorno';

const styles = {
  container: {
    minHeight: 'calc(100vh - 88px)',
    background: 'linear-gradient(135deg, #1F6C86 0%, #155a6e 100%)',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    padding: '24px',
    boxSizing: 'border-box',
  },
  card: {
    background: 'white',
    borderRadius: '15px',
    padding: '32px',
    maxWidth: '560px',
    width: '100%',
    boxShadow: '0 20px 40px rgba(0,0,0,0.12)',
  },
  badge: {
    display: 'inline-block',
    background: '#E0CC98',
    color: '#1F6C86',
    fontWeight: 700,
    fontSize: '12px',
    letterSpacing: '0.04em',
    textTransform: 'uppercase',
    borderRadius: '999px',
    padding: '6px 12px',
    marginBottom: '16px',
  },
  title: {
    color: '#2c3e50',
    margin: '0 0 8px',
    fontSize: '26px',
  },
  subtitle: {
    color: '#666',
    margin: '0 0 24px',
    lineHeight: 1.5,
  },
  status: {
    borderRadius: '8px',
    padding: '12px 14px',
    marginBottom: '16px',
    fontSize: '14px',
    lineHeight: 1.45,
  },
  row: {
    marginBottom: '14px',
  },
  label: {
    display: 'block',
    fontSize: '12px',
    fontWeight: 700,
    color: '#1F6C86',
    marginBottom: '6px',
    textTransform: 'uppercase',
  },
  value: {
    margin: 0,
    padding: '10px 12px',
    background: '#f4f7f8',
    borderRadius: '8px',
    wordBreak: 'break-all',
    fontSize: '13px',
    color: '#2c3e50',
    fontFamily: 'Consolas, Monaco, monospace',
  },
  button: {
    backgroundColor: '#1F6C86',
    color: 'white',
    border: 'none',
    borderRadius: '8px',
    padding: '10px 16px',
    fontWeight: 600,
    cursor: 'pointer',
  },
};

function CoraRetorno() {
  const [params] = useSearchParams();
  const [copiado, setCopiado] = useState(false);

  const code = params.get('code') || '';
  const sessionState = params.get('session_state') || '';
  const erro = params.get('error') || '';
  const erroDescricao = params.get('error_description') || '';

  const status = useMemo(() => {
    if (erro) {
      return {
        texto: erroDescricao || 'A Cora devolveu um erro nesta autorização.',
        fundo: '#fdecea',
        borda: '#f5c2c0',
        cor: '#8a1f17',
      };
    }
    if (code) {
      return {
        texto: 'A Cora redirecionou para o CT Supera e enviou o código de autorização do ambiente de teste.',
        fundo: '#e8f5e9',
        borda: '#a5d6a7',
        cor: '#1b5e20',
      };
    }
    return {
      texto: 'Endereço de retorno do ambiente de teste. A Cora vai abrir esta página depois que o cliente autorizar a integração.',
      fundo: '#e8f4f8',
      borda: '#b7d7e2',
      cor: '#155a6e',
    };
  }, [code, erro, erroDescricao]);

  const copiarCodigo = async () => {
    if (!code || !navigator.clipboard) return;
    try {
      await navigator.clipboard.writeText(code);
      setCopiado(true);
    } catch (error) {
      setCopiado(false);
    }
  };

  return (
    <div style={styles.container}>
      <div style={styles.card}>
        <span style={styles.badge}>Banco Cora · Stage</span>
        <h1 style={styles.title}>Retorno da integração</h1>
        <p style={styles.subtitle}>
          Use este endereço, exatamente como está, no cadastro da aplicação de teste da Cora.
        </p>

        <div
          style={{
            ...styles.status,
            background: status.fundo,
            border: `1px solid ${status.borda}`,
            color: status.cor,
          }}
        >
          {status.texto}
        </div>

        <div style={styles.row}>
          <span style={styles.label}>Link de redirecionamento</span>
          <p style={styles.value}>{REDIRECT_URI}</p>
        </div>

        {erro && (
          <div style={styles.row}>
            <span style={styles.label}>Erro</span>
            <p style={styles.value}>{erro}</p>
          </div>
        )}

        {code && (
          <div style={styles.row}>
            <span style={styles.label}>Código recebido</span>
            <p style={styles.value}>{code}</p>
            <button type="button" style={{ ...styles.button, marginTop: 10 }} onClick={copiarCodigo}>
              {copiado ? 'Código copiado' : 'Copiar código'}
            </button>
          </div>
        )}

        {sessionState && (
          <div style={styles.row}>
            <span style={styles.label}>Session state</span>
            <p style={styles.value}>{sessionState}</p>
          </div>
        )}
      </div>
    </div>
  );
}

export default CoraRetorno;
