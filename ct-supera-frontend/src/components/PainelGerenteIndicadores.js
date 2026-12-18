import React, { useCallback, useEffect, useState } from 'react';
import api from '../services/api';
import TopicoExpansivel from './TopicoExpansivel';

// Painéis novos do gerente (nova UI aprovada; produção antecipada e
// autorizada pelo Renato em 2026-12-18).
// Localização definida pelo Renato em 2026-12-18: Receita Mensal (6 meses)
// fica na aba Relatórios; Precisa de atenção e Ocupação das turmas ficam no
// Dashboard. A prop `variante` ('dashboard' | 'relatorios') escolhe o que
// renderizar — cada seção só monta quando está ativa, então o endpoint é
// chamado uma vez por tela, sem duplicar.
// Visual claro na direção aprovada: teal do CT + amarelo areia #E0CC98 da logo.
const TEAL = '#1a7591';
const AREIA = '#E0CC98';

const styles = {
  cardFull: {
    backgroundColor: 'white',
    borderRadius: '16px',
    padding: '24px',
    boxShadow: '0 1px 2px rgba(8,47,62,0.05), 0 8px 24px -16px rgba(8,47,62,0.22)',
    border: '1px solid #dce6e9',
    marginBottom: '20px',
  },
  title: {
    fontSize: '18px',
    color: TEAL,
    margin: '0 0 6px',
    display: 'flex',
    alignItems: 'center',
    gap: '8px',
  },
  subtitle: {
    fontSize: '13px',
    color: '#5d747d',
    margin: '0 0 16px',
  },
  chart: {
    display: 'flex',
    alignItems: 'flex-end',
    gap: '10px',
    height: '170px',
    paddingTop: '22px',
  },
  barColumn: {
    flex: 1,
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'center',
    justifyContent: 'flex-end',
    height: '100%',
    minWidth: 0,
  },
  barValue: {
    fontSize: '11px',
    fontWeight: 600,
    color: '#444',
    marginBottom: '6px',
    whiteSpace: 'nowrap',
  },
  bar: {
    width: '100%',
    maxWidth: '52px',
    borderRadius: '6px 6px 0 0',
    backgroundColor: TEAL,
    minHeight: '3px',
  },
  barCurrent: {
    backgroundColor: AREIA,
    border: `1px solid ${TEAL}`,
    borderBottom: 'none',
    boxSizing: 'border-box',
  },
  barLabel: {
    fontSize: '12px',
    color: '#666',
    marginTop: '8px',
    textTransform: 'capitalize',
  },
  attentionItem: {
    display: 'flex',
    alignItems: 'center',
    gap: '12px',
    width: '100%',
    textAlign: 'left',
    background: 'none',
    border: 'none',
    borderBottom: '1px solid #f0f0f0',
    padding: '12px 4px',
    cursor: 'pointer',
    fontSize: '15px',
    color: '#333',
  },
  attentionBadge: {
    minWidth: '34px',
    textAlign: 'center',
    padding: '3px 8px',
    borderRadius: '999px',
    fontWeight: 700,
    fontSize: '14px',
    backgroundColor: '#fbe7e3',
    color: '#b3372a',
  },
  attentionBadgeZero: {
    backgroundColor: '#e2f3e9',
    color: '#177a4c',
  },
  attentionText: { flex: 1 },
  attentionHint: {
    display: 'block',
    fontSize: '12px',
    color: '#999',
    marginTop: '2px',
  },
  occupancyList: {
    display: 'grid',
    gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))',
    gap: '6px 28px',
    maxHeight: '420px',
    overflowY: 'auto',
    paddingRight: '6px',
  },
  occupancyItem: {
    padding: '10px 0',
    borderBottom: '1px solid #f0f0f0',
  },
  occupancyHeader: {
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'baseline',
    gap: '10px',
    fontSize: '14px',
    color: '#333',
  },
  occupancyMeta: {
    fontSize: '12px',
    color: '#5d747d',
    marginTop: '2px',
  },
  track: {
    height: '10px',
    borderRadius: '999px',
    backgroundColor: '#eef3f6',
    marginTop: '8px',
    overflow: 'hidden',
  },
  fill: {
    height: '100%',
    borderRadius: '999px',
    backgroundColor: TEAL,
  },
  fillFull: {
    backgroundColor: '#e4572e',
  },
  fullBadge: {
    padding: '2px 8px',
    borderRadius: '999px',
    backgroundColor: '#fbe7e3',
    color: '#b3372a',
    fontSize: '12px',
    fontWeight: 700,
    whiteSpace: 'nowrap',
  },
  noData: {
    color: '#5d747d',
    fontSize: '14px',
  },
  errorBox: {
    backgroundColor: 'white',
    borderRadius: '16px',
    padding: '20px 24px',
    boxShadow: '0 1px 2px rgba(8,47,62,0.05), 0 8px 24px -16px rgba(8,47,62,0.22)',
    border: '1px solid #dce6e9',
    marginBottom: '20px',
    color: '#666',
    fontSize: '14px',
  },
  retryButton: {
    marginLeft: '12px',
    backgroundColor: TEAL,
    color: 'white',
    border: 'none',
    borderRadius: '8px',
    padding: '6px 14px',
    fontSize: '14px',
    fontWeight: 'bold',
    cursor: 'pointer',
  },
};

