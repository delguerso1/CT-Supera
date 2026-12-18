import React, { useId, useState } from 'react';

// Tópico expansível/retraível da aba Relatórios do gerente (pedido do
// Renato em 2026-12-18: apresentação mais simples, cada tópico abre/fecha).
// O conteúdo fica MONTADO quando retraído (só oculto), para não perder
// filtros, seleções nem resultados já gerados ao fechar e reabrir.
// Visual da nova UI do gerente: card branco, teal, areia #E0CC98.
const TEAL = '#1a7591';
const AREIA = '#E0CC98';

const styles = {
  card: {
    backgroundColor: 'white',
    borderRadius: '16px',
    border: '1px solid #dce6e9',
    boxShadow: '0 1px 2px rgba(8,47,62,0.05), 0 8px 24px -16px rgba(8,47,62,0.22)',
    marginBottom: '16px',
    overflow: 'hidden',
  },
  cardSub: {
    backgroundColor: '#fbfdfe',
    borderRadius: '12px',
    border: '1px solid #e7eef0',
    boxShadow: 'none',
    marginBottom: '12px',
  },
  header: {
    display: 'flex',
    alignItems: 'center',
    gap: '12px',
    width: '100%',
    textAlign: 'left',
    background: 'none',
    border: 'none',
    padding: '18px 22px',
    cursor: 'pointer',
    color: '#12262e',
    font: 'inherit',
  },
  headerSub: {
    padding: '13px 16px',
  },
  icon: {
    flex: 'none',
    width: '38px',
    height: '38px',
    borderRadius: '12px',
    backgroundColor: AREIA,
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    fontSize: '18px',
  },
  iconSub: {
    width: '30px',
    height: '30px',
    borderRadius: '9px',
    backgroundColor: '#e3eff3',
    fontSize: '15px',
  },
  texts: { flex: 1, minWidth: 0 },
  title: {
    display: 'block',
    fontSize: '17px',
    fontWeight: 700,
    color: TEAL,
    lineHeight: 1.25,
  },
  titleSub: {
    fontSize: '15px',
    color: '#37474f',
  },
  description: {
    display: 'block',
    fontSize: '13px',
    color: '#5d747d',
    marginTop: '2px',
    lineHeight: 1.4,
  },
  state: {
    flex: 'none',
    fontSize: '12px',
    fontWeight: 700,
    color: '#5d747d',
  },
  chevron: {
    flex: 'none',
    width: '30px',
    height: '30px',
    borderRadius: '999px',
    backgroundColor: '#e3eff3',
    color: TEAL,
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    fontSize: '16px',
    fontWeight: 700,
    transition: 'transform 0.18s ease',
  },
  chevronOpen: {
    transform: 'rotate(180deg)',
  },
  body: {
    padding: '0 22px 22px',
  },
  bodySub: {
    padding: '0 16px 16px',
  },
};

export default function TopicoExpansivel({
  titulo,
  icone,
  descricao,
  inicialmenteAberto = false,
  subtopico = false,
  children,
}) {
  const [aberto, setAberto] = useState(inicialmenteAberto);
  const idBase = useId().replace(/[^a-zA-Z0-9_-]/g, '');
  const idCorpo = `topico-${idBase}`;

  return (
    <section
      style={{ ...styles.card, ...(subtopico ? styles.cardSub : null) }}
      aria-label={titulo}
    >
      <h3 style={{ margin: 0 }}>
        <button
          type="button"
          style={{ ...styles.header, ...(subtopico ? styles.headerSub : null) }}
          aria-expanded={aberto}
          aria-controls={idCorpo}
          onClick={() => setAberto((valor) => !valor)}
        >
          {icone && (
            <span
              aria-hidden="true"
              style={{ ...styles.icon, ...(subtopico ? styles.iconSub : null) }}
            >
              {icone}
            </span>
          )}
          <span style={styles.texts}>
            <span style={{ ...styles.title, ...(subtopico ? styles.titleSub : null) }}>
              {titulo}
            </span>
            {descricao && <span style={styles.description}>{descricao}</span>}
          </span>
          <span style={styles.state} aria-hidden="true">
            {aberto ? 'Recolher' : 'Expandir'}
          </span>
          <span
            aria-hidden="true"
            style={{ ...styles.chevron, ...(aberto ? styles.chevronOpen : null) }}
          >
            ▾
          </span>
        </button>
      </h3>
      <div
        id={idCorpo}
        role="region"
        aria-label={titulo}
        hidden={!aberto}
        style={{
          ...(subtopico ? styles.bodySub : styles.body),
          display: aberto ? 'block' : 'none',
        }}
      >
        {children}
      </div>
    </section>
  );
}
