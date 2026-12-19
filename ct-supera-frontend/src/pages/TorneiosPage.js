import React, { useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import DesafioAnoPublico from '../components/DesafioAnoPublico';
import { BANNER_DEVRA_DESKTOP, BANNER_DEVRA_MOBILE } from './bannerDevra';
import Seo from '../components/Seo';
import { PAGE_META } from '../seo/pageMeta';
import { INSCRITOS } from './maratonaInscritos';
import { ORGANIZACAO } from './maratonaJogos';
import api from '../services/api';
import './TorneiosPage.css';
import { readStoredUser } from '../utils/auth';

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


function usuarioPodeRegistrar() {
  try {
    const user = readStoredUser();
    return Boolean(localStorage.getItem('token')) && ['professor', 'gerente'].includes(user?.tipo);
  } catch {
    return false;
  }
}

function classificar(grupo, jogos, placares, categoria) {
  const stats = new Map(grupo.equipes.map((equipe) => [equipe, { equipe, vitorias: 0, saldo: 0, pontos: 0 }]));
  // Quarteto Misto: jogos usam "Equipe A" e o grupo lista "A — nomes".
  const apelido = new Map();
  grupo.equipes.forEach((equipe) => {
    const letra = equipe.match(/^([A-Z])\s—/)?.[1];
    if (letra) apelido.set(`Equipe ${letra}`, equipe);
  });
  const nomeReal = (nome) => apelido.get(nome) || nome;
  jogos
    .filter((jogo) => jogo.fase === 'Fase de grupos' || jogo.fase === 'Jogos')
    .forEach((jogo) => {
      const placar = placares[`${categoria}|${jogo.n}`];
      if (!placar || !stats.has(nomeReal(jogo.a)) || !stats.has(nomeReal(jogo.b))) return;
      const a = stats.get(nomeReal(jogo.a));
      const b = stats.get(nomeReal(jogo.b));
      a.saldo += placar.pontos_a - placar.pontos_b;
      b.saldo += placar.pontos_b - placar.pontos_a;
      a.pontos += placar.pontos_a;
      b.pontos += placar.pontos_b;
      if (placar.pontos_a > placar.pontos_b) a.vitorias += 1;
      else b.vitorias += 1;
    });
  const confrontoDireto = (x, y) => {
    const jogo = jogos.find(
      (j) => (nomeReal(j.a) === x && nomeReal(j.b) === y) || (nomeReal(j.a) === y && nomeReal(j.b) === x)
    );
    const placar = jogo && placares[`${categoria}|${jogo.n}`];
    if (!placar) return 0;
    const vencedor = placar.pontos_a > placar.pontos_b ? nomeReal(jogo.a) : nomeReal(jogo.b);
    return vencedor === x ? -1 : 1;
  };
  return [...stats.values()].sort(
    (x, y) => y.vitorias - x.vitorias || y.saldo - x.saldo || confrontoDireto(x.equipe, y.equipe)
  );
}

function statsAjustadas(grupo, jogos, placares, categoria, tamanhoMinimo) {
  const tabela = classificar(grupo, jogos, placares, categoria);
  if (grupo.equipes.length <= tamanhoMinimo) return tabela;
  const pior = tabela[tabela.length - 1]?.equipe;
  const ajustadas = new Map(
    tabela.map((linha) => [linha.equipe, { ...linha }])
  );
  jogos
    .filter((jogo) => jogo.fase === 'Fase de grupos' || jogo.fase === 'Jogos')
    .forEach((jogo) => {
      if (jogo.a !== pior && jogo.b !== pior) return;
      const placar = placares[`${categoria}|${jogo.n}`];
      if (!placar) return;
      const outro = jogo.a === pior ? jogo.b : jogo.a;
      const linha = ajustadas.get(outro);
      if (!linha) return;
      const pontosPro = jogo.a === pior ? placar.pontos_b : placar.pontos_a;
      const pontosContra = jogo.a === pior ? placar.pontos_a : placar.pontos_b;
      linha.saldo -= pontosPro - pontosContra;
      linha.pontos -= pontosPro;
      if (pontosPro > pontosContra) linha.vitorias -= 1;
    });
  // Mantém a ordem real da classificação (todos os jogos): as stats
  // ajustadas servem só para comparar entre grupos, sem trocar quem
  // terminou em 1º/2º no grupo.
  return tabela.map((linha) => ajustadas.get(linha.equipe));
}

function grupoCompleto(grupo, jogos, placares, categoria) {
  const doGrupo = jogos.filter(
    (jogo) =>
      (jogo.fase === 'Fase de grupos' || jogo.fase === 'Jogos') &&
      grupo.equipes.includes(jogo.a) &&
      grupo.equipes.includes(jogo.b)
  );
  return doGrupo.length > 0 && doGrupo.every((jogo) => placares[`${categoria}|${jogo.n}`]);
}

function resolverNome(nome, organizacao, placares, categoria, profundidade = 0) {
  if (profundidade > 10) return nome;
  const { grupos, jogos } = organizacao;

  let m = nome.match(/^(\d+)º do Grupo ([A-Z])$/);
  if (m) {
    const grupo = grupos.find((g) => g.nome === `Grupo ${m[2]}`);
    if (!grupo || !grupoCompleto(grupo, jogos, placares, categoria)) return nome;
    const tabela = classificar(grupo, jogos, placares, categoria);
    return tabela[Number(m[1]) - 1]?.equipe || nome;
  }

  m = nome.match(/^(\d+)º geral$/);
  if (m || nome === '2º melhor geral') {
    if (!grupos.every((g) => grupoCompleto(g, jogos, placares, categoria))) return nome;
    const tamanhoMinimo = Math.min(...grupos.map((g) => g.equipes.length));
    const tabelas = grupos.map((g) => statsAjustadas(g, jogos, placares, categoria, tamanhoMinimo));
    const ordenar = (x, y) => y.vitorias - x.vitorias || y.saldo - x.saldo || y.pontos - x.pontos;
    if (nome === '2º melhor geral') {
      const average = (linha) => {
        const sofridos = linha.pontos - linha.saldo;
        return sofridos > 0 ? linha.pontos / sofridos : linha.pontos;
      };
      const segundos = tabelas
        .map((t) => t[1])
        .filter(Boolean)
        .sort((x, y) => y.vitorias - x.vitorias || average(y) - average(x));
      return segundos[0]?.equipe || nome;
    }
    const vencedores = tabelas.map((t) => t[0]).filter(Boolean).sort(ordenar);
    return vencedores[Number(m[1]) - 1]?.equipe || nome;
  }

  m = nome.match(/^(Vencedor|Perdedor) do jogo (\d+)$/);
  if (m) {
    const jogo = jogos.find((j) => j.n === Number(m[2]));
    const placar = jogo && placares[`${categoria}|${jogo.n}`];
    if (!placar) return nome;
    const vencedorBruto = placar.pontos_a > placar.pontos_b ? jogo.a : jogo.b;
    const perdedorBruto = placar.pontos_a > placar.pontos_b ? jogo.b : jogo.a;
    return resolverNome(
      m[1] === 'Vencedor' ? vencedorBruto : perdedorBruto,
      organizacao, placares, categoria, profundidade + 1
    );
  }

  return nome;
}

function podioDaCategoria(nome, organizacao, placares) {
  if (!organizacao) return [null, null, null];
  const { grupos, jogos } = organizacao;
  const vencedorDe = (jogo) => {
    const placar = jogo && placares[`${nome}|${jogo.n}`];
    if (!placar) return null;
    return resolverNome(
      placar.pontos_a > placar.pontos_b ? jogo.a : jogo.b, organizacao, placares, nome
    );
  };
  const perdedorDe = (jogo) => {
    const placar = jogo && placares[`${nome}|${jogo.n}`];
    if (!placar) return null;
    return resolverNome(
      placar.pontos_a > placar.pontos_b ? jogo.b : jogo.a, organizacao, placares, nome
    );
  };
  const final = jogos.find((j) => j.fase === 'Final');
  if (final) {
    const terceiro = jogos.find((j) => j.fase === 'Disputa de terceiro');
    return [vencedorDe(final), perdedorDe(final), vencedorDe(terceiro)];
  }
  const todosJogos = jogos.every((j) => placares[`${nome}|${j.n}`]);
  if (!todosJogos) return [null, null, null];
  const tabela = grupos.flatMap((g) => classificar(g, jogos, placares, nome));
  tabela.sort((x, y) => y.vitorias - x.vitorias || y.saldo - x.saldo || y.pontos - x.pontos);
  return [tabela[0]?.equipe || null, tabela[1]?.equipe || null, tabela[2]?.equipe || null];
}

function soltarConfetes() {
  const canvas = document.createElement('canvas');
  canvas.style.cssText = 'position:fixed;inset:0;pointer-events:none;z-index:9999';
  canvas.width = window.innerWidth;
  canvas.height = window.innerHeight;
  document.body.appendChild(canvas);
  const ctx = canvas.getContext('2d');
  const cores = ['#f2b705', '#1f6c86', '#2dd4bf', '#2563eb', '#ff6b9d', '#ffffff'];
  const pecas = Array.from({ length: 180 }, () => ({
    x: Math.random() * canvas.width,
    y: -20 - Math.random() * canvas.height * 0.4,
    w: 6 + Math.random() * 7,
    h: 8 + Math.random() * 8,
    vy: 2.2 + Math.random() * 3.2,
    vx: -1.6 + Math.random() * 3.2,
    giro: Math.random() * Math.PI,
    vGiro: -0.12 + Math.random() * 0.24,
    cor: cores[Math.floor(Math.random() * cores.length)],
  }));
  const inicio = performance.now();
  const animar = (agora) => {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    pecas.forEach((p) => {
      p.x += p.vx + Math.sin((agora / 280) + p.giro) * 0.9;
      p.y += p.vy;
      p.giro += p.vGiro;
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(p.giro);
      ctx.fillStyle = p.cor;
      ctx.fillRect(-p.w / 2, -p.h / 2, p.w, p.h);
      ctx.restore();
    });
    if (agora - inicio < 3200) requestAnimationFrame(animar);
    else canvas.remove();
  };
  requestAnimationFrame(animar);
}

function MaratonaSupera2026() {
  const [categoriaNome, setCategoriaNome] = useState(CATEGORIAS[0].nome);
  const [aba, setAba] = useState('duplas');
  const categoria = CATEGORIAS.find((item) => item.nome === categoriaNome) || CATEGORIAS[0];
  const equipes = INSCRITOS[categoria.nome] || [];
  const organizacao = ORGANIZACAO[categoria.nome];
  const [placares, setPlacares] = useState({});
  const [edicao, setEdicao] = useState({});
  const [salvando, setSalvando] = useState(null);
  const [hallAberto, setHallAberto] = useState(false);
  const [fotos, setFotos] = useState({});
  const [enviandoFoto, setEnviandoFoto] = useState(null);
  const podeRegistrar = usuarioPodeRegistrar();
  const bannerRef = useRef(null);

  useEffect(() => {
    const el = bannerRef.current;
    if (!el || typeof IntersectionObserver === 'undefined') return undefined;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          if (typeof window.gtag === 'function') {
            window.gtag('event', 'banner_devra_visto');
          }
          observer.disconnect();
        }
      },
      { threshold: 0.5 }
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    api
      .get('torneios/placares/', { params: { t: Date.now() } })
      .then(({ data }) => {
        const mapa = {};
        data.forEach((p) => {
          mapa[`${p.categoria}|${p.jogo}`] = p;
        });
        setPlacares(mapa);
      })
      .catch(() => {});
    api
      .get('torneios/hall-da-fama/', { params: { t: Date.now() } })
      .then(({ data }) => {
        const mapa = {};
        data.forEach((f) => {
          mapa[`${f.categoria}|${f.posicao}`] = f.foto_url;
        });
        setFotos(mapa);
      })
      .catch(() => {});
  }, []);

  const enviarFoto = async (nomeCategoria, posicao, arquivo) => {
    if (!arquivo) return;
    const chave = `${nomeCategoria}|${posicao}`;
    setEnviandoFoto(chave);
    try {
      const form = new FormData();
      form.append('categoria', nomeCategoria);
      form.append('posicao', posicao);
      form.append('foto', arquivo);
      const { data } = await api.put('torneios/hall-da-fama/', form, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
      setFotos((prev) => ({ ...prev, [chave]: data.foto_url }));
    } catch {
      window.alert('Não foi possível enviar a foto. Confira o login e tente de novo.');
    } finally {
      setEnviandoFoto(null);
    }
  };

  const ehFinalPro = (jogo) => categoria.nome === 'Pró Masculino' && jogo.fase === 'Final';

  const salvarPlacar = async (jogo) => {
    const chave = `${categoria.nome}|${jogo.n}`;
    const atual = placares[chave];
    const valores = edicao[chave] || {};
    if (ehFinalPro(jogo)) {
      const brutos = [0, 1, 2].map((i) => [
        valores[`s${i}a`] ?? atual?.sets?.[i]?.[0],
        valores[`s${i}b`] ?? atual?.sets?.[i]?.[1],
      ]);
      const completo = ([a, b]) => a !== undefined && b !== undefined && a !== '' && b !== '';
      const vazio = ([a, b]) => (a === undefined || a === '') && (b === undefined || b === '');
      if (!completo(brutos[0]) || !completo(brutos[1]) || (!completo(brutos[2]) && !vazio(brutos[2]))) {
        window.alert('Informe os dois primeiros sets completos (e o terceiro inteiro, se empatar 1x1).');
        return;
      }
      const sets = brutos.filter(completo).map(([a, b]) => [Number(a), Number(b)]);
      setSalvando(chave);
      try {
        const { data } = await api.put('torneios/placares/', {
          categoria: categoria.nome,
          jogo: jogo.n,
          sets,
        });
        setPlacares((prev) => ({ ...prev, [chave]: data }));
      } catch (erro) {
        window.alert(erro?.response?.data?.detail || 'Não foi possível salvar o placar. Confira o login e tente de novo.');
      } finally {
        setSalvando(null);
      }
      return;
    }
    const pontosA = valores.a ?? atual?.pontos_a;
    const pontosB = valores.b ?? atual?.pontos_b;
    if (pontosA === undefined || pontosB === undefined || pontosA === '' || pontosB === '') return;
    setSalvando(chave);
    try {
      const { data } = await api.put('torneios/placares/', {
        categoria: categoria.nome,
        jogo: jogo.n,
        pontos_a: Number(pontosA),
        pontos_b: Number(pontosB),
      });
      setPlacares((prev) => ({ ...prev, [chave]: data }));
    } catch {
      window.alert('Não foi possível salvar o placar. Confira o login e tente de novo.');
    } finally {
      setSalvando(null);
    }
  };
  const fases = organizacao
    ? [...new Set(organizacao.jogos.map((jogo) => jogo.fase))]
    : [];

  return (
    <div className="torneios-page">

      <header className="torneios-hero">
        <div className="torneios-hero__inner">
          <p className="torneios-hero__kicker">5ª Maratona Web Turbo · {categoria.grupo}</p>
          <div className="torneios-hero__row">
            <div>
              <h1>5ª Maratona</h1>
              <p className="torneios-hero__local">12 e 13 de dezembro · Praia de Itaipuaçu</p>
            </div>
            <button
              type="button"
              className="torneios-hero__status torneios-hero__hall"
              onClick={() => {
                if (!hallAberto) soltarConfetes();
                setHallAberto((v) => !v);
              }}
            >
              🏆 Hall da Fama
            </button>
          </div>
        </div>
      </header>

      <a
        ref={bannerRef}
        className="torneios-banner"
        onClick={() => {
          if (typeof window.gtag === 'function') {
            window.gtag('event', 'banner_devra_clique');
          }
        }}
        href="https://wa.me/5521968517595?text=come%C3%A7ar"
        target="_blank"
        rel="noopener noreferrer"
        aria-label="Devra — Cobrança e atendimento por IA no WhatsApp"
      >
        <picture>
          <source media="(max-width: 700px)" srcSet={BANNER_DEVRA_MOBILE} />
          <img src={BANNER_DEVRA_DESKTOP} alt="Devra — Cobrança e atendimento por IA no WhatsApp" />
        </picture>
      </a>


      {hallAberto && (
        <section className="torneios-hall" aria-label="Hall da Fama">
          <h2>🏆 Hall da Fama</h2>
          <p className="torneios-hall__sub">Os três primeiros de cada categoria</p>
          {CATEGORIAS.map((cat) => {
            const podio = podioDaCategoria(cat.nome, ORGANIZACAO[cat.nome], placares);
            return (
              <div key={cat.nome} className="torneios-hall__categoria">
                <h3>{cat.nome}</h3>
                <div className="torneios-hall__podio">
                  {[1, 2, 3].map((posicao) => {
                    const chave = `${cat.nome}|${posicao}`;
                    const foto = fotos[chave];
                    const nome = podio[posicao - 1];
                    return (
                      <figure key={posicao} className={`torneios-hall__lugar lugar-${posicao}`}>
                        {foto ? (
                          <img src={foto} alt={`${posicao}º lugar ${cat.nome}`} />
                        ) : (
                          <div className="torneios-hall__sem-foto">{posicao}º</div>
                        )}
                        <figcaption>
                          <strong>{posicao}º lugar</strong>
                          <span>{nome || 'A definir'}</span>
                          {podeRegistrar && (
                            <label className="torneios-hall__enviar">
                              {enviandoFoto === chave ? 'Enviando…' : foto ? 'Trocar foto' : 'Enviar foto'}
                              <input
                                type="file"
                                accept="image/*"
                                hidden
                                onChange={(e) => enviarFoto(cat.nome, posicao, e.target.files[0])}
                              />
                            </label>
                          )}
                        </figcaption>
                      </figure>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </section>
      )}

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
                              <span className="torneios-jogos__confronto">
                                {(() => {
                                  const nomeA = resolverNome(jogo.a, organizacao, placares, categoria.nome);
                                  const nomeB = resolverNome(jogo.b, organizacao, placares, categoria.nome);
                                  return (
                                    <>
                                      {nomeA}
                                      {nomeA !== jogo.a && <small> ({jogo.a})</small>}
                                      {' '}<em>x</em>{' '}
                                      {nomeB}
                                      {nomeB !== jogo.b && <small> ({jogo.b})</small>}
                                    </>
                                  );
                                })()}
                              </span>
                              {(() => {
                                const chave = `${categoria.nome}|${jogo.n}`;
                                const placar = placares[chave];
                                if (!podeRegistrar) {
                                  return placar ? (
                                    <strong className="torneios-jogos__placar">
                                      {placar.pontos_a} x {placar.pontos_b}
                                      {placar.sets ? (
                                        <small> ({placar.sets.map(([a, b]) => `${a}x${b}`).join(', ')})</small>
                                      ) : null}
                                    </strong>
                                  ) : null;
                                }
                                const valores = edicao[chave] || {};
                                if (ehFinalPro(jogo)) {
                                  return (
                                    <span className="torneios-jogos__editar torneios-jogos__editar--sets">
                                      {[0, 1, 2].map((i) => (
                                        <span key={i} className="torneios-jogos__set">
                                          <small>{i + 1}º set{i === 2 ? ' (15)' : ' (21)'}</small>
                                          <input
                                            type="number"
                                            min="0"
                                            aria-label={`Set ${i + 1} de ${jogo.a}`}
                                            value={valores[`s${i}a`] ?? placar?.sets?.[i]?.[0] ?? ''}
                                            onChange={(e) =>
                                              setEdicao((prev) => ({
                                                ...prev,
                                                [chave]: { ...prev[chave], [`s${i}a`]: e.target.value },
                                              }))
                                            }
                                          />
                                          <em>x</em>
                                          <input
                                            type="number"
                                            min="0"
                                            aria-label={`Set ${i + 1} de ${jogo.b}`}
                                            value={valores[`s${i}b`] ?? placar?.sets?.[i]?.[1] ?? ''}
                                            onChange={(e) =>
                                              setEdicao((prev) => ({
                                                ...prev,
                                                [chave]: { ...prev[chave], [`s${i}b`]: e.target.value },
                                              }))
                                            }
                                          />
                                        </span>
                                      ))}
                                      <button
                                        type="button"
                                        disabled={salvando === chave}
                                        onClick={() => salvarPlacar(jogo)}
                                      >
                                        {salvando === chave ? 'Salvando…' : 'Salvar'}
                                      </button>
                                    </span>
                                  );
                                }
                                return (
                                  <span className="torneios-jogos__editar">
                                    <input
                                      type="number"
                                      min="0"
                                      aria-label={`Pontos de ${jogo.a}`}
                                      value={valores.a ?? placar?.pontos_a ?? ''}
                                      onChange={(e) =>
                                        setEdicao((prev) => ({
                                          ...prev,
                                          [chave]: { ...prev[chave], a: e.target.value },
                                        }))
                                      }
                                    />
                                    <em>x</em>
                                    <input
                                      type="number"
                                      min="0"
                                      aria-label={`Pontos de ${jogo.b}`}
                                      value={valores.b ?? placar?.pontos_b ?? ''}
                                      onChange={(e) =>
                                        setEdicao((prev) => ({
                                          ...prev,
                                          [chave]: { ...prev[chave], b: e.target.value },
                                        }))
                                      }
                                    />
                                    <button
                                      type="button"
                                      disabled={salvando === chave}
                                      onClick={() => salvarPlacar(jogo)}
                                    >
                                      {salvando === chave ? 'Salvando…' : 'Salvar'}
                                    </button>
                                  </span>
                                );
                              })()}
                            </li>
                          ))}
                      </ol>
                    </div>
                  ))}
                  <p className="torneios-criterio">
                    Classificação: 1) maior número de vitórias · 2) maior saldo · 3) confronto direto
                    {categoria.nome === 'Pró Masculino'
                      ? ' · Final em melhor de 3 sets: 21, 21 e, se empatar, terceiro set de 15 pontos'
                      : ''}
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
                        {classificar(grupo, organizacao.jogos, placares, categoria.nome).map(
                          (linha, indice) => (
                            <tr key={linha.equipe}>
                              <td>{indice + 1}</td>
                              <td>{linha.equipe}</td>
                              <td>{linha.vitorias}</td>
                              <td>{linha.saldo > 0 ? `+${linha.saldo}` : linha.saldo}</td>
                            </tr>
                          )
                        )}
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



// Filtro por ano da aba de torneios (Renato, 2026-12-18):
// - 2026: Maratona CT Supera existente, sem alteração de conteúdo/comportamento.
// - 2027 em diante: lista com Desafio do ano e próximos torneios.
// Extensível: anos futuros entram automaticamente no seletor.
const ANO_MARATONA = 2026;
const ANO_DESAFIO_INICIAL = 2027;
const SECAO_DESAFIO = 'desafio';
const SECAO_TORNEIOS = 'torneios';

function anosDisponiveis() {
  const anoAtual = new Date().getFullYear();
  const ultimo = Math.max(ANO_DESAFIO_INICIAL, anoAtual);
  const anos = [];
  for (let ano = ANO_MARATONA; ano <= ultimo; ano += 1) anos.push(ano);
  return anos;
}

function anoPadrao() {
  const anos = anosDisponiveis();
  const anoAtual = new Date().getFullYear();
  if (anos.includes(anoAtual)) return anoAtual;
  return anoAtual < ANO_MARATONA ? ANO_MARATONA : anos[anos.length - 1];
}

function HeroDesafioAno({ ano, secao, onVoltar }) {
  const ehTorneios = secao === SECAO_TORNEIOS;
  return (
    <header className="torneios-hero">
      <div className="torneios-hero__inner">
        <button type="button" className="torneios-voltar" onClick={onVoltar}>
          ← Temporada {ano}
        </button>
        <p className="torneios-hero__kicker">
          {ehTorneios ? 'Agenda do ano' : 'Pontuação anual dos alunos'}
        </p>
        <div className="torneios-hero__row">
          <div>
            <h1>{ehTorneios ? `Próximos torneios de ${ano}` : `Desafio CT Supera ${ano}`}</h1>
            <p className="torneios-hero__local">
              {ehTorneios
                ? 'Participar vale 30 pontos no pódio anual; pódio soma +10/+20/+30'
                : 'Check-in, presença, mensalidade em dia e torneios valendo pontos o ano todo'}
            </p>
          </div>
        </div>
      </div>
    </header>
  );
}

function ListaOpcoesAno({ ano, onEscolher }) {
  return (
    <div className="torneios-page">
      <main className="torneios-opcoes">
        <p className="torneios-opcoes__kicker">Temporada {ano}</p>
        <h1>O que você quer ver?</h1>
        <div className="torneios-opcoes__lista">
          <button
            type="button"
            className="torneios-opcao"
            onClick={() => onEscolher(SECAO_DESAFIO)}
          >
            <span className="torneios-opcao__icone" aria-hidden="true">🏅</span>
            <span>
              <strong>Desafio CT Supera {ano}</strong>
              <small>Turnos, pódio anual, regras do desafio e desempate</small>
            </span>
          </button>
          <button
            type="button"
            className="torneios-opcao"
            onClick={() => onEscolher(SECAO_TORNEIOS)}
          >
            <span className="torneios-opcao__icone" aria-hidden="true">🎾</span>
            <span>
              <strong>Próximos torneios de {ano}</strong>
              <small>Agenda dos torneios do ano</small>
            </span>
          </button>
        </div>
      </main>
    </div>
  );
}

export default function TorneiosPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const anos = anosDisponiveis();
  const anoParam = Number(searchParams.get('ano'));
  const ano = anos.includes(anoParam) ? anoParam : anoPadrao();
  const secaoParam = searchParams.get('secao');
  const secao = secaoParam === SECAO_DESAFIO || secaoParam === SECAO_TORNEIOS ? secaoParam : '';

  const selecionarAno = (novoAno) => {
    setSearchParams({ ano: String(novoAno) }, { replace: true });
  };

  const selecionarSecao = (novaSecao) => {
    setSearchParams({ ano: String(ano), secao: novaSecao }, { replace: true });
  };

  return (
    <div className="torneios-anos">
      <Seo {...PAGE_META.torneios} />
      <nav
        aria-label="Ano dos torneios"
        style={{
          display: 'flex', gap: '8px', flexWrap: 'wrap', justifyContent: 'center',
          padding: '14px 16px 4px', backgroundColor: '#f5f7fa',
        }}
      >
        {anos.map((opcao) => (
          <button
            key={opcao}
            type="button"
            aria-pressed={ano === opcao}
            onClick={() => selecionarAno(opcao)}
            style={{
              padding: '9px 20px', borderRadius: '999px', cursor: 'pointer',
              font: 'inherit', fontWeight: 700,
              border: '1px solid #1a7591',
              backgroundColor: ano === opcao ? '#1a7591' : 'white',
              color: ano === opcao ? 'white' : '#0d4256',
            }}
          >
            {opcao}
          </button>
        ))}
      </nav>

      {ano === ANO_MARATONA ? (
        <MaratonaSupera2026 />
      ) : secao ? (
        <div className="torneios-page">
          <HeroDesafioAno ano={ano} secao={secao} onVoltar={() => selecionarAno(ano)} />
          <main style={{ maxWidth: '880px', margin: '0 auto', padding: '20px 16px 40px' }}>
            <DesafioAnoPublico ano={ano} vista={secao} />
          </main>
        </div>
      ) : (
        <ListaOpcoesAno ano={ano} onEscolher={selecionarSecao} />
      )}
    </div>
  );
}