function formatBRL(value) {
  return Number(value || 0).toLocaleString('pt-BR', {
    style: 'currency',
    currency: 'BRL',
  });
}

function formatBRLCompact(value) {
  const numero = Number(value || 0);
  if (numero >= 1000) {
    return `R$ ${(numero / 1000).toLocaleString('pt-BR', {
      minimumFractionDigits: 1,
      maximumFractionDigits: 1,
    })} mil`;
  }
  return formatBRL(numero);
}

export default function PainelGerenteIndicadores({
  onAbrirSecao,
  variante = 'dashboard',
  // Na aba Relatórios a Receita vive dentro de um TopicoExpansivel, que já
  // mostra título/card — aqui só o gráfico, sem duplicar.
  ocultarTitulo = false,
}) {
  const mostrarReceita = variante === 'relatorios';
  const [dados, setDados] = useState(null);
  const [carregando, setCarregando] = useState(true);
  const [erro, setErro] = useState(false);

  const carregar = useCallback(async () => {
    setCarregando(true);
    setErro(false);
    try {
      const { data } = await api.get('funcionarios/painel-gerente/indicadores/');
      setDados(data);
    } catch (e) {
      // Falha só nestes painéis não derruba o dashboard inteiro.
      setErro(true);
    } finally {
      setCarregando(false);
    }
  }, []);

  useEffect(() => {
    carregar();
  }, [carregar]);

  if (carregando) {
    return (
      <div style={styles.errorBox}>
        {mostrarReceita ? 'Carregando Receita Mensal…' : 'Carregando indicadores…'}
      </div>
    );
  }
  if (erro || !dados) {
    return (
      <div style={styles.errorBox}>
        {mostrarReceita
          ? 'Não foi possível carregar a Receita Mensal.'
          : 'Não foi possível carregar Ocupação e Precisa de atenção.'}
        <button type="button" style={styles.retryButton} onClick={carregar}>
          Tentar novamente
        </button>
      </div>
    );
  }

  const receita = Array.isArray(dados.receita_mensal) ? dados.receita_mensal : [];
  // Turmas sem alunos ficam escondidas (o backend já filtra; aqui é defesa).
  const ocupacao = (
    Array.isArray(dados.ocupacao_turmas) ? dados.ocupacao_turmas : []
  ).filter((turma) => Number(turma.alunos_ativos) > 0);
  const atencao = dados.precisa_atencao || {};
  const maiorReceita = Math.max(...receita.map((mes) => Number(mes.total) || 0), 0);

  const itensAtencao = [
    {
      chave: 'mensalidades_atrasadas',
      rotulo: 'Mensalidades atrasadas',
      dica: 'Vencidas e ainda não pagas — abrir o Controle Financeiro',
      valor: atencao.mensalidades_atrasadas || 0,
      secao: 'financeiro',
    },
    {
      chave: 'precadastros_pendentes',
      rotulo: 'Pré-cadastros pendentes',
      dica: 'Aguardando aprovação — abrir a Gestão de Usuários',
      valor: atencao.precadastros_pendentes || 0,
      secao: 'usuarios',
    },
    {
      chave: 'parq_ou_contrato_pendente',
      rotulo: 'PAR-Q / contrato pendente',
      dica: `${atencao.parq_pendente || 0} sem PAR-Q · ${atencao.contrato_pendente || 0} sem aceite do contrato — abrir a Gestão de Usuários`,
      valor: atencao.parq_ou_contrato_pendente || 0,
      secao: 'usuarios',
    },
    {
      chave: 'turmas_cheias',
      rotulo: 'Turmas cheias',
      dica: 'Sem vagas para novos alunos — abrir os Centros de Treinamento',
      valor: atencao.turmas_cheias || 0,
      secao: 'centros',
    },
  ];

  const painelReceita = (
    <section
      style={ocultarTitulo ? undefined : styles.cardFull}
      aria-label="Receita Mensal"
    >
      {!ocultarTitulo && (
        <h3 style={styles.title}>
          <span aria-hidden="true">💵</span> Receita Mensal
        </h3>
      )}
      <p style={styles.subtitle}>
        Mensalidades pagas nos últimos 6 meses · total de{' '}
        {formatBRL(dados.receita_total_6_meses)}
      </p>
      {receita.length === 0 ? (
        <p style={styles.noData}>Sem dados de receita.</p>
      ) : (
        <div style={styles.chart}>
          {receita.map((mes, indice) => {
            const total = Number(mes.total) || 0;
            const altura =
              maiorReceita > 0 ? Math.max((total / maiorReceita) * 100, 2) : 2;
            const atual = indice === receita.length - 1;
            return (
              <div
                key={`${mes.ano}-${mes.mes}`}
                style={styles.barColumn}
                title={`${mes.rotulo_longo}: ${formatBRL(total)} (${mes.quantidade} mensalidade(s) paga(s))`}
              >
                <span style={styles.barValue}>{formatBRLCompact(total)}</span>
                <div
                  style={{
                    ...styles.bar,
                    ...(atual ? styles.barCurrent : null),
                    height: `${altura}%`,
                  }}
                />
                <span style={styles.barLabel}>{mes.rotulo}</span>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );

  const painelAtencao = (
    <section aria-label="Precisa de atenção">
      <p style={styles.subtitle}>Toque num item para abrir a tela correspondente.</p>
      <div>
        {itensAtencao.map((item) => (
          <button
            key={item.chave}
            type="button"
            style={styles.attentionItem}
            onClick={() => onAbrirSecao && onAbrirSecao(item.secao)}
          >
            <span
              style={{
                ...styles.attentionBadge,
                ...(item.valor === 0 ? styles.attentionBadgeZero : null),
              }}
            >
              {item.valor}
            </span>
            <span style={styles.attentionText}>
              {item.rotulo}
              <span style={styles.attentionHint}>{item.dica}</span>
            </span>
            <span aria-hidden="true">›</span>
          </button>
        ))}
      </div>
    </section>
  );

  const painelOcupacao = (
    <section aria-label="Ocupação das turmas">
      <p style={styles.subtitle}>
        Alunos ativos por turma em relação à capacidade cadastrada.
      </p>
      {ocupacao.length === 0 ? (
        <p style={styles.noData}>Nenhuma turma com alunos cadastrados.</p>
      ) : (
        <div style={styles.occupancyList}>
          {ocupacao.map((turma) => (
            <div key={turma.id} style={styles.occupancyItem}>
              <div style={styles.occupancyHeader}>
                <strong>
                  {turma.ct_nome} · {turma.horario}
                </strong>
                {turma.cheia ? (
                  <span style={styles.fullBadge}>Cheia</span>
                ) : turma.capacidade_definida ? (
                  <span>
                    {turma.alunos_ativos}/{turma.capacidade_maxima} ·{' '}
                    {turma.vagas_disponiveis} vaga(s)
                  </span>
                ) : (
                  <span>capacidade não definida</span>
                )}
              </div>
              <div style={styles.occupancyMeta}>
                {(turma.dias_semana || []).join(', ')}
                {turma.capacidade_definida
                  ? ` · ${turma.percentual_ocupacao}% ocupada`
                  : ` · ${turma.alunos_ativos} aluno(s) ativo(s)`}
              </div>
              {turma.capacidade_definida && (
                <div style={styles.track}>
                  <div
                    style={{
                      ...styles.fill,
                      ...(turma.cheia ? styles.fillFull : null),
                      width: `${Math.min(turma.percentual_ocupacao || 0, 100)}%`,
                    }}
                  />
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </section>
  );

  // Receita Mensal só na aba Relatórios; atenção + ocupação só no Dashboard.
  if (mostrarReceita) {
    return <div>{painelReceita}</div>;
  }
  // Mesmo padrão de tópicos expansíveis da aba Relatórios (Renato,
  // 2026-12-18): Precisa de atenção já vem expandido (alertas do dia);
  // Ocupação começa retraída.
  return (
    <div>
      <TopicoExpansivel
        titulo="Precisa de atenção"
        icone="⚠️"
        descricao="Pendências que pedem ação do gerente"
        inicialmenteAberto
      >
        {painelAtencao}
      </TopicoExpansivel>
      <TopicoExpansivel
        titulo="Ocupação das turmas"
        icone="🏐"
        descricao="Alunos ativos por turma em relação à capacidade"
      >
        {painelOcupacao}
      </TopicoExpansivel>
    </div>
  );
}
