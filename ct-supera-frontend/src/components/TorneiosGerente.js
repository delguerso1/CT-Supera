import React, { useCallback, useEffect, useState } from 'react';
import api from '../services/api';
import TopicoExpansivel from './TopicoExpansivel';

const styles = {
  vazio: { color: '#5b7280', lineHeight: 1.5 },
  form: { display: 'grid', gap: '10px', maxWidth: '640px' },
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
  botaoClaro: {
    backgroundColor: 'white', color: '#1a7591', border: '1px solid #1a7591', borderRadius: '10px',
    padding: '8px 12px', font: 'inherit', fontWeight: 700, cursor: 'pointer',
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

const vazioForm = {
  nome: '',
  data: '',
  prazo_inscricao: '',
  valor_inscricao: '',
  publico: 'alunos',
  regras: '',
  descricao: '',
  status: 'anunciado',
};

function formatarData(iso) {
  if (!iso) return '—';
  return new Date(`${iso}T12:00:00`).toLocaleDateString('pt-BR');
}

function formatarValor(valor) {
  return Number(valor || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
}

export default function TorneiosGerente() {
  const [eventos, setEventos] = useState([]);
  const [form, setForm] = useState(vazioForm);
  const [editandoId, setEditandoId] = useState(null);
  const [abertoId, setAbertoId] = useState(null);
  const [inscricoes, setInscricoes] = useState([]);
  const [erro, setErro] = useState('');
  const [ok, setOk] = useState('');

  const carregar = useCallback(() => {
    api
      .get('torneios/eventos/', { params: { todos: 1 } })
      .then(({ data }) => setEventos(data))
      .catch(() => setErro('Não foi possível carregar os torneios.'));
  }, []);

  useEffect(() => {
    carregar();
  }, [carregar]);

  const abrirInscricoes = (eventoId) => {
    setAbertoId(eventoId);
    setInscricoes([]);
    api
      .get(`torneios/eventos/${eventoId}/`)
      .then(({ data }) => setInscricoes(data.inscricoes || []))
      .catch(() => setErro('Não foi possível carregar as inscrições.'));
  };

  const salvar = async (ev) => {
    ev.preventDefault();
    setErro('');
    setOk('');
    try {
      if (editandoId) {
        await api.patch(`torneios/eventos/${editandoId}/`, form);
        setOk('Torneio atualizado.');
      } else {
        await api.post('torneios/eventos/', form);
        setOk('Torneio cadastrado.');
      }
      setForm(vazioForm);
      setEditandoId(null);
      carregar();
    } catch (e) {
      setErro(e.response?.data?.detail || 'Não foi possível salvar o torneio.');
    }
  };

  const editar = (evento) => {
    setEditandoId(evento.id);
    setForm({
      nome: evento.nome,
      data: evento.data,
      prazo_inscricao: evento.prazo_inscricao || '',
      valor_inscricao: evento.valor_inscricao,
      publico: evento.publico,
      regras: evento.regras || '',
      descricao: evento.descricao || '',
      status: evento.status,
    });
  };

  const confirmar = async (inscricaoId) => {
    setErro('');
    try {
      await api.post(`torneios/inscricoes/${inscricaoId}/confirmar/`);
      setOk('Pagamento confirmado.');
      if (abertoId) abrirInscricoes(abertoId);
    } catch (e) {
      setErro(e.response?.data?.detail || 'Não foi possível confirmar o pagamento.');
    }
  };

  return (
    <div>
      {erro && <div style={styles.erro}>{erro}</div>}
      {ok && <div style={styles.ok}>{ok}</div>}

      <TopicoExpansivel
        titulo={editandoId ? 'Editar torneio' : 'Novo torneio'}
        icone="🎾"
        descricao="Data, prazo, valor, regras e se a disputa é só para alunos ou aberta."
        inicialmenteAberto
      >
        <form style={styles.form} onSubmit={salvar}>
          <label style={styles.label}>
            Nome do torneio
            <input style={styles.input} required value={form.nome}
              onChange={(e) => setForm({ ...form, nome: e.target.value })} />
          </label>
          <label style={styles.label}>
            Data
            <input style={styles.input} required type="date" value={form.data}
              onChange={(e) => setForm({ ...form, data: e.target.value })} />
          </label>
          <label style={styles.label}>
            Prazo de inscrição
            <input style={styles.input} type="date" value={form.prazo_inscricao}
              onChange={(e) => setForm({ ...form, prazo_inscricao: e.target.value })} />
          </label>
          <label style={styles.label}>
            Valor da inscrição (dupla)
            <input style={styles.input} type="number" min="0" step="0.01" value={form.valor_inscricao}
              onChange={(e) => setForm({ ...form, valor_inscricao: e.target.value })} />
          </label>
          <label style={styles.label}>
            Quem pode participar
            <select style={styles.input} value={form.publico}
              onChange={(e) => setForm({ ...form, publico: e.target.value })}>
              <option value="alunos">Somente alunos</option>
              <option value="aberto">Aberto a qualquer dupla</option>
            </select>
          </label>
          <label style={styles.label}>
            Regras do evento
            <textarea style={{ ...styles.input, minHeight: '90px' }} value={form.regras}
              onChange={(e) => setForm({ ...form, regras: e.target.value })} />
          </label>
          <label style={styles.label}>
            Descrição (opcional)
            <input style={styles.input} value={form.descricao}
              onChange={(e) => setForm({ ...form, descricao: e.target.value })} />
          </label>
          <label style={styles.label}>
            Status
            <select style={styles.input} value={form.status}
              onChange={(e) => setForm({ ...form, status: e.target.value })}>
              <option value="anunciado">Anunciado</option>
              <option value="inscricoes_abertas">Inscrições abertas</option>
              <option value="realizado">Realizado</option>
              <option value="cancelado">Cancelado</option>
            </select>
          </label>
          <button type="submit" style={styles.botao}>
            {editandoId ? 'Salvar alterações' : 'Cadastrar torneio'}
          </button>
        </form>
      </TopicoExpansivel>

      <TopicoExpansivel titulo="Torneios cadastrados" icone="📋" inicialmenteAberto>
        {eventos.length === 0 ? (
          <p style={styles.vazio}>Nenhum torneio cadastrado ainda.</p>
        ) : (
          eventos.map((evento) => (
            <div key={evento.id} style={styles.card}>
              <strong>{evento.nome}</strong>
              <div style={styles.vazio}>
                {formatarData(evento.data)} · prazo {formatarData(evento.prazo_inscricao)} ·{' '}
                {formatarValor(evento.valor_inscricao)} · {evento.publico_display} · {evento.status_display}
              </div>
              <div style={{ display: 'flex', gap: '8px', marginTop: '10px', flexWrap: 'wrap' }}>
                <button type="button" style={styles.botaoClaro} onClick={() => editar(evento)}>
                  Editar
                </button>
                <button type="button" style={styles.botaoClaro} onClick={() => abrirInscricoes(evento.id)}>
                  Ver duplas
                </button>
              </div>
              {abertoId === evento.id && (
                <div style={{ marginTop: '12px' }}>
                  {inscricoes.length === 0 ? (
                    <p style={styles.vazio}>Nenhuma dupla inscrita ainda.</p>
                  ) : (
                    inscricoes.map((inscricao) => (
                      <div key={inscricao.id} style={{ ...styles.card, marginBottom: '8px' }}>
                        <strong>{inscricao.atleta1_nome} / {inscricao.atleta2_nome}</strong>
                        <div style={styles.vazio}>
                          {inscricao.status_display} · {formatarValor(inscricao.valor)}
                          {inscricao.telefone ? ` · ${inscricao.telefone}` : ''}
                        </div>
                        {inscricao.status !== 'pago' && (
                          <button
                            type="button"
                            style={{ ...styles.botao, marginTop: '8px' }}
                            onClick={() => confirmar(inscricao.id)}
                          >
                            Confirmar pagamento
                          </button>
                        )}
                      </div>
                    ))
                  )}
                </div>
              )}
            </div>
          ))
        )}
      </TopicoExpansivel>
    </div>
  );
}
