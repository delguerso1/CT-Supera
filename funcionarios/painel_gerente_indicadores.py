"""Indicadores do painel do gerente: Receita Mensal, Ocupação e Precisa de atenção.

Endpoint único de agregação (somente leitura, somente gerente) que alimenta os
três painéis novos do dashboard do gerente. Usa apenas dados que já existem no
sistema — sem migração de banco e sem mudança de regra de negócio:

- Receita Mensal: mensalidades pagas somando ``valor_pago`` (ou ``valor`` quando
  ``valor_pago`` é nulo) pelo mês de ``data_pagamento``; baixas sem
  ``data_pagamento`` usam o mês do vencimento, mesma regra de fallback já usada
  em ``PainelGerenteAPIView`` para contar mensalidades pagas do mês.
- Ocupação das turmas: ``Turma.capacidade_maxima`` x alunos ativos vinculados
  (``ativo=True``, mesmo critério do ``TurmaSerializer``). Capacidade 0 significa
  "capacidade não definida": sem percentual e sem vagas calculadas. Turmas sem
  nenhum aluno ativo ficam escondidas da lista (pedido do Renato em 2026-12-18).
- Precisa de atenção: contadores que já existiam espalhados (mensalidades
  atrasadas, pré-cadastros pendentes, PAR-Q/contrato pendente, turmas cheias).
"""
from datetime import date, datetime, time
from decimal import Decimal

from django.db.models import Count, Q
from django.utils import timezone
from rest_framework.response import Response
from rest_framework.views import APIView

from financeiro.models import Mensalidade
from turmas.models import Turma
from usuarios.models import PreCadastro, Usuario
from usuarios.permissions import IsGerente

MESES_PT = (
    "janeiro", "fevereiro", "março", "abril", "maio", "junho",
    "julho", "agosto", "setembro", "outubro", "novembro", "dezembro",
)
MESES_PT_CURTO = (
    "jan", "fev", "mar", "abr", "mai", "jun",
    "jul", "ago", "set", "out", "nov", "dez",
)


def _ultimos_meses(hoje, quantidade=6):
    """Lista [(ano, mes), ...] dos últimos ``quantidade`` meses, incluindo o atual."""
    meses = []
    ano, mes = hoje.year, hoje.month
    for _ in range(quantidade):
        meses.append((ano, mes))
        mes -= 1
        if mes == 0:
            mes = 12
            ano -= 1
    meses.reverse()
    return meses


def _receita_mensal(hoje):
    meses = _ultimos_meses(hoje, 6)
    ano_inicio, mes_inicio = meses[0]
    inicio_data = date(ano_inicio, mes_inicio, 1)
    inicio_dt = timezone.make_aware(datetime.combine(inicio_data, time.min))

    # Pagas atribuídas à janela: pelo pagamento quando ele existe; sem
    # data_pagamento (baixa manual antiga), pelo vencimento.
    pagas = Mensalidade.objects.filter(status="pago").filter(
        Q(data_pagamento__gte=inicio_dt)
        | Q(data_pagamento__isnull=True, data_vencimento__gte=inicio_data)
    ).values("data_pagamento", "data_vencimento", "valor", "valor_pago")

    totais = {chave: Decimal("0") for chave in meses}
    quantidades = {chave: 0 for chave in meses}
    for mensalidade in pagas:
        if mensalidade["data_pagamento"]:
            referencia = timezone.localtime(mensalidade["data_pagamento"]).date()
        else:
            referencia = mensalidade["data_vencimento"]
        chave = (referencia.year, referencia.month)
        if chave not in totais:
            # Pagamento/vencimento fora da janela (ex.: mês futuro): ignora.
            continue
        valor = mensalidade["valor_pago"]
        if valor is None:
            valor = mensalidade["valor"] or Decimal("0")
        totais[chave] += valor
        quantidades[chave] += 1

    receita = [
        {
            "ano": ano,
            "mes": mes,
            "rotulo": f"{MESES_PT_CURTO[mes - 1]}/{str(ano)[-2:]}",
            "rotulo_longo": f"{MESES_PT[mes - 1]} de {ano}",
            "total": float(totais[(ano, mes)]),
            "quantidade": quantidades[(ano, mes)],
        }
        for ano, mes in meses
    ]
    return receita


