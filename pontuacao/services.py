"""Regras e cálculos da pontuação do Desafio CT Supera 2027.

Resumo das regras aprovadas (documento aos clientes, 2026-12-18):

- Aula: check-in 5 + presença confirmada 2 = 7; presença sem check-in = 2;
  check-in sem aula confirmada = 1 (no fechamento do dia ou na falta).
- Mensalidade: até o vencimento 20; até 5 dias após 10; depois 0.
- Dois turnos (jan–jun, jul–dez), pontuação não zera; ranking de cada turno
  só com pontos daquele turno; top 5 geral independente de centro.
- Pódio anual: turnos + torneios (participação 30; pódio +10/+20/+30) +
  bônus de mensalidades (5/mensalidade, teto 60, mínimo 3, só se todas em
  dia com tolerância de 5 dias). Torneio e bônus contam só no anual.
- Desempate: presenças confirmadas, check-ins confirmados, mensalidades até
  o vencimento, menos faltas, quem atingiu a pontuação primeiro.
- Sem saldo/resgate, sem retroativo: só fatos da temporada configurada.
"""
import re
import unicodedata
import uuid
from datetime import date, timedelta

from django.conf import settings
from django.db import IntegrityError, transaction
from django.db.models import Count, Q, Sum
from django.utils import timezone

from financeiro.models import Mensalidade
from funcionarios.models import Presenca
from usuarios.models import Usuario

from .models import LancamentoPontuacao, TemporadaPontuacao

PONTOS_CHECKIN = 5
PONTOS_PRESENCA = 2
PONTOS_CHECKIN_SEM_AULA = 1
PONTOS_MENSALIDADE_EM_DIA = 20
PONTOS_MENSALIDADE_TOLERANCIA = 10
TOLERANCIA_DIAS = 5
PONTOS_TORNEIO_PARTICIPACAO = 30
PONTOS_TORNEIO_PODIO = {1: 30, 2: 20, 3: 10}
BONUS_POR_MENSALIDADE = 5
BONUS_TETO = 60
BONUS_MINIMO_MENSALIDADES = 3


def ano_temporada():
    return int(getattr(settings, "PONTUACAO_ANO", 2027))


def turno_de(data_ref):
    return 1 if data_ref.month <= 6 else 2


def turno_atual(hoje=None):
    hoje = hoje or timezone.localdate()
    ano = ano_temporada()
    if hoje.year < ano:
        return 1
    if hoje.year > ano:
        return 2
    return turno_de(hoje)


def get_temporada():
    temporada, _ = TemporadaPontuacao.objects.get_or_create(
        ano=ano_temporada(),
        defaults={"nome": f"Desafio CT Supera {ano_temporada()}"},
    )
    return temporada


def nome_exibicao(usuario, completo=False):
    """Nome seguro para ranking de aluno: primeiro nome + inicial.

    O gerente vê o nome completo. Sem nome cadastrado, cai para o username
    apenas na visão completa; na resumida usa "Aluno".
    """
    primeiro = (usuario.first_name or "").strip()
    sobrenome = (usuario.last_name or "").strip()
    if completo:
        return usuario.get_full_name().strip() or usuario.username
    if not primeiro:
        return "Aluno"
    if sobrenome:
        return f"{primeiro} {sobrenome[0].upper()}."
    return primeiro


# ---------------------------------------------------------------------------
# Sincronização idempotente do ledger com presença/mensalidade
# ---------------------------------------------------------------------------

def pontos_alvo_presenca(presenca, hoje=None):
    """Quanto esta presença deve valer agora no ledger (0, 1, 2 ou 7)."""
    if presenca.data.year != ano_temporada():
        return 0
    if presenca.presenca_confirmada:
        return PONTOS_CHECKIN + PONTOS_PRESENCA if presenca.checkin_realizado else PONTOS_PRESENCA
    if presenca.ausencia_registrada:
        return PONTOS_CHECKIN_SEM_AULA if presenca.checkin_realizado else 0
    hoje = hoje or timezone.localdate()
    if presenca.data < hoje:
        # Dia fechado sem confirmação do professor.
        return PONTOS_CHECKIN_SEM_AULA if presenca.checkin_realizado else 0
    # Aula de hoje/futura só com check-in: ainda pendente de confirmação.
    return 0


