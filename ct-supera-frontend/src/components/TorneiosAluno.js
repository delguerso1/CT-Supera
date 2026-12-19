import React, { useCallback, useEffect, useState } from 'react';
import api from '../services/api';
import TopicoExpansivel from './TopicoExpansivel';
import PagamentoPixTorneio from './PagamentoPixTorneio';

const styles = {
  vazio: { color: '#5b7280', lineHeight: 1.5 },
  form: { display: 'grid', gap: '10px', maxWidth: '560px' },
  label: { display: 'grid', gap: '4px', color: '#243b44', fontSize: '14px', fontWeight: 600 },
  input: {
    padding: '10px 12px', borderRadius: '10px', border: '1px solid #c9d8dd',
    font: 'inherit', fontWeight: 400, width: '100%', boxSizing: 'border-box',
  },
  botao: {
    backgroundColor: '#1a7591', color: 'white', border: 'none', borderRadius: '10px',
    padding: '11px 18px', font: 'inherit', fontWeight: 700, cursor: 'pointer',
    justifySelf: 'start',
  },
  erro: {
    backgroundColor: '#fdecea', color: '#8a1f1f', borderRadius: '10px',
    padding: '12px 16px', marginBottom: '16px',
  },
  ok: {
    backgroundColor: '#e8f6ec', color: '#1d5c33', borderRadius: '10px',
    padding: '12px 16px', marginBottom: '16px',
  },
  card: {
    border: '1px solid #dce6e9', borderRadius: '14px', padding: '14px 16px', marginBottom: '12px',
  },
};

function formatarData(iso) {
  if (!iso) return '—';
  return new Date(`${iso}T12:00:00`).toLocaleDateString('pt-BR');
}

function formatarValor(valor) {
  return Number(valor || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
}

export default function TorneiosAluno() {
  const [eventos, setEventos] = useState([]);
  const [minhas, setMinhas] = useState([]);
  const [parceiro, setParceiro] = useState({});
  const [erro, setErro] = useState('');
  const [ok, setOk] = useState('');

  const carregar = useCallback(() => {
    Promise.all([
      api.get('torneios/eventos/'),
      api.get('torneios/inscricoes/minhas/'),
    ])
      .then(([eventosResp, minhasResp]) => {
        setEventos(eventosResp.data.filter((e) => e.status !== 'cancelado'));
        setMinhas(minhasResp.data);
      })
      .catch(() => setErro('Não foi possível carregar os torneios.'));
  }, []);

  useEffect(() => {
    carregar();
  }, [carregar]);

  const inscricaoDoEvento = (eventoId) => minhas.find((i) => i.evento_id === eventoId);

  const inscrever = async (evento) => {
    setErro('');
    setOk('');
    try {
      const { data } = await api.post(`torneios/eventos/${evento.id}/inscricoes/`, {
        atleta2_nome: parceiro[evento.id] || '',
      });
      const gratuita = Number(data?.valor) === 0 || data?.status === 'pago';
      setOk(
        gratuita
          ? 'Inscrição feita. A dupla já está confirmada.'
          : 'Inscrição feita. Conclua o pagamento para confirmar a dupla.'
      );
      carregar();
    } catch (e) {
      setErro(e.response?.data?.detail || 'Não foi possível fazer a inscrição.');
    }
  };

  return (
    <div>
      {erro && <div style={styles.erro}>{erro}</div>}
      {ok && <div style={styles.ok}>{ok}</div>}

      <TopicoExpansivel
        titulo="Torneios abertos"
        icone="🎾"
        descricao="Inscreva sua dupla e pague a taxa quando o gerente abrir as inscrições."
        inicialmenteAberto
      >
        {eventos.length === 0 ? (
          <p style={styles.vazio}>Nenhum torneio anunciado no momento.</p>
        ) : (
          eventos.map((evento) => {
            const inscricao = inscricaoDoEvento(evento.id);
            return (
              <div key={evento.id} style={styles.card}>
                <strong>{evento.nome}</strong>
                <div style={styles.vazio}>
                  {formatarData(evento.data)} · prazo {formatarData(evento.prazo_inscricao)} ·{' '}
                  {formatarValor(evento.valor_inscricao)} · {evento.publico_display}
                </div>
                {evento.regras ? <p style={styles.vazio}>{evento.regras}</p> : null}
                {inscricao ? (
                  <>
                    <p style={styles.vazio}>
                      Dupla: {inscricao.atleta1_nome} / {inscricao.atleta2_nome} · {inscricao.status_display}
                    </p>
                    {inscricao.status !== 'pago' && Number(inscricao.valor) > 0 && (
                      <PagamentoPixTorneio inscricao={inscricao} onPago={carregar} />
                    )}
                  </>
                ) : evento.inscricoes_abertas ? (
                  <form
                    style={styles.form}
                    onSubmit={(ev) => {
                      ev.preventDefault();
                      inscrever(evento);
                    }}
                  >
                    <label style={styles.label}>
                      Nome do parceiro(a)
                      <input
                        style={styles.input}
                        required
                        value={parceiro[evento.id] || ''}
                        onChange={(e) => setParceiro({ ...parceiro, [evento.id]: e.target.value })}
                      />
                    </label>
                    <button type="submit" style={styles.botao}>Inscrever dupla</button>
                  </form>
                ) : (
                  <p style={styles.vazio}>Inscrições ainda não estão abertas.</p>
                )}
              </div>
            );
          })
        )}
      </TopicoExpansivel>
    </div>
  );
}
