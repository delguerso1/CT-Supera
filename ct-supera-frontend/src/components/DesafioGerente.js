import React, { useCallback, useEffect, useState } from 'react';
import api from '../services/api';
import TopicoExpansivel from './TopicoExpansivel';
import RegrasDesafio from './RegrasDesafio';
import { ControlesPaginacao, usePagina } from './PaginacaoLista';

const styles = {
  tabela: { width: '100%', borderCollapse: 'collapse', fontSize: '14px' },
  th: { textAlign: 'left', padding: '8px 6px', color: '#5b7280', borderBottom: '1px solid #e7eef0' },
  td: { padding: '8px 6px', borderBottom: '1px solid #eef3f5', color: '#243b44' },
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
};

function RankingCompleto({ itens, rotulo }) {
  const { pagina, setPagina, totalPaginas, total, itensPagina } = usePagina(itens);
  if (!itens || itens.length === 0) return <p style={styles.vazio}>Nenhum aluno ativo.</p>;
  return (
    <div>
    <div style={{ overflowX: 'auto' }}>
      <table style={styles.tabela}>
        <thead>
          <tr>
            <th style={styles.th}>Pos.</th>
            <th style={styles.th}>Aluno</th>
            <th style={{ ...styles.th, textAlign: 'right' }}>Pontos</th>
            <th style={{ ...styles.th, textAlign: 'right' }}>Presenças</th>
            <th style={{ ...styles.th, textAlign: 'right' }}>Check-ins conf.</th>
            <th style={{ ...styles.th, textAlign: 'right' }}>Mens. no venc.</th>
            <th style={{ ...styles.th, textAlign: 'right' }}>Faltas</th>
          </tr>
        </thead>
        <tbody>
          {itensPagina.map((item) => (
            <tr key={item.aluno_id}>
              <td style={styles.td}>{item.posicao}º</td>
              <td style={styles.td}>{item.nome}</td>
              <td style={{ ...styles.td, textAlign: 'right', fontWeight: 700 }}>{item.pontos}</td>
              <td style={{ ...styles.td, textAlign: 'right' }}>{item.presencas_confirmadas}</td>
              <td style={{ ...styles.td, textAlign: 'right' }}>{item.checkins_confirmados}</td>
              <td style={{ ...styles.td, textAlign: 'right' }}>{item.mensalidades_ate_vencimento}</td>
              <td style={{ ...styles.td, textAlign: 'right' }}>{item.faltas}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
    <ControlesPaginacao
      pagina={pagina}
      totalPaginas={totalPaginas}
      total={total}
      onMudar={setPagina}
      rotulo={rotulo}
    />
    </div>
  );
}

function ListaPaginada({ itens, rotulo, renderItem }) {
  const { pagina, setPagina, totalPaginas, total, itensPagina } = usePagina(itens);
  return (
    <div>
      <ul style={{ lineHeight: 1.6, color: '#243b44', textAlign: 'left', paddingLeft: '20px' }}>
        {itensPagina.map(renderItem)}
      </ul>
      <ControlesPaginacao
        pagina={pagina}
        totalPaginas={totalPaginas}
        total={total}
        onMudar={setPagina}
        rotulo={rotulo}
      />
    </div>
  );
}

export default function DesafioGerente() {
  const [dados, setDados] = useState(null);
  const [erro, setErro] = useState('');
  const [ok, setOk] = useState('');
  const [evento, setEvento] = useState({ nome: '', data: '', descricao: '', status: 'anunciado' });
  const [lancTorneio, setLancTorneio] = useState({ aluno_id: '', evento_id: '', colocacao: '0' });
  const [ajuste, setAjuste] = useState({ aluno_id: '', pontos: '', escopo: 'turno', turno: '1', motivo: '' });
  const [premios, setPremios] = useState({ premio_turno: '', premio_anual: '' });

  const carregar = useCallback(() => {
    api
      .get('pontuacao/gerente/')
      .then(({ data }) => {
        setDados(data);
        setPremios({
          premio_turno: data.competicao.premio_turno || '',
          premio_anual: data.competicao.premio_anual || '',
        });
      })
      .catch(() => setErro('Não foi possível carregar a pontuação agora.'));
  }, []);

  useEffect(carregar, [carregar]);

  const enviar = async (fn, mensagem) => {
    setErro('');
    setOk('');
    try {
      await fn();
      setOk(mensagem);
      carregar();
    } catch (e) {
      setErro(e?.response?.data?.error || e?.response?.data?.detail || 'Não foi possível salvar. Confira os campos.');
    }
  };

  if (!dados && !erro) return <p style={styles.vazio}>Carregando a pontuação…</p>;
  if (!dados) return <div style={styles.erro}>{erro}</div>;

  return (
    <div style={{ textAlign: 'left' }}>
      {erro && <div style={styles.erro}>{erro}</div>}
      {ok && <div style={styles.ok}>{ok}</div>}

      <TopicoExpansivel titulo="Ranking do 1º turno" icone="🏅" inicialmenteAberto>
        <RankingCompleto itens={dados.ranking_turno1} rotulo="ranking do 1º turno" />
      </TopicoExpansivel>
      <TopicoExpansivel titulo="Ranking do 2º turno" icone="🏅">
        <RankingCompleto itens={dados.ranking_turno2} rotulo="ranking do 2º turno" />
      </TopicoExpansivel>
      <TopicoExpansivel titulo="Pódio anual (ranking completo)" icone="🏆">
        <RankingCompleto itens={dados.ranking_anual} rotulo="ranking anual" />
      </TopicoExpansivel>

      <TopicoExpansivel
        titulo="Torneios do ano"
        icone="🎾"
        descricao="Cadastre o torneio para aparecer na aba pública e lance participação/pódio dos alunos."
      >
        {dados.eventos.length === 0 ? (
          <p style={styles.vazio}>Nenhum torneio anunciado ainda.</p>
        ) : (
          <ListaPaginada
            itens={dados.eventos}
            rotulo="torneios do ano"
            renderItem={(e) => (
              <li key={e.id}>
                <strong>{e.nome}</strong> —{' '}
                {new Date(`${e.data}T12:00:00`).toLocaleDateString('pt-BR')} · {e.status_display}
              </li>
            )}
          />
        )}
        <form
          style={styles.form}
          onSubmit={(ev) => {
            ev.preventDefault();
            enviar(() => api.post('torneios/eventos/', evento), 'Torneio cadastrado.');
          }}
        >
          <label style={styles.label}>
            Nome do torneio
            <input style={styles.input} required value={evento.nome}
              onChange={(e) => setEvento({ ...evento, nome: e.target.value })} />
          </label>
          <label style={styles.label}>
            Data
            <input style={styles.input} required type="date" value={evento.data}
              onChange={(e) => setEvento({ ...evento, data: e.target.value })} />
          </label>
          <label style={styles.label}>
            Descrição (opcional)
            <input style={styles.input} value={evento.descricao}
              onChange={(e) => setEvento({ ...evento, descricao: e.target.value })} />
          </label>
          <label style={styles.label}>
            Status
            <select style={styles.input} value={evento.status}
              onChange={(e) => setEvento({ ...evento, status: e.target.value })}>
              <option value="anunciado">Anunciado</option>
              <option value="inscricoes_abertas">Inscrições abertas</option>
              <option value="realizado">Realizado</option>
              <option value="cancelado">Cancelado</option>
            </select>
          </label>
          <button type="submit" style={styles.botao}>Cadastrar torneio</button>
        </form>

        <h4 style={{ color: '#0d4256' }}>Lançar participação / pódio</h4>
        <form
          style={styles.form}
          onSubmit={(ev) => {
            ev.preventDefault();
            enviar(
              () => api.post('pontuacao/gerente/torneio/', {
                aluno_id: Number(lancTorneio.aluno_id),
                evento_id: Number(lancTorneio.evento_id),
                colocacao: Number(lancTorneio.colocacao),
              }),
              'Pontos de torneio lançados (só pódio anual).'
            );
          }}
        >
          <label style={styles.label}>
            Aluno
            <select style={styles.input} required value={lancTorneio.aluno_id}
              onChange={(e) => setLancTorneio({ ...lancTorneio, aluno_id: e.target.value })}>
              <option value="">Selecione…</option>
              {dados.alunos.map((a) => (
                <option key={a.id} value={a.id}>{a.nome}</option>
              ))}
            </select>
          </label>
          <label style={styles.label}>
            Torneio
            <select style={styles.input} required value={lancTorneio.evento_id}
              onChange={(e) => setLancTorneio({ ...lancTorneio, evento_id: e.target.value })}>
              <option value="">Selecione…</option>
              {dados.eventos.map((e) => (
                <option key={e.id} value={e.id}>
                  {e.nome} — {new Date(`${e.data}T12:00:00`).toLocaleDateString('pt-BR')}
                </option>
              ))}
            </select>
          </label>
          <label style={styles.label}>
            Colocação
            <select style={styles.input} value={lancTorneio.colocacao}
              onChange={(e) => setLancTorneio({ ...lancTorneio, colocacao: e.target.value })}>
              <option value="0">Participação (30 pts)</option>
              <option value="3">3º lugar (40 pts)</option>
              <option value="2">2º lugar (50 pts)</option>
              <option value="1">1º lugar (60 pts)</option>
            </select>
          </label>
          <button type="submit" style={styles.botao}>Lançar pontos</button>
        </form>
      </TopicoExpansivel>

      <TopicoExpansivel titulo="Ajuste manual de pontos" icone="✏️" descricao="Auditado: motivo obrigatório.">
        <form
          style={styles.form}
          onSubmit={(ev) => {
            ev.preventDefault();
            enviar(
              () => api.post('pontuacao/gerente/ajuste/', {
                aluno_id: Number(ajuste.aluno_id),
                pontos: Number(ajuste.pontos),
                escopo: ajuste.escopo,
                turno: ajuste.escopo === 'turno' ? Number(ajuste.turno) : null,
                motivo: ajuste.motivo,
              }),
              'Ajuste lançado.'
            );
          }}
        >
          <label style={styles.label}>
            Aluno
            <select style={styles.input} required value={ajuste.aluno_id}
              onChange={(e) => setAjuste({ ...ajuste, aluno_id: e.target.value })}>
              <option value="">Selecione…</option>
              {dados.alunos.map((a) => (
                <option key={a.id} value={a.id}>{a.nome}</option>
              ))}
            </select>
          </label>
          <label style={styles.label}>
            Pontos (positivo credita, negativo estorna)
            <input style={styles.input} required type="number" value={ajuste.pontos}
              onChange={(e) => setAjuste({ ...ajuste, pontos: e.target.value })} />
          </label>
          <label style={styles.label}>
            Vale para
            <select style={styles.input} value={ajuste.escopo}
              onChange={(e) => setAjuste({ ...ajuste, escopo: e.target.value })}>
              <option value="turno">Turno (e anual)</option>
              <option value="anual">Só pódio anual</option>
            </select>
          </label>
          {ajuste.escopo === 'turno' && (
            <label style={styles.label}>
              Turno
              <select style={styles.input} value={ajuste.turno}
                onChange={(e) => setAjuste({ ...ajuste, turno: e.target.value })}>
                <option value="1">1º turno</option>
                <option value="2">2º turno</option>
              </select>
            </label>
          )}
          <label style={styles.label}>
            Motivo (obrigatório)
            <input style={styles.input} required value={ajuste.motivo}
              onChange={(e) => setAjuste({ ...ajuste, motivo: e.target.value })} />
          </label>
          <button type="submit" style={styles.botao}>Lançar ajuste</button>
        </form>

        {dados.lancamentos_recentes.length > 0 && (
          <>
            <h4 style={{ color: '#0d4256' }}>Lançamentos recentes (torneio/ajuste/estorno)</h4>
            <ListaPaginada
              itens={dados.lancamentos_recentes}
              rotulo="lançamentos recentes"
              renderItem={(lanc) => (
                <li key={lanc.id}>
                  {lanc.aluno_nome}: {lanc.pontos > 0 ? `+${lanc.pontos}` : lanc.pontos} —{' '}
                  {lanc.descricao}
                  {lanc.motivo ? ` (${lanc.motivo})` : ''} · por {lanc.autor_nome}
                </li>
              )}
            />
          </>
        )}
      </TopicoExpansivel>

      <TopicoExpansivel
        titulo="Prêmios (textos exibidos ao aluno)"
        icone="🎁"
        descricao="Em branco = “a definir pela direção do CT”."
      >
        <form
          style={styles.form}
          onSubmit={(ev) => {
            ev.preventDefault();
            enviar(() => api.put('pontuacao/gerente/config/', premios), 'Prêmios atualizados.');
          }}
        >
          <label style={styles.label}>
            Prêmio do top 5 de cada turno
            <input style={styles.input} value={premios.premio_turno}
              placeholder="Ex.: camisa do CT"
              onChange={(e) => setPremios({ ...premios, premio_turno: e.target.value })} />
          </label>
          <label style={styles.label}>
            Prêmio do pódio anual
            <input style={styles.input} value={premios.premio_anual}
              placeholder="Ex.: kit Supera"
              onChange={(e) => setPremios({ ...premios, premio_anual: e.target.value })} />
          </label>
          <button type="submit" style={styles.botao}>Salvar prêmios</button>
        </form>
      </TopicoExpansivel>

      <RegrasDesafio
        premioTurno={dados.competicao.premio_turno}
        premioAnual={dados.competicao.premio_anual}
      />
    </div>
  );
}
