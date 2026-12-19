import React, { useEffect, useState } from 'react';
import api from '../services/api';
import TopicoExpansivel from './TopicoExpansivel';
import RegrasDesafio from './RegrasDesafio';
import PagamentoPixTorneio from './PagamentoPixTorneio';
import { ControlesPaginacao, usePagina } from './PaginacaoLista';

// Visão pública do Desafio de um ano (aba de torneios, ano >= 2027).
// vista="desafio": turnos, pódio anual, regras e desempate.
// vista="torneios": só a lista de próximos torneios.
const styles = {
  tabela: { width: '100%', borderCollapse: 'collapse', fontSize: '15px' },
  th: { textAlign: 'left', padding: '8px 6px', color: '#5b7280', borderBottom: '1px solid #e7eef0' },
  td: { padding: '8px 6px', borderBottom: '1px solid #eef3f5', color: '#243b44' },
  vazio: { color: '#5b7280', lineHeight: 1.5 },
};

function Tabela({ itens, vazio }) {
  if (!itens || itens.length === 0) return <p style={styles.vazio}>{vazio}</p>;
  return (
    <table style={styles.tabela}>
      <thead>
        <tr>
          <th style={styles.th}>Posição</th>
          <th style={styles.th}>Aluno</th>
          <th style={{ ...styles.th, textAlign: 'right' }}>Pontos</th>
        </tr>
      </thead>
      <tbody>
        {itens.map((item) => (
          <tr key={item.aluno_id}>
            <td style={styles.td}>{item.posicao}º</td>
            <td style={styles.td}>{item.nome}</td>
            <td style={{ ...styles.td, textAlign: 'right', fontWeight: 700 }}>{item.pontos}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

function formatarData(iso) {
  if (!iso) return '—';
  return new Date(`${iso}T12:00:00`).toLocaleDateString('pt-BR');
}

function formatarValor(valor) {
  return Number(valor || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
}

function FormularioInscricaoPublica({ evento }) {
  const [form, setForm] = useState({
    atleta1_nome: '',
    atleta2_nome: '',
    telefone: '',
    email: '',
    cpf: '',
  });
  const [inscricao, setInscricao] = useState(null);
  const [erro, setErro] = useState('');

  const enviar = async (ev) => {
    ev.preventDefault();
    setErro('');
    try {
      const { data } = await api.post(`torneios/eventos/${evento.id}/inscricoes/`, form);
      setInscricao(data);
    } catch (e) {
      setErro(e.response?.data?.detail || 'Não foi possível fazer a inscrição.');
    }
  };

  if (inscricao) {
    return (
      <div>
        <p style={styles.vazio}>
          Inscrição recebida para {inscricao.atleta1_nome} / {inscricao.atleta2_nome}.
        </p>
        {Number(inscricao.valor) > 0 ? (
          <PagamentoPixTorneio inscricao={inscricao} />
        ) : (
          <p style={styles.vazio}>A dupla já está confirmada.</p>
        )}
      </div>
    );
  }

  return (
    <form onSubmit={enviar} style={{ display: 'grid', gap: '10px', marginTop: '12px' }}>
      {erro && <p style={{ color: '#8a1f1f' }}>{erro}</p>}
      {[
        ['atleta1_nome', 'Atleta 1'],
        ['atleta2_nome', 'Atleta 2'],
        ['telefone', 'Telefone com DDD'],
        ['email', 'E-mail'],
        ['cpf', 'CPF do responsável'],
      ].map(([campo, rotulo]) => (
        <label key={campo} style={{ display: 'grid', gap: '4px', fontWeight: 600 }}>
          {rotulo}
          <input
            required
            type={campo === 'email' ? 'email' : 'text'}
            value={form[campo]}
            onChange={(e) => setForm({ ...form, [campo]: e.target.value })}
            style={{
              padding: '10px 12px', borderRadius: '10px', border: '1px solid #c9d8dd',
              font: 'inherit', fontWeight: 400,
            }}
          />
        </label>
      ))}
      <button
        type="submit"
        style={{
          backgroundColor: '#1a7591', color: 'white', border: 'none', borderRadius: '10px',
          padding: '11px 18px', font: 'inherit', fontWeight: 700, cursor: 'pointer', justifySelf: 'start',
        }}
      >
        Inscrever dupla e pagar
      </button>
    </form>
  );
}

function ProximosTorneios({ eventos, ano }) {
  const { pagina, setPagina, totalPaginas, total, itensPagina } = usePagina(eventos);
  const [abertoId, setAbertoId] = useState(null);
  if (!eventos || eventos.length === 0) {
    return <p style={styles.vazio}>Nenhum torneio de {ano} anunciado ainda.</p>;
  }
  return (
    <div>
      {itensPagina.map((evento) => (
        <article
          key={evento.id}
          style={{
            border: '1px solid #e7eef0', borderRadius: '14px', padding: '14px 16px', marginBottom: '12px',
          }}
        >
          <strong>{evento.nome}</strong>
          <div style={styles.vazio}>
            Data: {formatarData(evento.data)} · Prazo de inscrição: {formatarData(evento.prazo_inscricao)} ·{' '}
            Valor: {formatarValor(evento.valor_inscricao)} · {evento.publico_display || 'Somente alunos'} ·{' '}
            {evento.status_display}
          </div>
          {evento.descricao ? <p style={styles.vazio}>{evento.descricao}</p> : null}
          {evento.regras ? <p style={styles.vazio}>{evento.regras}</p> : null}
          <button
            type="button"
            onClick={() => setAbertoId(abertoId === evento.id ? null : evento.id)}
            style={{
              marginTop: '8px', background: 'white', color: '#1a7591', border: '1px solid #1a7591',
              borderRadius: '10px', padding: '8px 12px', font: 'inherit', fontWeight: 700, cursor: 'pointer',
            }}
          >
            {abertoId === evento.id ? 'Fechar' : 'Ver inscrição'}
          </button>
          {abertoId === evento.id && (
            evento.inscricoes_abertas && evento.publico === 'aberto' ? (
              <FormularioInscricaoPublica evento={evento} />
            ) : evento.publico === 'alunos' ? (
              <p style={styles.vazio}>
                Este torneio é só para alunos. A inscrição e o pagamento ficam no painel do aluno.
              </p>
            ) : (
              <p style={styles.vazio}>As inscrições deste torneio ainda não estão abertas.</p>
            )
          )}
        </article>
      ))}
      <ControlesPaginacao
        pagina={pagina}
        totalPaginas={totalPaginas}
        total={total}
        onMudar={setPagina}
        rotulo={`próximos torneios de ${ano}`}
      />
    </div>
  );
}

export default function DesafioAnoPublico({ ano, vista = 'desafio' }) {
  const [dados, setDados] = useState(null);
  const [erro, setErro] = useState(false);
  const ehTorneios = vista === 'torneios';

  useEffect(() => {
    let ativo = true;
    setDados(null);
    setErro(false);
    api
      .get('pontuacao/publico/', { params: { ano } })
      .then(({ data }) => {
        if (ativo) setDados(data);
      })
      .catch(() => {
        if (ativo) setErro(true);
      });
    return () => {
      ativo = false;
    };
  }, [ano]);

  if (erro) {
    return (
      <div>
        <p style={styles.vazio}>
          {ehTorneios
            ? `Não foi possível carregar os torneios de ${ano} agora. Tente de novo em instantes.`
            : `Não foi possível carregar o Desafio CT Supera ${ano} agora. Tente de novo em instantes.`}
        </p>
        {!ehTorneios && <RegrasDesafio />}
      </div>
    );
  }
  if (!dados) {
    return (
      <p style={styles.vazio}>
        {ehTorneios ? `Carregando os torneios de ${ano}…` : `Carregando o Desafio CT Supera ${ano}…`}
      </p>
    );
  }

  if (ehTorneios) {
    return (
      <div className="torneios-card" style={{ textAlign: 'left', padding: '20px 22px' }}>
        <ProximosTorneios eventos={dados.eventos} ano={ano} />
      </div>
    );
  }

  return (
    <div style={{ textAlign: 'left' }}>
      <TopicoExpansivel
        titulo={`Top 5 do ${dados.turno_atual || 1}º turno`}
        icone="🏅"
        descricao="Ranking geral do turno, independente de centro."
        inicialmenteAberto
      >
        <Tabela itens={dados.top5_turno} vazio="Ninguém pontuou neste turno ainda." />
      </TopicoExpansivel>

      <TopicoExpansivel titulo="Pódio anual" icone="🏆" inicialmenteAberto>
        <Tabela itens={dados.podio_anual} vazio="O pódio anual ainda está vazio." />
      </TopicoExpansivel>

      <RegrasDesafio
        premioTurno={dados.competicao.premio_turno}
        premioAnual={dados.competicao.premio_anual}
      />
    </div>
  );
}
