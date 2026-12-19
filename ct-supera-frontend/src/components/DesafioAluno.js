import React, { useEffect, useRef, useState } from 'react';
import api from '../services/api';
import TopicoExpansivel from './TopicoExpansivel';
import RegrasDesafio from './RegrasDesafio';
import { ControlesPaginacao } from './PaginacaoLista';

const styles = {
  cards: {
    display: 'grid',
    gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))',
    gap: '12px',
    marginBottom: '16px',
  },
  card: {
    backgroundColor: 'white',
    border: '1px solid #dce6e9',
    borderRadius: '14px',
    padding: '16px',
    boxShadow: '0 1px 2px rgba(8,47,62,0.05)',
  },
  cardTitulo: { color: '#5b7280', fontSize: '13px', marginBottom: '6px' },
  cardValor: { color: '#0d4256', fontSize: '30px', fontWeight: 800, lineHeight: 1.1 },
  cardSub: { color: '#5b7280', fontSize: '13px', marginTop: '4px' },
  tabela: { width: '100%', borderCollapse: 'collapse', fontSize: '15px' },
  th: { textAlign: 'left', padding: '8px 6px', color: '#5b7280', borderBottom: '1px solid #e7eef0' },
  td: { padding: '8px 6px', borderBottom: '1px solid #eef3f5', color: '#243b44' },
  vazio: { color: '#5b7280', lineHeight: 1.5 },
  erro: {
    backgroundColor: '#fdecea', color: '#8a1f1f', borderRadius: '10px',
    padding: '12px 16px', marginBottom: '16px',
  },
};

function TabelaRanking({ itens, vazio }) {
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

export default function DesafioAluno() {
  const [dados, setDados] = useState(null);
  const [erro, setErro] = useState('');
  const [erroExtrato, setErroExtrato] = useState('');
  const [paginaExtrato, setPaginaExtrato] = useState(1);
  const [tentativaExtrato, setTentativaExtrato] = useState(0);
  const dadosCarregados = useRef(false);

  const mudarPaginaExtrato = (novaPagina) => {
    if (novaPagina === paginaExtrato) {
      setTentativaExtrato((atual) => atual + 1);
      return;
    }
    setPaginaExtrato(novaPagina);
  };

  useEffect(() => {
    let ativo = true;
    api
      .get('pontuacao/meu/', { params: { extrato_pagina: paginaExtrato } })
      .then(({ data }) => {
        if (!ativo) return;
        dadosCarregados.current = true;
        setDados(data);
        setErro('');
        setErroExtrato('');
      })
      .catch(() => {
        if (!ativo) return;
        if (dadosCarregados.current) {
          setErroExtrato('Não foi possível carregar esta página do extrato. Tente de novo.');
        } else {
          setErro('Não foi possível carregar o Desafio agora. Tente de novo em instantes.');
        }
      });
    return () => {
      ativo = false;
    };
  }, [paginaExtrato, tentativaExtrato]);

  if (erro && !dados) return <div style={styles.erro}>{erro}</div>;
  if (!dados) return <p style={styles.vazio}>Carregando o Desafio…</p>;

  const bonus = dados.bonus_anual || {};
  const bonusTexto =
    bonus.status === 'perdido'
      ? 'Bônus anual perdido por atraso em alguma mensalidade.'
      : bonus.status === 'aguardando_minimo'
        ? `Bônus anual: faltam mensalidades em dia para atingir o mínimo de ${bonus.minimo_mensalidades} (hoje ${bonus.mensalidades_pagas_em_dia}).`
        : `Bônus anual ${bonus.status === 'confirmado' ? 'confirmado' : 'provisório'}: ${bonus.pontos} pts (${bonus.mensalidades_pagas_em_dia} mensalidades em dia).`;

  const extrato = dados.extrato || { itens: [], pagina: 1, total: 0, total_paginas: 1 };

  return (
    <div style={{ textAlign: 'left' }}>
      <h2 style={{ color: '#0d4256', margin: '4px 0 16px' }}>{dados.competicao.nome}</h2>
      <div style={styles.cards}>
        <div style={styles.card}>
          <div style={styles.cardTitulo}>Pontos no {dados.turno_atual}º turno</div>
          <div style={styles.cardValor}>{dados.meus_pontos_turno}</div>
          <div style={styles.cardSub}>
            {dados.minha_posicao_turno ? `${dados.minha_posicao_turno}º no ranking do turno` : 'Sem posição ainda'}
          </div>
        </div>
        <div style={styles.card}>
          <div style={styles.cardTitulo}>Pontos no ano</div>
          <div style={styles.cardValor}>{dados.meus_pontos_anual}</div>
          <div style={styles.cardSub}>
            {dados.minha_posicao_anual ? `${dados.minha_posicao_anual}º no pódio anual` : 'Sem posição ainda'}
          </div>
        </div>
        <div style={styles.card}>
          <div style={styles.cardTitulo}>Bônus de mensalidades</div>
          <div style={styles.cardValor}>{bonus.pontos || 0}</div>
          <div style={styles.cardSub}>{bonusTexto}</div>
        </div>
      </div>

      <TopicoExpansivel titulo={`Top 5 do ${dados.turno_atual}º turno`} icone="🏅" inicialmenteAberto>
        <TabelaRanking itens={dados.top5_turno} vazio="Ninguém pontuou neste turno ainda. Faça check-in e venha para a aula!" />
      </TopicoExpansivel>

      <TopicoExpansivel titulo="Pódio anual" icone="🏆" inicialmenteAberto>
        <TabelaRanking itens={dados.podio_anual} vazio="O pódio anual ainda está vazio." />
      </TopicoExpansivel>

      <TopicoExpansivel titulo="Meu extrato de pontos" icone="🧾">
        {erroExtrato ? (
          <div style={styles.erro}>
            {erroExtrato}{' '}
            <button
              type="button"
              onClick={() => setTentativaExtrato((atual) => atual + 1)}
              style={{
                background: 'none',
                border: 'none',
                color: '#8a1f1f',
                font: 'inherit',
                fontWeight: 700,
                cursor: 'pointer',
                textDecoration: 'underline',
                padding: 0,
              }}
            >
              Tentar de novo
            </button>
          </div>
        ) : null}
        {extrato.total === 0 ? (
          <p style={styles.vazio}>Nenhum lançamento ainda.</p>
        ) : (
          <table style={styles.tabela}>
            <thead>
              <tr>
                <th style={styles.th}>Data</th>
                <th style={styles.th}>Lançamento</th>
                <th style={{ ...styles.th, textAlign: 'right' }}>Pontos</th>
              </tr>
            </thead>
            <tbody>
              {extrato.itens.map((lanc) => (
                <tr key={lanc.id}>
                  <td style={styles.td}>
                    {new Date(`${lanc.data_referencia}T12:00:00`).toLocaleDateString('pt-BR')}
                  </td>
                  <td style={styles.td}>
                    {lanc.descricao}
                    {lanc.escopo === 'anual' ? ' (só pódio anual)' : ''}
                  </td>
                  <td style={{ ...styles.td, textAlign: 'right', fontWeight: 700 }}>
                    {lanc.pontos > 0 ? `+${lanc.pontos}` : lanc.pontos}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
        <ControlesPaginacao
          pagina={extrato.pagina}
          totalPaginas={extrato.total_paginas}
          total={extrato.total}
          onMudar={mudarPaginaExtrato}
          rotulo="extrato de pontos"
        />
      </TopicoExpansivel>

      <RegrasDesafio
        premioTurno={dados.competicao.premio_turno}
        premioAnual={dados.competicao.premio_anual}
      />
    </div>
  );
}
