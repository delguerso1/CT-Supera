"""API da pontuação do Desafio CT Supera.

- Aluno: só os próprios dados/extrato + top 5 do turno e pódio anual
  resumidos (nome seguro).
- Gerente: rankings completos, lançamento de torneio, ajuste manual
  auditado e textos de prêmio.
- Professor: não altera pontos (só vê o resumo público, se pedir).
"""
from datetime import date

from django.shortcuts import get_object_or_404
from rest_framework import status
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.permissions import AllowAny
from rest_framework.views import APIView

from usuarios.models import Usuario
from usuarios.permissions import IsGerente

from . import services
from .models import LancamentoPontuacao

REGRAS_RESUMO = [
    "Aula completa (check-in + presença confirmada): 7 pontos (5 + 2).",
    "Presença sem check-in: 2 pontos. Check-in sem aula confirmada: 1 ponto.",
    "Mensalidade até o vencimento: 20 pontos; até 5 dias após: 10; depois: 0.",
    "1º turno (jan–jun) e 2º turno (jul–dez): top 5 geral de cada turno ganha prêmio; a pontuação não zera e o ranking do 2º turno conta só pontos do 2º turno.",
    "Pódio anual: soma dos turnos + torneios (participação 30; pódio +10/+20/+30) + bônus de mensalidades em dia (5 por mensalidade, teto 60, só se todas em dia).",
]


def _config_payload():
    temporada = services.get_temporada()
    return {
        "ano": temporada.ano,
        "nome": temporada.nome,
        "premio_turno": temporada.premio_turno,
        "premio_anual": temporada.premio_anual,
    }


def _parse_data(valor):
    if not valor:
        return None
    try:
        return date.fromisoformat(str(valor)[:10])
    except ValueError:
        return None


class MeuDesafioAPIView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        if getattr(request.user, "tipo", None) != "aluno":
            return Response(
                {"error": "Área do aluno. Gerente usa a seção de pontuação."},
                status=status.HTTP_403_FORBIDDEN,
            )
        services.reconciliar_checkins()
        aluno = request.user
        turno = services.turno_atual()
        meu_turno = services.posicao_no_ranking(aluno.id, f"turno{turno}")
        meu_anual = services.posicao_no_ranking(aluno.id, "anual")
        return Response(
            {
                "competicao": _config_payload(),
                "turno_atual": turno,
                "meus_pontos_turno": meu_turno["pontos"] if meu_turno else 0,
                "minha_posicao_turno": meu_turno["posicao"] if meu_turno else None,
                "meus_pontos_anual": meu_anual["pontos"] if meu_anual else 0,
                "minha_posicao_anual": meu_anual["posicao"] if meu_anual else None,
                "bonus_anual": services.bonus_anual(aluno.id),
                "top5_turno": services.top_ranking(f"turno{turno}", limite=5),
                "podio_anual": services.top_ranking("anual", limite=3),
                "extrato": services.extrato_paginado(
                    aluno.id, pagina=request.query_params.get("extrato_pagina", 1)
                ),
                "regras": REGRAS_RESUMO,
            }
        )


class RankingAPIView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        escopo = request.query_params.get("escopo", "turno1")
        if escopo not in ("turno1", "turno2", "anual"):
            return Response(
                {"error": "Escopo deve ser turno1, turno2 ou anual."},
                status=status.HTTP_400_BAD_REQUEST,
            )
        completo = request.query_params.get("completo") in ("1", "true")
        if completo and getattr(request.user, "tipo", None) != "gerente":
            return Response(
                {"error": "Ranking completo é só do gerente."},
                status=status.HTTP_403_FORBIDDEN,
            )
        services.reconciliar_checkins()
        if completo:
            itens = services.ranking(escopo, completo=True)
        else:
            itens = services.top_ranking(escopo, limite=3 if escopo == "anual" else 5)
        return Response({"escopo": escopo, "ranking": itens})


class GerentePontuacaoAPIView(APIView):
    permission_classes = [IsAuthenticated, IsGerente]

    def get(self, request):
        services.reconciliar_checkins()
        alunos = Usuario.objects.filter(tipo="aluno", ativo=True).order_by(
            "first_name", "last_name"
        )
        recentes = LancamentoPontuacao.objects.filter(
            temporada_ano=services.ano_temporada(),
            tipo__in=[
                LancamentoPontuacao.TIPO_TORNEIO,
                LancamentoPontuacao.TIPO_AJUSTE,
                LancamentoPontuacao.TIPO_ESTORNO,
            ],
        ).select_related("aluno", "autor")[:50]
        return Response(
            {
                "competicao": _config_payload(),
                "ranking_turno1": services.ranking("turno1", completo=True),
                "ranking_turno2": services.ranking("turno2", completo=True),
                "ranking_anual": services.ranking("anual", completo=True),
                "alunos": [
                    {"id": a.id, "nome": services.nome_exibicao(a, completo=True)}
                    for a in alunos
                ],
                "lancamentos_recentes": [
                    {
                        "id": lanc.id,
                        "aluno_id": lanc.aluno_id,
                        "aluno_nome": services.nome_exibicao(lanc.aluno, completo=True),
                        "tipo": lanc.tipo,
                        "pontos": lanc.pontos,
                        "descricao": lanc.descricao,
                        "motivo": lanc.motivo,
                        "data_referencia": lanc.data_referencia.isoformat(),
                        "autor_nome": (
                            services.nome_exibicao(lanc.autor, completo=True)
                            if lanc.autor
                            else "Sistema"
                        ),
                    }
                    for lanc in recentes
                ],
                "eventos": _eventos_payload(services.ano_temporada()),
                "regras": REGRAS_RESUMO,
            }
        )