def pontos_alvo_mensalidade(mensalidade):
    """Quanto esta mensalidade deve valer agora no ledger (0, 10 ou 20)."""
    if mensalidade.data_vencimento.year != ano_temporada():
        return 0
    if mensalidade.status != "pago":
        return 0
    if mensalidade.data_pagamento:
        pago_em = timezone.localtime(mensalidade.data_pagamento).date()
    else:
        pago_em = mensalidade.data_vencimento
    if pago_em <= mensalidade.data_vencimento:
        return PONTOS_MENSALIDADE_EM_DIA
    if pago_em <= mensalidade.data_vencimento + timedelta(days=TOLERANCIA_DIAS):
        return PONTOS_MENSALIDADE_TOLERANCIA
    return 0


def _sincronizar_fonte(*, referencia_tipo, referencia_id, aluno_id, alvo, data_ref,
                       descricao, tipo, presenca=None, mensalidade=None, autor=None):
    """Ajusta o ledger para o total da fonte ser ``alvo`` (idempotente).

    Retorna o lançamento criado ou ``None`` se já estava no alvo.
    """
    if data_ref.year != ano_temporada():
        alvo = 0
    for _ in range(3):
        try:
            with transaction.atomic():
                existentes = LancamentoPontuacao.objects.filter(
                    referencia_tipo=referencia_tipo, referencia_id=referencia_id
                )
                atual = existentes.aggregate(total=Sum("pontos"))["total"] or 0
                delta = alvo - atual
                if delta == 0:
                    return None
                seq = existentes.count()
                return LancamentoPontuacao.objects.create(
                    aluno_id=aluno_id,
                    temporada_ano=ano_temporada(),
                    escopo=LancamentoPontuacao.ESCOPO_TURNO,
                    turno=turno_de(data_ref),
                    tipo=(
                        LancamentoPontuacao.TIPO_ESTORNO
                        if delta < 0 and atual > 0
                        else tipo
                    ),
                    pontos=delta,
                    data_referencia=data_ref,
                    descricao=descricao if delta > 0 else f"Correção: {descricao}",
                    referencia_tipo=referencia_tipo,
                    referencia_id=referencia_id,
                    presenca=presenca,
                    mensalidade=mensalidade,
                    chave_idempotencia=f"{referencia_tipo}:{referencia_id}:seq{seq}",
                    autor=autor,
                )
        except IntegrityError:
            continue
    raise IntegrityError(f"Não foi possível sincronizar {referencia_tipo}:{referencia_id}")


def _descricao_presenca(presenca, alvo):
    if presenca.presenca_confirmada and presenca.checkin_realizado:
        return "Aula completa (check-in + presença)"
    if presenca.presenca_confirmada:
        return "Presença confirmada"
    return "Check-in sem aula confirmada"


def sincronizar_presenca(presenca, hoje=None):
    if getattr(presenca.usuario, "tipo", None) != "aluno":
        return None
    alvo = pontos_alvo_presenca(presenca, hoje=hoje)
    return _sincronizar_fonte(
        referencia_tipo="presenca",
        referencia_id=presenca.pk,
        aluno_id=presenca.usuario_id,
        alvo=alvo,
        data_ref=presenca.data,
        descricao=_descricao_presenca(presenca, alvo),
        tipo=LancamentoPontuacao.TIPO_AULA,
        presenca=presenca,
    )


def sincronizar_mensalidade(mensalidade):
    if getattr(mensalidade.aluno, "tipo", None) != "aluno":
        return None
    alvo = pontos_alvo_mensalidade(mensalidade)
    descricao = (
        "Mensalidade paga em dia"
        if alvo == PONTOS_MENSALIDADE_EM_DIA
        else "Mensalidade paga dentro da tolerância"
    )
    return _sincronizar_fonte(
        referencia_tipo="mensalidade",
        referencia_id=mensalidade.pk,
        aluno_id=mensalidade.aluno_id,
        alvo=alvo,
        data_ref=mensalidade.data_vencimento,
        descricao=descricao,
        tipo=LancamentoPontuacao.TIPO_MENSALIDADE,
        mensalidade=mensalidade,
    )


