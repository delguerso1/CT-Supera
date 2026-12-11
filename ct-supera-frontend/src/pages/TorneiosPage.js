import React, { useState } from 'react';
import Seo from '../components/Seo';
import { PAGE_META } from '../seo/pageMeta';
import { INSCRITOS } from './maratonaInscritos';
import { ORGANIZACAO } from './maratonaJogos';
import './TorneiosPage.css';

const GRUPOS = [
  {
    id: 'sabado-manha',
    titulo: 'Sábado | Manhã',
    categorias: [
      { nome: 'Misto Iniciante' },
      { nome: 'Misto Intermediário' },
      { nome: 'Misto Sub-16' },
      { nome: 'Master 80+ Feminino' },
    ],
  },
  {
    id: 'sabado-tarde',
    titulo: 'Sábado | Tarde',
    categorias: [
      { nome: 'Feminino Iniciante' },
      { nome: 'Feminino Intermediário' },
      { nome: 'Iniciante Masculino' },
    ],
  },
  {
    id: 'domingo-manha',
    titulo: 'Domingo | Manhã',
    categorias: [
      { nome: 'Pró Masculino', nota: 'Com premiação em dinheiro' },
      { nome: 'Sub-18 Masculino' },
      { nome: 'Sub-16 Feminino' },
    ],
  },
  {
    id: 'domingo-tarde',
    titulo: 'Domingo | Tarde',
    categorias: [
      { nome: 'Sub-16 Masculino' },
      { nome: 'Intermediário Masculino' },
      { nome: 'Quarteto Misto' },
    ],
  },
];

const CATEGORIAS = GRUPOS.flatMap((grupo) =>
  grupo.categorias.map((categoria) => ({ ...categoria, grupo: grupo.titulo }))
);


function TorneiosPage() {
  const [categoriaNome, setCategoriaNome] = useState(CATEGORIAS[0].nome);
  const [aba, setAba] = useState('duplas');
  const categoria = CATEGORIAS.find((item) => item.nome === categoriaNome) || CATEGORIAS[0];
  const equipes = INSCRITOS[categoria.nome] || [];
  const organizacao = ORGANIZACAO[categoria.nome];
  const fases = organizacao
    ? [...new Set(organizacao.jogos.map((jogo) => jogo.fase))]
    : [];

  return (
    <div className="torneios-page">
      <Seo {...PAGE_META.torneios} />

      <header className="torneios-hero">
        <div className="torneios-hero__inner">
          <p className="torneios-hero__kicker">5ª Maratona Web Turbo · {categoria.grupo}</p>
          <div className="torneios-hero__row">
            <div>
              <h1>5ª Maratona</h1>
              <p className="torneios-hero__local">12 e 13 de dezembro · Praia de Itaipuaçu</p>
            </div>
            <span className="torneios-hero__status">Em planejamento</span>
          </div>
        </div>
      </header>

      <div className="torneios-wrap">
        <section className="torneios-categorias" aria-label="Categorias da maratona">
          <div className="torneios-categorias__head">
            <h2>Categorias</h2>
            <p>{CATEGORIAS.length} categorias</p>
          </div>
          {GRUPOS.map((grupo) => (
            <div key={grupo.id} className="torneios-grupo">
              <h3>{grupo.titulo}</h3>
              <div className="torneios-pills">
                {grupo.categorias.map((item) => {
                  const ativa = item.nome === categoria.nome;
                  return (
                    <button
                      key={item.nome}
                      type="button"
                      className={ativa ? 'torneios-pill is-active' : 'torneios-pill'}
                      aria-pressed={ativa}
                      onClick={() => setCategoriaNome(item.nome)}
                    >
                      {item.nome}
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
        </section>

        <section className="torneios-painel" aria-label={categoria.nome}>
          <div className="torneios-painel__titulo">
            <p>Categoria selecionada · {categoria.grupo}</p>
            <h2>{categoria.nome}</h2>
            {categoria.nota ? <p className="torneios-painel__nota">{categoria.nota}</p> : null}
          </div>

          <div className="torneios-grid">
            <div className="torneios-card">
              <h3>Grupos e jogos</h3>
              {organizacao ? (
                <>
                  <div className="torneios-grupos">
                    {organizacao.grupos.map((grupo) => (
                      <div key={grupo.nome} className="torneios-grupo-card">
                        <h4>{grupo.nome}</h4>
                        <ul>
                          {grupo.equipes.map((equipe) => (
                            <li key={equipe}>{equipe}</li>
                          ))}
                        </ul>
                      </div>
                    ))}
                  </div>
                  {fases.map((fase) => (
                    <div key={fase} className="torneios-fase">
                      <h4>{fase}</h4>
                      <ol className="torneios-jogos">
                        {organizacao.jogos
                          .filter((jogo) => jogo.fase === fase)
                          .map((jogo) => (
                            <li key={jogo.n}>
                              <span className="torneios-jogos__n">Jogo {jogo.n}</span>
                              <span>
                                {jogo.a} <em>x</em> {jogo.b}
                              </span>
                            </li>
                          ))}
                      </ol>
                    </div>
                  ))}
                  <p className="torneios-criterio">
                    Classificação: 1) maior número de vitórias · 2) maior saldo · 3) confronto direto
                  </p>
                </>
              ) : (
                <p className="torneios-equipes__vazio">
                  Grupos e confrontos desta categoria ainda serão definidos.
                </p>
              )}
            </div>

            <div className="torneios-card">
              <div className="torneios-abas" role="tablist" aria-label="Resultados da categoria">
                <button
                  type="button"
                  role="tab"
                  aria-selected={aba === 'classificacao'}
                  className={aba === 'classificacao' ? 'is-active' : ''}
                  onClick={() => setAba('classificacao')}
                >
                  Classificação
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={aba === 'duplas'}
                  className={aba === 'duplas' ? 'is-active' : ''}
                  onClick={() => setAba('duplas')}
                >
                  Duplas inscritas
                </button>
              </div>

              {aba === 'duplas' ? (
                equipes.length === 0 ? (
                  <p className="torneios-equipes__vazio">Nenhuma dupla inscrita nesta categoria.</p>
                ) : (
                  <ol className="torneios-equipes">
                    {equipes.map((equipe) => (
                      <li key={equipe.atletas.join('|')}>
                        <strong>{equipe.atletas.join(' / ')}</strong>
                        {equipe.ct ? <span>{equipe.ct}</span> : null}
                      </li>
                    ))}
                  </ol>
                )
              ) : organizacao ? (
                organizacao.grupos.map((grupo) => (
                  <div key={grupo.nome} className="torneios-fase">
                    <h4>{grupo.nome}</h4>
                    <table className="torneios-tabela">
                      <thead>
                        <tr>
                          <th>Pos</th>
                          <th>Equipe</th>
                          <th>Vitórias</th>
                          <th>Saldo</th>
                        </tr>
                      </thead>
                      <tbody>
                        {grupo.equipes.map((equipe, indice) => (
                          <tr key={equipe}>
                            <td>{indice + 1}</td>
                            <td>{equipe}</td>
                            <td>—</td>
                            <td>—</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                ))
              ) : (
                <p className="torneios-equipes__vazio">
                  A classificação aparece quando os jogos desta categoria começarem.
                </p>
              )}
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}

export default TorneiosPage;