def _eventos_payload(ano):
    from torneios.models import EventoTorneio

    return [
        {
            "id": e.id,
            "nome": e.nome,
            "data": e.data.isoformat(),
            "descricao": e.descricao,
            "status": e.status,
            "status_display": e.get_status_display(),
        }
        for e in EventoTorneio.objects.filter(data__year=ano).exclude(status="cancelado")
    ]


class PublicoDesafioAPIView(APIView):
    """Visão pública do Desafio por ano (aba de torneios): rankings resumidos
    com nome seguro, regras e próximos torneios anunciados."""

    permission_classes = [AllowAny]

    def get(self, request):
        try:
            ano = int(request.query_params.get("ano") or services.ano_temporada())
        except (TypeError, ValueError):
            return Response(
                {"error": "Ano inválido."}, status=status.HTTP_400_BAD_REQUEST
            )
        temporada = services.get_temporada()
        eh_temporada = ano == temporada.ano
        if eh_temporada:
            services.reconciliar_checkins()
        turno = services.turno_atual()
        return Response(
            {
                "ano": ano,
                "competicao": {
                    "ano": ano,
                    "nome": temporada.nome if eh_temporada else f"Desafio CT Supera {ano}",
                    "premio_turno": temporada.premio_turno if eh_temporada else "",
                    "premio_anual": temporada.premio_anual if eh_temporada else "",
                },
                "turno_atual": turno if eh_temporada else None,
                "top5_turno": (
                    services.top_ranking(f"turno{turno}", limite=5) if eh_temporada else []
                ),
                "podio_anual": services.top_ranking("anual", limite=3) if eh_temporada else [],
                "eventos": _eventos_payload(ano),
                "regras": REGRAS_RESUMO,
            }
        )


class GerenteTorneioAPIView(APIView):
    permission_classes = [IsAuthenticated, IsGerente]

    def post(self, request):
        aluno = get_object_or_404(
            Usuario, id=request.data.get("aluno_id"), tipo="aluno"
        )
        evento = None
        if request.data.get("evento_id"):
            from torneios.models import EventoTorneio

            evento = get_object_or_404(EventoTorneio, id=request.data.get("evento_id"))
        data_torneio = _parse_data(request.data.get("data")) or (
            evento.data if evento else None
        )
        if data_torneio is None:
            return Response(
                {"error": "Informe a data do torneio (AAAA-MM-DD)."},
                status=status.HTTP_400_BAD_REQUEST,
            )
        try:
            colocacao = int(request.data.get("colocacao") or 0)
        except (TypeError, ValueError):
            return Response(
                {"error": "Colocação inválida."}, status=status.HTTP_400_BAD_REQUEST
            )
        try:
            lancamento, criado = services.lancar_torneio(
                gerente=request.user,
                aluno=aluno,
                nome=request.data.get("nome", ""),
                data_torneio=data_torneio,
                colocacao=colocacao,
                evento=evento,
            )
        except ValueError as exc:
            return Response({"error": str(exc)}, status=status.HTTP_400_BAD_REQUEST)
        return Response(
            {
                "id": lancamento.id,
                "pontos": lancamento.pontos,
                "descricao": lancamento.descricao,
                "duplicado": not criado,
            },
            status=status.HTTP_201_CREATED if criado else status.HTTP_200_OK,
        )

    def delete(self, request, lancamento_id):
        lancamento = get_object_or_404(LancamentoPontuacao, id=lancamento_id)
        try:
            estorno, criado = services.estornar_lancamento(
                gerente=request.user,
                lancamento=lancamento,
                motivo=request.data.get("motivo", "") if request.data else "",
            )
        except ValueError as exc:
            return Response({"error": str(exc)}, status=status.HTTP_400_BAD_REQUEST)
        return Response(
            {"id": estorno.id, "pontos": estorno.pontos, "duplicado": not criado}
        )


class GerenteAjusteAPIView(APIView):
    permission_classes = [IsAuthenticated, IsGerente]

    def post(self, request):
        aluno = get_object_or_404(
            Usuario, id=request.data.get("aluno_id"), tipo="aluno"
        )
        try:
            pontos = int(request.data.get("pontos"))
        except (TypeError, ValueError):
            return Response(
                {"error": "Informe os pontos do ajuste."},
                status=status.HTTP_400_BAD_REQUEST,
            )
        turno_raw = request.data.get("turno")
        try:
            turno = int(turno_raw) if turno_raw not in (None, "") else None
        except (TypeError, ValueError):
            turno = None
        try:
            lancamento = services.ajuste_manual(
                gerente=request.user,
                aluno=aluno,
                pontos=pontos,
                escopo=request.data.get("escopo", "turno"),
                turno=turno,
                motivo=request.data.get("motivo", ""),
                data_ref=_parse_data(request.data.get("data")),
            )
        except ValueError as exc:
            return Response({"error": str(exc)}, status=status.HTTP_400_BAD_REQUEST)
        return Response(
            {"id": lancamento.id, "pontos": lancamento.pontos},
            status=status.HTTP_201_CREATED,
        )


class GerenteConfigAPIView(APIView):
    permission_classes = [IsAuthenticated, IsGerente]

    def put(self, request):
        temporada = services.get_temporada()
        if "nome" in request.data and str(request.data["nome"]).strip():
            temporada.nome = str(request.data["nome"]).strip()[:120]
        if "premio_turno" in request.data:
            temporada.premio_turno = str(request.data["premio_turno"] or "").strip()[:255]
        if "premio_anual" in request.data:
            temporada.premio_anual = str(request.data["premio_anual"] or "").strip()[:255]
        temporada.atualizado_por = request.user
        temporada.save()
        return Response(_config_payload())