def estornar_fonte(referencia_tipo, referencia_id, aluno_id, data_ref, descricao):
    """Zera os pontos de uma fonte excluída (presença/mensalidade)."""
    return _sincronizar_fonte(
        referencia_tipo=referencia_tipo,
        referencia_id=referencia_id,
        aluno_id=aluno_id,
        alvo=0,
        data_ref=data_ref,
        descricao=descricao,
        tipo=LancamentoPontuacao.TIPO_ESTORNO,
    )


def reconciliar_checkins(hoje=None, aluno_id=None):
    """Credita 1 pt dos check-ins de dias já fechados sem confirmação.

    Idempotente; chamado na leitura dos rankings/extrato (preguiçoso) e pelo
    comando ``reconciliar_pontuacao``. Retorna quantos lançamentos criou.
    """
    hoje = hoje or timezone.localdate()
    qs = Presenca.objects.filter(
        data__year=ano_temporada(),
        data__lt=hoje,
        checkin_realizado=True,
        presenca_confirmada=False,
        usuario__tipo="aluno",
    ).select_related("usuario")
    if aluno_id:
        qs = qs.filter(usuario_id=aluno_id)
    criados = 0
    for presenca in qs.iterator():
        if sincronizar_presenca(presenca, hoje=hoje) is not None:
            criados += 1
    return criados


# ---------------------------------------------------------------------------
# Bônus anual de mensalidades em dia (provisório durante o ano)
# ---------------------------------------------------------------------------

def bonus_anual(aluno_id, hoje=None):
    """Bônus anual proporcional: 5/mensalidade, teto 60, mínimo 3.

    Só vale se TODAS as mensalidades do ano foram pagas em dia (tolerância
    de 5 dias). Durante o ano é provisório: entra no total anual quando o
    aluno já tem 3+ pagas em dia e nenhuma atrasada; se atrasar, perde.
    """
    hoje = hoje or timezone.localdate()
    ano = ano_temporada()
    mensalidades = list(
        Mensalidade.objects.filter(aluno_id=aluno_id, data_vencimento__year=ano)
        .order_by("data_vencimento")
    )
    pagas_em_dia = 0
    perdeu = False
    for m in mensalidades:
        limite = m.data_vencimento + timedelta(days=TOLERANCIA_DIAS)
        if m.status == "pago":
            pago_em = (
                timezone.localtime(m.data_pagamento).date()
                if m.data_pagamento
                else m.data_vencimento
            )
            if pago_em <= limite:
                pagas_em_dia += 1
            else:
                perdeu = True
        elif hoje > limite:
            perdeu = True

    provisorio = min(BONUS_TETO, BONUS_POR_MENSALIDADE * pagas_em_dia)
    ano_fechado = hoje > date(ano, 12, 31)
    if perdeu:
        status, incluidos = "perdido", 0
    elif pagas_em_dia >= BONUS_MINIMO_MENSALIDADES:
        incluidos = provisorio
        status = "confirmado" if ano_fechado else "provisorio"
    else:
        incluidos = 0
        status = "sem_minimo" if ano_fechado else "aguardando_minimo"
    return {
        "pontos": incluidos,
        "pontos_provisorios": 0 if perdeu else provisorio,
        "status": status,
        "mensalidades_pagas_em_dia": pagas_em_dia,
        "total_mensalidades": len(mensalidades),
        "minimo_mensalidades": BONUS_MINIMO_MENSALIDADES,
        "teto": BONUS_TETO,
    }


# ---------------------------------------------------------------------------
# Rankings
# ---------------------------------------------------------------------------

def _meses_do_escopo(escopo):
    if escopo == "turno1":
        return range(1, 7)
    if escopo == "turno2":
        return range(7, 13)
    return range(1, 13)


