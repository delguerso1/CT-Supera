import React, { useEffect, useState } from 'react';
import api from '../services/api';

const styles = {
  caixa: {
    marginTop: '12px', padding: '14px', borderRadius: '12px',
    background: '#f4fafb', border: '1px solid #d5e6ea',
  },
  codigo: {
    display: 'block', wordBreak: 'break-all', fontSize: '13px',
    background: '#fff', padding: '10px', borderRadius: '8px', margin: '8px 0',
  },
  botao: {
    backgroundColor: '#1a7591', color: 'white', border: 'none', borderRadius: '10px',
    padding: '10px 16px', font: 'inherit', fontWeight: 700, cursor: 'pointer',
  },
  vazio: { color: '#5b7280', lineHeight: 1.5 },
};

export default function PagamentoPixTorneio({ inscricao, onPago }) {
  const [atual, setAtual] = useState(inscricao);
  const [erro, setErro] = useState('');
  const [gerando, setGerando] = useState(false);

  useEffect(() => {
    setAtual(inscricao);
  }, [inscricao]);

  useEffect(() => {
    if (!atual || atual.status === 'pago' || !atual.codigo_pix) return undefined;
    const timer = setInterval(() => {
      api
        .get(`torneios/inscricoes/${atual.id}/pix/status/`, {
          params: { codigo: atual.codigo_acesso },
        })
        .then(({ data }) => {
          setAtual(data);
          if (data.status === 'pago' && onPago) onPago(data);
        })
        .catch(() => {});
    }, 5000);
    return () => clearInterval(timer);
  }, [atual, onPago]);

  if (!atual) return null;
  if (atual.status === 'pago') {
    return <p style={styles.vazio}>Pagamento confirmado. A dupla está inscrita.</p>;
  }

  const gerarPix = async () => {
    setGerando(true);
    setErro('');
    try {
      const { data } = await api.post(`torneios/inscricoes/${atual.id}/pix/`, {
        codigo_acesso: atual.codigo_acesso,
      });
      setAtual(data);
    } catch (e) {
      setErro(e.response?.data?.detail || 'Não foi possível gerar o PIX agora.');
    } finally {
      setGerando(false);
    }
  };

  return (
    <div style={styles.caixa}>
      <strong>Pagamento da inscrição: R$ {Number(atual.valor).toFixed(2).replace('.', ',')}</strong>
      {erro && <p style={{ color: '#8a1f1f' }}>{erro}</p>}
      {atual.codigo_pix ? (
        <>
          <p style={styles.vazio}>Pague com PIX copia e cola. A confirmação aparece aqui automaticamente.</p>
          <code style={styles.codigo}>{atual.codigo_pix}</code>
          <button
            type="button"
            style={styles.botao}
            onClick={() => navigator.clipboard.writeText(atual.codigo_pix)}
          >
            Copiar código PIX
          </button>
        </>
      ) : (
        <button type="button" style={styles.botao} onClick={gerarPix} disabled={gerando}>
          {gerando ? 'Gerando PIX…' : 'Gerar PIX da inscrição'}
        </button>
      )}
    </div>
  );
}
