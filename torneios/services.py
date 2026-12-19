"""Regras de inscrição e pagamento dos torneios organizados pelo gerente."""
from __future__ import annotations

import logging
import secrets
from datetime import date, timedelta
from decimal import Decimal, InvalidOperation

from django.conf import settings
from django.db import transaction
from django.utils import timezone

from financeiro.pix_utils import gerar_qr_pix_png_bytes, normalizar_codigo_pix

from .models import EventoTorneio, InscricaoDupla

logger = logging.getLogger(__name__)


def _hoje():
    return timezone.localdate()


def serializar_evento(evento, *, incluir_regras=True):
    dados = {
        "id": evento.id,
        "nome": evento.nome,
        "data": evento.data.isoformat(),
        "ano": evento.data.year,
        "prazo_inscricao": evento.prazo_inscricao.isoformat() if evento.prazo_inscricao else None,
        "valor_inscricao": str(evento.valor_inscricao),
        "publico": evento.publico,
        "publico_display": evento.get_publico_display(),
        "descricao": evento.descricao,
        "status": evento.status,
        "status_display": evento.get_status_display(),
        "inscricoes_abertas": inscricoes_estao_abertas(evento),
    }
    if incluir_regras:
        dados["regras"] = evento.regras
    return dados


def serializar_inscricao(inscricao, *, incluir_pix=False, incluir_contato=False):
    dados = {
        "id": inscricao.id,
        "evento_id": inscricao.evento_id,
        "evento_nome": inscricao.evento.nome,
        "atleta1_nome": inscricao.atleta1_nome,
        "atleta2_nome": inscricao.atleta2_nome,
        "status": inscricao.status,
        "status_display": inscricao.get_status_display(),
        "valor": str(inscricao.valor),
        "pago_em": inscricao.pago_em.isoformat() if inscricao.pago_em else None,
        "criado_em": inscricao.criado_em.isoformat(),
        "codigo_acesso": inscricao.codigo_acesso,
    }
    if incluir_contato:
        dados.update(
            {
                "telefone": inscricao.telefone,
                "email": inscricao.email,
                "cpf": inscricao.cpf,
                "aluno_id": inscricao.aluno_id,
            }
        )
    if incluir_pix:
        dados["codigo_pix"] = inscricao.codigo_pix
        dados["pix_expira_em"] = (
            inscricao.pix_expira_em.isoformat() if inscricao.pix_expira_em else None
        )
    return dados


def inscricoes_estao_abertas(evento):
    if evento.status != "inscricoes_abertas":
        return False
    prazo = evento.prazo_inscricao or evento.data
    return _hoje() <= prazo


def parse_data(valor):
    if not valor:
        return None
    try:
        return date.fromisoformat(str(valor)[:10])
    except ValueError:
        return None


def parse_valor(valor):
    if valor in (None, ""):
        return Decimal("0.00")
    try:
        numero = Decimal(str(valor).replace(",", "."))
    except (InvalidOperation, TypeError, ValueError) as exc:
        raise ValueError("Valor da inscrição inválido.") from exc
    if numero < 0:
        raise ValueError("Valor da inscrição não pode ser negativo.")
    return numero.quantize(Decimal("0.01"))