def ranking(escopo, hoje=None, completo=False):
    """Ranking ordenado com desempates. ``escopo``: turno1, turno2 ou anual."""
    if escopo not in ("turno1", "turno2", "anual"):
        raise ValueError(f"Escopo inválido: {escopo}")
    ano = ano_temporada()
    alunos = list(Usuario.objects.filter(tipo="aluno", ativo=True))
    aluno_ids = [a.id for a in alunos]

    lancamentos = LancamentoPontuacao.objects.filter(
        temporada_ano=ano, aluno_id__in=aluno_ids
    )
    if escopo in ("turno1", "turno2"):
        lancamentos = lancamentos.filter(
            escopo=LancamentoPontuacao.ESCOPO_TURNO, turno=int(escopo[-1])
        )
    pontos = {
        row["aluno_id"]: row["total"] or 0
        for row in lancamentos.values("aluno_id").annotate(total=Sum("pontos"))
    }
    # Momento em que atingiu a pontuação atual: último crédito positivo.
    atingiu = {}
    for lanc in lancamentos.filter(pontos__gt=0).order_by("criado_em", "id"):
        atingiu[lanc.aluno_id] = lanc.criado_em

    meses = list(_meses_do_escopo(escopo))
    presencas = Presenca.objects.filter(
        usuario_id__in=aluno_ids, data__year=ano, data__month__in=meses
    )
    stats_presenca = {
        row["usuario_id"]: row
        for row in presencas.values("usuario_id").annotate(
            confirmadas=Count("id", filter=Q(presenca_confirmada=True)),
            checkins_confirmados=Count(
                "id", filter=Q(presenca_confirmada=True, checkin_realizado=True)
            ),
            faltas=Count("id", filter=Q(ausencia_registrada=True)),
        )
    }
    mensalidades_em_dia = {}
    for m in Mensalidade.objects.filter(
        aluno_id__in=aluno_ids,
        data_vencimento__year=ano,
        data_vencimento__month__in=meses,
        status="pago",
    ):
        pago_em = (
            timezone.localtime(m.data_pagamento).date()
            if m.data_pagamento
            else m.data_vencimento
        )
        if pago_em <= m.data_vencimento:
            mensalidades_em_dia[m.aluno_id] = mensalidades_em_dia.get(m.aluno_id, 0) + 1

    itens = []
    for aluno in alunos:
        total = pontos.get(aluno.id, 0)
        bonus = None
        if escopo == "anual":
            bonus = bonus_anual(aluno.id, hoje=hoje)
            total += bonus["pontos"]
        st = stats_presenca.get(aluno.id, {})
        itens.append(
            {
                "aluno_id": aluno.id,
                "nome": nome_exibicao(aluno, completo=completo),
                "pontos": total,
                "bonus_anual": bonus,
                "presencas_confirmadas": st.get("confirmadas", 0),
                "checkins_confirmados": st.get("checkins_confirmados", 0),
                "mensalidades_ate_vencimento": mensalidades_em_dia.get(aluno.id, 0),
                "faltas": st.get("faltas", 0),
                "_atingiu_em": atingiu.get(aluno.id),
            }
        )

    def chave(item):
        atingiu_em = item["_atingiu_em"]
        return (
            -item["pontos"],
            -item["presencas_confirmadas"],
            -item["checkins_confirmados"],
            -item["mensalidades_ate_vencimento"],
            item["faltas"],
            atingiu_em.timestamp() if atingiu_em else float("inf"),
            item["aluno_id"],
        )

    itens.sort(key=chave)
    for posicao, item in enumerate(itens, start=1):
        item["posicao"] = posicao
        item.pop("_atingiu_em", None)
    return itens


def top_ranking(escopo, limite=5, hoje=None, completo=False):
    """Top N apenas com pontuação positiva (pódio/top 5 de verdade)."""
    return [i for i in ranking(escopo, hoje=hoje, completo=completo) if i["pontos"] > 0][:limite]


def posicao_no_ranking(aluno_id, escopo, hoje=None):
    for item in ranking(escopo, hoje=hoje):
        if item["aluno_id"] == aluno_id:
            return item
    return None


def _lancamento_payload(lanc):
    return {
        "id": lanc.id,
        "tipo": lanc.tipo,
        "tipo_display": lanc.get_tipo_display(),
        "escopo": lanc.escopo,
        "turno": lanc.turno,
        "pontos": lanc.pontos,
        "descricao": lanc.descricao,
        "motivo": lanc.motivo,
        "data_referencia": lanc.data_referencia.isoformat(),
        "criado_em": lanc.criado_em.isoformat(),
    }


def extrato(aluno_id, limite=100):
    lancamentos = LancamentoPontuacao.objects.filter(
        aluno_id=aluno_id, temporada_ano=ano_temporada()
    )[:limite]
    return [_lancamento_payload(lanc) for lanc in lancamentos]


EXTRATO_POR_PAGINA = 10


