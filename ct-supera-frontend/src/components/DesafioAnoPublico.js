import React, { useEffect, useState } from 'react';
import api from '../services/api';
import TopicoExpansivel from './TopicoExpansivel';
import RegrasDesafio from './RegrasDesafio';
import { ControlesPaginacao, usePagina } from './PaginacaoLista';

// Visão pública do Desafio de um ano (aba de torneios, ano >= 2027):
// top 5 do turno, pódio anual, próximos torneios e regras.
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

function ProximosTorneios({ eventos, ano }) {
  const { pagina, setPagina, totalPaginas, total, itensPagina } = usePagina(eventos);
  if (!eventos || eventos.length === 0) {
    return <p style={styles.vazio}>Nenhum torneio de {ano} anunciado ainda.</p>;
  }
  return (
    <div>
      <ul style={{ lineHeight: 1.6, color: '#243b44', paddingLeft: '20px', textAlign: 'left' }}>
        {itensPagina.map((evento) => (
          <li key={evento.id}>
            <strong>{evento.nome}</strong> —{' '}
            {new Date(`${evento.data}T12:00:00`).toLocaleDateString('pt-BR')} ·{' '}
            {evento.status_display}
            {evento.descricao ? <div style={{ color: '#5b7280' }}>{evento.descricao}</div> : null}
          </li>
        ))}
      </ul>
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

export default function DesafioAnoPublico({ ano }) {
  const [dados, setDados] = useState(null);
  const [erro, setErro] = useState(false);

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
          Não foi possível carregar o Desafio CT Supera {ano} agora. Tente de novo em instantes.
        </p>
        <RegrasDesafio />
      </div>
    );
  }
  if (!dados) return <p style={styles.vazio}>Carregando o Desafio CT Supera {ano}…</p>;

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

      <TopicoExpansivel
        titulo={`Próximos torneios de ${ano}`}
        icone="🎾"
        descricao="Participar vale 30 pontos no pódio anual; pódio soma +10/+20/+30."
        inicialmenteAberto
      >
        <ProximosTorneios eventos={dados.eventos} ano={ano} />
      </TopicoExpansivel>

      <RegrasDesafio
        premioTurno={dados.competicao.premio_turno}
        premioAnual={dados.competicao.premio_anual}
      />
    </div>
  );
}
