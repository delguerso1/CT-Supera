import React from 'react';
import TopicoExpansivel from './TopicoExpansivel';

// Seção visível "Regras do Desafio", compartilhada entre a área do aluno e a
// aba de torneios (ano do Desafio). Tópicos expansíveis no padrão recente,
// com os tópicos principais abertos para nenhuma regra ficar escondida.
const styles = {
  lista: {
    margin: '6px 0 12px', paddingLeft: '20px', lineHeight: 1.55,
    color: '#243b44', textAlign: 'left',
  },
  destaque: {
    backgroundColor: '#fdf6e0',
    border: '1px solid #E0CC98',
    borderRadius: '10px',
    padding: '10px 14px',
    margin: '8px 0 12px',
    lineHeight: 1.5,
    color: '#243b44',
    textAlign: 'left',
  },
};

export default function RegrasDesafio({ premioTurno = '', premioAnual = '' }) {
  return (
    <div aria-label="Regras do Desafio" style={{ textAlign: 'left' }}>
      <TopicoExpansivel
        titulo="Regras do Desafio"
        icone="📜"
        descricao="Como pontuar, turnos, pódio anual, torneios, bônus e desempates."
        inicialmenteAberto
      >
        <TopicoExpansivel titulo="Quem participa" subtopico inicialmenteAberto>
          <ul style={styles.lista}>
            <li>Participa o <strong>aluno mensalista</strong> do CT Supera.</li>
            <li>Aluno <strong>Wellhub não entra</strong> nesta competição nesta fase.</li>
            <li>
              A pontuação <strong>começa do zero</strong> no lançamento da temporada,
              sem pontos retroativos de meses anteriores.
            </li>
          </ul>
        </TopicoExpansivel>

        <TopicoExpansivel titulo="Pontos por aula" subtopico inicialmenteAberto>
          <ul style={styles.lista}>
            <li>
              <strong>Aula completa: 7 pontos</strong> — check-in do aluno no sistema
              (5) + presença confirmada pelo professor (2).
            </li>
            <li><strong>Presença sem check-in: 2 pontos.</strong></li>
            <li>
              <strong>Check-in sem aula confirmada: 1 ponto</strong> (creditado no
              fechamento do dia ou quando a falta é registrada).
            </li>
          </ul>
        </TopicoExpansivel>

        <TopicoExpansivel titulo="Mensalidade em dia" subtopico inicialmenteAberto>
          <ul style={styles.lista}>
            <li>Paga <strong>até o vencimento: 20 pontos</strong>.</li>
            <li>Paga <strong>até 5 dias após o vencimento: 10 pontos</strong>.</li>
            <li>Paga depois disso: <strong>0 ponto</strong> naquele mês.</li>
          </ul>
        </TopicoExpansivel>

        <TopicoExpansivel titulo="Os dois turnos e o top 5" subtopico inicialmenteAberto>
          <ul style={styles.lista}>
            <li>
              O ano tem <strong>dois turnos</strong>: 1º turno (janeiro a junho) e
              2º turno (julho a dezembro). A pontuação <strong>não zera</strong> entre
              os turnos.
            </li>
            <li>
              O ranking de cada turno conta <strong>só os pontos daquele turno</strong>:
              no 2º turno todo mundo larga junto, inclusive quem entrou no meio do
              1º turno.
            </li>
            <li>
              Os <strong>5 melhores do ranking geral</strong> de cada turno — independente
              de centro de treinamento — ganham prêmio, <strong>igual nos dois turnos</strong>.
            </li>
          </ul>
          <div style={styles.destaque}>
            Prêmio do top 5 de cada turno:{' '}
            <strong>{premioTurno || 'a definir pela direção do CT'}</strong>
          </div>
        </TopicoExpansivel>

        <TopicoExpansivel titulo="Pódio anual, torneios e bônus" subtopico inicialmenteAberto>
          <ul style={styles.lista}>
            <li>
              O <strong>pódio anual</strong> soma os pontos dos dois turnos + torneios +
              bônus de mensalidades.
            </li>
            <li>
              <strong>Torneio:</strong> participar vale <strong>30 pontos</strong>; pódio
              soma extra de <strong>3º +10, 2º +20 e 1º +30</strong> (totais 40, 50 e
              60). Pontos de torneio contam <strong>só no pódio anual</strong>.
            </li>
            <li>
              <strong>Bônus anual de mensalidades:</strong> quem pagar{' '}
              <strong>todas</strong> as mensalidades do ano em dia (até 5 dias após o
              vencimento) ganha <strong>5 pontos por mensalidade</strong>, proporcional
              ao tempo no ano — 12/12 = 60, 6/6 = 30, 3/3 = 15 — com{' '}
              <strong>teto de 60</strong> e <strong>mínimo de 3 mensalidades</strong> no
              ano. Atrasou uma, perde o bônus (os pontos mensais já ganhos ficam). O
              bônus conta <strong>só no pódio anual</strong> e, durante o ano, é
              provisório até o fechamento.
            </li>
          </ul>
          <div style={styles.destaque}>
            Prêmio do pódio anual:{' '}
            <strong>{premioAnual || 'a definir pela direção do CT'}</strong>
          </div>
        </TopicoExpansivel>

        <TopicoExpansivel titulo="Desempates e correções" subtopico>
          <p style={{ lineHeight: 1.55, color: '#243b44', margin: '6px 0', textAlign: 'left' }}>
            Em caso de empate no top 5 ou no pódio anual, vence quem tiver, nesta ordem:
          </p>
          <ol style={styles.lista}>
            <li>mais presenças confirmadas no período;</li>
            <li>mais check-ins com aula confirmada;</li>
            <li>mais mensalidades pagas até o vencimento;</li>
            <li>menos faltas registradas;</li>
            <li>quem atingiu a pontuação primeiro.</li>
          </ol>
          <ul style={styles.lista}>
            <li>
              Correções de presença ou mensalidade feitas pela equipe{' '}
              <strong>ajustam os pontos automaticamente</strong> (para mais ou para
              menos), sem duplicar.
            </li>
            <li>Não há saldo nem resgate de pontos: ponto é desempenho no ranking.</li>
          </ul>
        </TopicoExpansivel>
      </TopicoExpansivel>
    </div>
  );
}