def extrato_paginado(aluno_id, pagina=1, por_pagina=EXTRATO_POR_PAGINA):
    """Extrato do aluno paginado no backend (10 linhas por página).

    Antes a API devolvia no máximo 100 lançamentos e truncava o resto do
    ano em silêncio; agora devolve a página pedida + total/total de páginas.
    Página fora do intervalo é ajustada para a última válida.
    """
    qs = LancamentoPontuacao.objects.filter(
        aluno_id=aluno_id, temporada_ano=ano_temporada()
    )
    total = qs.count()
    total_paginas = max(1, -(-total // por_pagina))
    try:
        pagina = int(pagina)
    except (TypeError, ValueError):
        pagina = 1
    pagina = min(max(1, pagina), total_paginas)
    inicio = (pagina - 1) * por_pagina
    return {
        "itens": [_lancamento_payload(lanc) for lanc in qs[inicio : inicio + por_pagina]],
        "pagina": pagina,
        "por_pagina": por_pagina,
        "total": total,
        "total_paginas": total_paginas,
    }


# ---------------------------------------------------------------------------
# Lançamentos do gerente: torneio e ajuste manual
# ---------------------------------------------------------------------------

def _slug(texto):
    normalizado = unicodedata.normalize("NFKD", texto or "")
    ascii_txt = normalizado.encode("ascii", "ignore").decode("ascii").lower()
    return re.sub(r"[^a-z0-9]+", "-", ascii_txt).strip("-")[:80]


def _chave_base_torneio(*, aluno, data_torneio, nome, evento):
    if evento is not None:
        return f"torneio:evento:{evento.id}:{aluno.id}"
    return f"torneio:{aluno.id}:{data_torneio.isoformat()}:{_slug(nome)}"


def _creditos_torneio(aluno, chave_base):
    """Créditos de torneio deste aluno neste evento (chave original e relançamentos)."""
    return LancamentoPontuacao.objects.filter(
        aluno=aluno,
        tipo=LancamentoPontuacao.TIPO_TORNEIO,
    ).filter(
        Q(chave_idempotencia=chave_base)
        | Q(chave_idempotencia__startswith=f"{chave_base}:")
    ).order_by("id")


def _ids_estornados(credito_ids):
    if not credito_ids:
        return set()
    return set(
        LancamentoPontuacao.objects.filter(
            tipo=LancamentoPontuacao.TIPO_ESTORNO,
            referencia_tipo="estorno",
            referencia_id__in=credito_ids,
        ).values_list("referencia_id", flat=True)
    )


def _saldo_torneio(creditos):
    credito_ids = [c.id for c in creditos]
    if not credito_ids:
        return 0
    total_creditos = sum(c.pontos for c in creditos)
    total_estornos = (
        LancamentoPontuacao.objects.filter(
            tipo=LancamentoPontuacao.TIPO_ESTORNO,
            referencia_tipo="estorno",
            referencia_id__in=credito_ids,
        ).aggregate(total=Sum("pontos"))["total"]
        or 0
    )
    return total_creditos + total_estornos


def lancar_torneio(*, gerente, aluno, nome=None, data_torneio=None, colocacao=0, evento=None):
    """Participação 30 + bônus de pódio; só pódio anual.

    Idempotente enquanto o saldo ativo já for o da colocação pedida.
    Mudança de colocação estorna o crédito vigente e lança o novo valor.
    Depois de um estorno, um novo lançamento volta a creditar o aluno.
    O livro-razão permanece append-only: nada é editado nem apagado.
    """
    if evento is not None:
        nome = evento.nome
        data_torneio = evento.data
    if data_torneio is None or data_torneio.year != ano_temporada():
        raise ValueError("A data do torneio precisa estar na temporada atual.")
    if colocacao not in (0, 1, 2, 3):
        raise ValueError("Colocação deve ser 0 (sem pódio), 1, 2 ou 3.")
    nome = (nome or "").strip()
    if not nome:
        raise ValueError("Informe o nome do torneio.")
    pontos = PONTOS_TORNEIO_PARTICIPACAO + PONTOS_TORNEIO_PODIO.get(colocacao, 0)
    descricao = f"Torneio {nome} — participação"
    if colocacao:
        descricao += f" + {colocacao}º lugar"
    chave_base = _chave_base_torneio(
        aluno=aluno, data_torneio=data_torneio, nome=nome, evento=evento
    )

    for _ in range(3):
        try:
            with transaction.atomic():
                creditos = list(_creditos_torneio(aluno, chave_base).select_for_update())
                saldo = _saldo_torneio(creditos)
                if saldo == pontos:
                    atuais = [
                        c for c in creditos if c.id not in _ids_estornados([c.id for c in creditos])
                    ]
                    vigente = atuais[-1] if atuais else creditos[-1]
                    return vigente, False

                estornados = _ids_estornados([c.id for c in creditos])
                for credito in creditos:
                    if credito.id not in estornados:
                        estornar_lancamento(
                            gerente=gerente,
                            lancamento=credito,
                            motivo="Correção de colocação do torneio"
                            if saldo
                            else "Relançamento após estorno",
                        )

                seq = len(creditos)
                chave = chave_base if seq == 0 else f"{chave_base}:n{seq}"
                lancamento = LancamentoPontuacao.objects.create(
                    aluno=aluno,
                    temporada_ano=ano_temporada(),
                    escopo=LancamentoPontuacao.ESCOPO_ANUAL,
                    turno=None,
                    tipo=LancamentoPontuacao.TIPO_TORNEIO,
                    pontos=pontos,
                    data_referencia=data_torneio,
                    descricao=descricao,
                    referencia_tipo="torneio",
                    referencia_id=evento.id if evento is not None else None,
                    chave_idempotencia=chave,
                    autor=gerente,
                )
                return lancamento, True
        except IntegrityError:
            continue
    raise IntegrityError(f"Não foi possível lançar o torneio {chave_base}")


def ajuste_manual(*, gerente, aluno, pontos, escopo, turno, motivo, data_ref=None):
    motivo = (motivo or "").strip()
    if not motivo:
        raise ValueError("Ajuste manual exige motivo.")
    if not pontos:
        raise ValueError("Ajuste manual precisa de pontos diferentes de zero.")
    if escopo == LancamentoPontuacao.ESCOPO_TURNO and turno not in (1, 2):
        raise ValueError("Informe o turno (1 ou 2) do ajuste.")
    if escopo == LancamentoPontuacao.ESCOPO_ANUAL:
        turno = None
    data_ref = data_ref or timezone.localdate()
    if data_ref.year != ano_temporada():
        # Ajuste fora da temporada entra com referência no ano da temporada
        # para não creditar fato retroativo de outra temporada.
        data_ref = date(ano_temporada(), 1, 1) if data_ref.year < ano_temporada() else date(
            ano_temporada(), 12, 31
        )
    return LancamentoPontuacao.objects.create(
        aluno=aluno,
        temporada_ano=ano_temporada(),
        escopo=escopo,
        turno=turno,
        tipo=LancamentoPontuacao.TIPO_AJUSTE,
        pontos=pontos,
        data_referencia=data_ref,
        descricao="Ajuste manual do gerente",
        motivo=motivo,
        referencia_tipo="ajuste",
        chave_idempotencia=f"ajuste:{uuid.uuid4().hex}",
        autor=gerente,
    )


def estornar_lancamento(*, gerente, lancamento, motivo=""):
    """Estorna um lançamento de torneio/ajuste com lançamento contrário."""
    if lancamento.tipo not in (
        LancamentoPontuacao.TIPO_TORNEIO,
        LancamentoPontuacao.TIPO_AJUSTE,
    ):
        raise ValueError("Só lançamentos de torneio ou ajuste podem ser estornados aqui.")
    estorno, criado = LancamentoPontuacao.objects.get_or_create(
        chave_idempotencia=f"estorno:{lancamento.id}",
        defaults={
            "aluno_id": lancamento.aluno_id,
            "temporada_ano": lancamento.temporada_ano,
            "escopo": lancamento.escopo,
            "turno": lancamento.turno,
            "tipo": LancamentoPontuacao.TIPO_ESTORNO,
            "pontos": -lancamento.pontos,
            "data_referencia": lancamento.data_referencia,
            "descricao": f"Estorno: {lancamento.descricao}",
            "motivo": (motivo or "").strip(),
            "referencia_tipo": "estorno",
            "referencia_id": lancamento.id,
            "autor": gerente,
        },
    )
    return estorno, criado