def aplicar_dados_evento(evento, dados, *, parcial=False):
    if not parcial or "nome" in dados:
        nome = str(dados.get("nome") or "").strip()
        if not nome:
            raise ValueError("Nome do torneio é obrigatório.")
        evento.nome = nome
    if not parcial or "data" in dados:
        data_evento = parse_data(dados.get("data"))
        if data_evento is None:
            raise ValueError("Data do torneio é obrigatória.")
        evento.data = data_evento
    if "prazo_inscricao" in dados or not parcial:
        prazo = parse_data(dados.get("prazo_inscricao"))
        evento.prazo_inscricao = prazo
    if "valor_inscricao" in dados or not parcial:
        evento.valor_inscricao = parse_valor(dados.get("valor_inscricao"))
    if "publico" in dados or not parcial:
        publico = str(dados.get("publico") or evento.publico or "alunos")
        if publico not in dict(EventoTorneio.PUBLICO_CHOICES):
            raise ValueError("Público do torneio inválido.")
        evento.publico = publico
    if "regras" in dados or not parcial:
        evento.regras = str(dados.get("regras") or "").strip()
    if "descricao" in dados or not parcial:
        evento.descricao = str(dados.get("descricao") or "").strip()
    if "status" in dados or not parcial:
        status_evento = str(dados.get("status") or evento.status or "anunciado")
        if status_evento not in dict(EventoTorneio.STATUS_CHOICES):
            raise ValueError("Status inválido.")
        evento.status = status_evento
    if evento.prazo_inscricao and evento.prazo_inscricao > evento.data:
        raise ValueError("O prazo de inscrição não pode ser depois da data do torneio.")
    return evento


def _nome_aluno(aluno):
    nome = f"{aluno.first_name} {aluno.last_name}".strip()
    return nome or aluno.username


def _evento_da_inscricao(inscricao):
    if not inscricao.evento_id:
        return None
    return EventoTorneio.objects.filter(id=inscricao.evento_id).first()


def _garantir_evento_aceitavel(inscricao):
    evento = _evento_da_inscricao(inscricao)
    if evento is not None and evento.status == "cancelado":
        raise ValueError("Este torneio foi cancelado.")
    return evento


def criar_inscricao(evento, dados, *, aluno=None, origem_publica=False):
    if not inscricoes_estao_abertas(evento):
        raise ValueError("As inscrições deste torneio não estão abertas.")
    if origem_publica and evento.publico != "aberto":
        raise ValueError("Este torneio é só para alunos. Entre no painel do aluno para se inscrever.")
    if aluno is not None and getattr(aluno, "tipo", None) != "aluno":
        raise ValueError("Somente aluno pode se inscrever pelo painel.")
    if aluno is None and evento.publico != "aberto":
        raise ValueError("Este torneio é só para alunos.")

    atleta1 = str(dados.get("atleta1_nome") or "").strip()
    atleta2 = str(dados.get("atleta2_nome") or "").strip()
    if aluno is not None and not atleta1:
        atleta1 = _nome_aluno(aluno)
    if not atleta1 or not atleta2:
        raise ValueError("Informe o nome dos dois atletas da dupla.")

    telefone = "".join(ch for ch in str(dados.get("telefone") or "") if ch.isdigit())
    email = str(dados.get("email") or "").strip()
    cpf = "".join(ch for ch in str(dados.get("cpf") or "") if ch.isdigit())
    if origem_publica:
        if len(telefone) not in (10, 11):
            raise ValueError("Informe o telefone com DDD.")
        if not email:
            raise ValueError("Informe o e-mail de contato da dupla.")
        if len(cpf) != 11:
            raise ValueError("Informe o CPF do responsável pela inscrição.")

    with transaction.atomic():
        EventoTorneio.objects.select_for_update().filter(pk=evento.pk).first()
        if aluno is not None:
            ja_inscrito = InscricaoDupla.objects.filter(
                evento=evento, aluno=aluno
            ).exclude(status="cancelado")
            if ja_inscrito.exists():
                raise ValueError("Você já tem uma inscrição neste torneio.")
        if cpf:
            ja_cpf = InscricaoDupla.objects.filter(
                evento=evento, cpf=cpf
            ).exclude(status="cancelado")
            if ja_cpf.exists():
                raise ValueError("Já existe uma inscrição ativa neste torneio para este CPF.")

        valor = evento.valor_inscricao or Decimal("0.00")
        inscricao = InscricaoDupla.objects.create(
            evento=evento,
            aluno=aluno,
            atleta1_nome=atleta1,
            atleta2_nome=atleta2,
            telefone=telefone,
            email=email or (getattr(aluno, "email", "") if aluno else ""),
            cpf=cpf,
            valor=valor,
            status="pago" if valor == 0 else "pendente",
            pago_em=timezone.now() if valor == 0 else None,
            codigo_acesso=secrets.token_urlsafe(24),
        )
    return inscricao