def _ocupacao_turmas():
    turmas = (
        Turma.objects.filter(ativo=True)
        .select_related("ct")
        .prefetch_related("dias_semana")
        .annotate(
            alunos_ativos_count=Count(
                "alunos", filter=Q(alunos__ativo=True), distinct=True
            )
        )
        # Turma sem aluno ativo não aparece na ocupação. Turma cheia tem
        # alunos >= capacidade > 0, então o contador de turmas cheias do
        # "Precisa de atenção" não muda.
        .filter(alunos_ativos_count__gt=0)
        .order_by("ct__nome", "horario", "id")
    )
    ocupacao = []
    for turma in turmas:
        capacidade = turma.capacidade_maxima or 0
        alunos_ativos = turma.alunos_ativos_count
        definida = capacidade > 0
        ocupacao.append(
            {
                "id": turma.id,
                "ct_nome": turma.ct.nome if turma.ct else "",
                "dias_semana": [dia.nome for dia in turma.dias_semana.all()],
                "horario": turma.horario.strftime("%H:%M") if turma.horario else "",
                "capacidade_maxima": capacidade,
                "capacidade_definida": definida,
                "alunos_ativos": alunos_ativos,
                "vagas_disponiveis": (
                    max(0, capacidade - alunos_ativos) if definida else None
                ),
                "percentual_ocupacao": (
                    round(alunos_ativos * 100 / capacidade) if definida else None
                ),
                "cheia": bool(definida and alunos_ativos >= capacidade),
            }
        )
    return ocupacao


def _precisa_atencao(hoje, ocupacao):
    mensalidades_atrasadas = (
        Mensalidade.objects.exclude(status="pago")
        .filter(data_vencimento__lt=hoje)
        .count()
    )
    # Mesmo critério do PainelGerente: ex-alunos têm aba própria.
    precadastros_pendentes = (
        PreCadastro.objects.filter(status="pendente")
        .exclude(origem="ex_aluno")
        .count()
    )
    # Mesma base do contador de PAR-Q do PainelGerente: aluno ativo e com conta liberada.
    alunos_ativos = Usuario.objects.filter(tipo="aluno", ativo=True, is_active=True)
    parq_pendente = alunos_ativos.filter(parq_completed=False).count()
    contrato_pendente = alunos_ativos.filter(contrato_aceito=False).count()
    parq_ou_contrato_pendente = alunos_ativos.filter(
        Q(parq_completed=False) | Q(contrato_aceito=False)
    ).count()
    turmas_cheias = sum(1 for turma in ocupacao if turma["cheia"])

    return {
        "mensalidades_atrasadas": mensalidades_atrasadas,
        "precadastros_pendentes": precadastros_pendentes,
        "parq_pendente": parq_pendente,
        "contrato_pendente": contrato_pendente,
        "parq_ou_contrato_pendente": parq_ou_contrato_pendente,
        "turmas_cheias": turmas_cheias,
    }


class PainelGerenteIndicadoresAPIView(APIView):
    """Receita Mensal (6 meses), ocupação das turmas e "Precisa de atenção".

    Somente gerente: os dados incluem receita e pendências de alunos.
    """

    permission_classes = [IsGerente]

    def get(self, request):
        hoje = timezone.localdate()
        receita = _receita_mensal(hoje)
        ocupacao = _ocupacao_turmas()
        return Response(
            {
                "receita_mensal": receita,
                "receita_total_6_meses": float(
                    sum(Decimal(str(mes["total"])) for mes in receita)
                ),
                "ocupacao_turmas": ocupacao,
                "precisa_atencao": _precisa_atencao(hoje, ocupacao),
            }
        )
