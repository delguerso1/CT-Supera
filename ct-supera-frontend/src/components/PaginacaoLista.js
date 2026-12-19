import React, { useEffect, useState } from 'react';

// Paginação de listas do Desafio: 10 linhas por página (pedido do Renato em
// 2026-12-18). Usada nas listas já carregadas (rankings do gerente, eventos,
// lançamentos recentes); o extrato do aluno é paginado no backend e usa só
// os controles abaixo.
export const LINHAS_POR_PAGINA = 10;

const styles = {
  controles: {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: '8px',
    marginTop: '12px',
    textAlign: 'left',
  },
  botao: {
    backgroundColor: 'white',
    color: '#1a7591',
    border: '1px solid #1a7591',
    borderRadius: '999px',
    padding: '8px 16px',
    font: 'inherit',
    fontSize: '14px',
    fontWeight: 700,
    cursor: 'pointer',
    minHeight: '40px',
  },
  botaoDesabilitado: {
    color: '#9db4bc',
    borderColor: '#d5e2e6',
    cursor: 'default',
  },
  info: { color: '#5b7280', fontSize: '14px' },
};

// Fatia a lista na página atual, mantendo a página válida quando a lista
// muda de tamanho (ex.: recarregar após um lançamento do gerente).
export function usePagina(itens, porPagina = LINHAS_POR_PAGINA) {
  const total = itens ? itens.length : 0;
  const totalPaginas = Math.max(1, Math.ceil(total / porPagina));
  const [pagina, setPagina] = useState(1);

  useEffect(() => {
    if (pagina > totalPaginas) setPagina(totalPaginas);
  }, [pagina, totalPaginas]);

  const paginaAtual = Math.min(pagina, totalPaginas);
  const inicio = (paginaAtual - 1) * porPagina;
  return {
    pagina: paginaAtual,
    setPagina,
    totalPaginas,
    total,
    itensPagina: (itens || []).slice(inicio, inicio + porPagina),
  };
}

export function ControlesPaginacao({ pagina, totalPaginas, total, onMudar, rotulo }) {
  // Lista de até uma página não precisa de controles.
  if (!total || totalPaginas <= 1) return null;
  const nome = rotulo || 'lista';
  return (
    <nav style={styles.controles} aria-label={`Paginação: ${nome}`}>
      <button
        type="button"
        style={{ ...styles.botao, ...(pagina <= 1 ? styles.botaoDesabilitado : null) }}
        disabled={pagina <= 1}
        aria-label={`Página anterior: ${nome}`}
        onClick={() => onMudar(pagina - 1)}
      >
        ← Anterior
      </button>
      <span style={styles.info} aria-live="polite">
        Página {pagina} de {totalPaginas} · {total} itens
      </span>
      <button
        type="button"
        style={{
          ...styles.botao,
          ...(pagina >= totalPaginas ? styles.botaoDesabilitado : null),
        }}
        disabled={pagina >= totalPaginas}
        aria-label={`Próxima página: ${nome}`}
        onClick={() => onMudar(pagina + 1)}
      >
        Próxima →
      </button>
    </nav>
  );
}