def confirmar_pagamento(inscricao):
    if inscricao.status == "cancelado":
        raise ValueError("Inscrição cancelada.")
    _garantir_evento_aceitavel(inscricao)
    if inscricao.status != "pago":
        inscricao.status = "pago"
        inscricao.pago_em = timezone.now()
        inscricao.save(update_fields=["status", "pago_em", "atualizado_em"])
    return inscricao


def gerar_pix_inscricao(inscricao):
    if inscricao.status == "pago":
        raise ValueError("Esta inscrição já está paga.")
    if inscricao.status == "cancelado":
        raise ValueError("Inscrição cancelada.")
    _garantir_evento_aceitavel(inscricao)
    if inscricao.valor <= 0:
        return confirmar_pagamento(inscricao)

    agora = timezone.now()
    if inscricao.codigo_pix and inscricao.pix_expira_em and inscricao.pix_expira_em > agora:
        return inscricao

    if not getattr(settings, "C6_BANK_CHAVE_PIX", None):
        raise ValueError("Pagamento PIX indisponível no momento. Fale com o CT.")

    from financeiro.c6_client import c6_client
    from financeiro.pix_utils import br_code_pix_parece_valido

    descricao = f"Torneio {inscricao.evento.nome} - {inscricao.atleta1_nome}/{inscricao.atleta2_nome}"
    pix_response = c6_client.create_pix_payment(
        valor=float(inscricao.valor),
        descricao=descricao[:140],
        chave_pix=settings.C6_BANK_CHAVE_PIX,
        expiracao_segundos=1800,
    )
    txid = pix_response.get("txid") or ""
    codigo = pix_response.get("pixCopiaECola")
    if not codigo and txid:
        try:
            codigo = c6_client.get_pix_copia_cola(txid)
        except Exception:
            logger.exception("Falha ao obter PIX copia e cola da inscrição %s", inscricao.id)
    codigo = normalizar_codigo_pix(codigo) or ""
    if codigo and not br_code_pix_parece_valido(codigo):
        logger.warning("Código PIX da inscrição %s parece inválido.", inscricao.id)

    calendario = pix_response.get("calendario") or {}
    expiracao = int(calendario.get("expiracao") or 1800)
    inscricao.txid = txid
    inscricao.codigo_pix = codigo
    inscricao.pix_expira_em = agora + timedelta(seconds=expiracao)
    inscricao.save(update_fields=["txid", "codigo_pix", "pix_expira_em", "atualizado_em"])
    return inscricao


def consultar_pix_inscricao(inscricao):
    if inscricao.status == "pago" or not inscricao.txid:
        return inscricao
    evento = _evento_da_inscricao(inscricao)
    if evento is not None and evento.status == "cancelado":
        return inscricao
    try:
        from financeiro.c6_client import c6_client

        resposta = c6_client.get_pix_payment_status(inscricao.txid)
    except Exception:
        logger.exception("Falha ao consultar PIX da inscrição %s", inscricao.id)
        return inscricao
    if (resposta or {}).get("status") == "CONCLUIDA":
        confirmar_pagamento(inscricao)
        inscricao.refresh_from_db()
    return inscricao


def qr_png_inscricao(inscricao):
    codigo = normalizar_codigo_pix(inscricao.codigo_pix)
    return gerar_qr_pix_png_bytes(codigo) if codigo else None


def confirmar_inscricao_por_txid(txid):
    if not txid:
        return None
    inscricao = InscricaoDupla.objects.filter(txid=txid).exclude(status="cancelado").first()
    if not inscricao:
        return None
    return consultar_pix_inscricao(inscricao)
