"""Processamento de check-in Wellhub (webhook → Access Validate).

Dois cenários presenciais:

1. **Com reserva de slot** — o check-in é vinculado à ``WellhubBooking``
   confirmada (por ``booking_number`` ou, no evento ``checkin`` puro, pelo
   ``unique_token`` + reserva confirmada do dia) e marca
   ``checkin_validado=True``. A Wellhub envia ``checkin`` e
   ``checkin-booking-occurred`` praticamente juntos; o segundo Access
   Validate responde "Check-In already validated", o que é tratado como
   sucesso (o check-in já foi validado), nunca como erro.

2. **Sem reserva (avulso)** — cria um ``WellhubCheckinAvulso`` para o aluno
   não ficar invisível ao professor/gerente. O webhook ``checkin`` puro não
   traz slot/aula/reserva, então a turma é inferida por horário no mesmo
   centro/dia, pela regra híbrida aprovada em 2026-12-18:

   a. check-in **durante** uma aula (``início ≤ t < término``) vai para essa
      aula — prioridade máxima, resolve a sobreposição de aulas
      consecutivas (ex.: 07:45 → aula das 07:00, não a das 08:00);
   b. fora de aula em andamento, vale a **janela oficial** da Wellhub para
      aula agendada: ``[início−30min, término+30min]``, bordas inclusivas
      (ex.: 09:05 → aula 08:00–09:00; 06:30 → aula das 07:00;
      09:30 → aula das 08:00);
   c. fora de qualquer janela, ou dia sem slot no centro: avulso visível
      **sem turma** — sem "turma mais próxima" como último recurso.

Tudo idempotente: eventos duplicados ou fora de ordem não duplicam vínculo
nem avulso. O backfill (``reprocessar_evento_checkin``) reaproveita a mesma
lógica sem chamar o Access Validate de novo.
"""

from __future__ import annotations

import logging
from datetime import datetime, timedelta, timezone as dt_timezone
from typing import Optional, Tuple

from django.db import models, transaction
from django.utils import timezone
from django.utils.dateparse import parse_datetime

from wellhub.client import WellhubAPIError, WellhubClient
from wellhub.constants import SLOT_LENGTH_MINUTES
from wellhub.models import (
    CadastroWellhub,
    WellhubBooking,
    WellhubCheckinAvulso,
    WellhubGymConfig,
    WellhubSlot,
    WellhubWebhookEvent,
)
from wellhub.services.bookings import (
    NOME_PLACEHOLDER_WELLHUB,
    enrich_cadastro_identity,
    get_or_create_cadastro,
)
from wellhub.webhooks import (
    extract_booking_number,
    extract_gym_id,
    extract_gympass_id,
    extract_user_data,
    normalize_webhook_payload,
)

logger = logging.getLogger(__name__)

# Inferência híbrida de turma para check-in avulso (ver docstring do módulo):
# duração do slot Wellhub + janela oficial de check-in de aula agendada
# (30 min antes do início até 30 min após o término, bordas inclusivas).
DURACAO_AULA = timedelta(minutes=SLOT_LENGTH_MINUTES)
JANELA_INFERENCIA_ANTES = timedelta(minutes=30)
JANELA_INFERENCIA_DEPOIS_TERMINO = timedelta(minutes=30)


def _merge_validate_identity(user_data: dict, validate_response: dict) -> None:
    """Completa nome/e-mail a partir da resposta do Access Validate.

    A resposta do POST /access/v1/validate pode trazer os dados do membro que a
    reserva não trouxe. Só preenche quando o payload ainda está sem nome real.
    """
    if not isinstance(validate_response, dict):
        return
    user = {}
    results = validate_response.get("results")
    if isinstance(results, dict) and isinstance(results.get("user"), dict):
        user = results["user"]
    elif isinstance(validate_response.get("user"), dict):
        user = validate_response["user"]
    if not user:
        return

    atual = (user_data.get("first_name") or "").strip()
    if not atual or atual == NOME_PLACEHOLDER_WELLHUB:
        first = user.get("first_name") or user.get("firstName") or user.get("name") or ""
        last = user.get("last_name") or user.get("lastName") or ""
        if first and " " in str(first) and not last:
            parts = str(first).split(" ", 1)
            first, last = parts[0], parts[1]
        if first:
            user_data["first_name"] = str(first).strip()[:100]
            user_data["last_name"] = str(last).strip()[:100]

    if not (user_data.get("email") or "").strip():
        email = user.get("email")
        if email:
            user_data["email"] = str(email).strip()[:255]


def _is_already_validated(exc: WellhubAPIError) -> bool:
    """Access Validate responde 400 quando o check-in já foi validado."""
    texto = f"{exc} {exc.body or ''}".lower()
    return "already validated" in texto or "already_validated" in texto


def extract_checkin_datetime(payload: dict) -> Optional[datetime]:
    """Timestamp do check-in no payload (quando presente), em horário local."""
    data = normalize_webhook_payload(payload)
    for key in ("timestamp", "occurred_at", "checkin_at", "checked_in_at", "created_at"):
        val = data.get(key)
        if val is None:
            continue
        if isinstance(val, (int, float)):
            # Epoch em segundos ou milissegundos.
            ts = float(val)
            if ts > 10_000_000_000:
                ts /= 1000
            try:
                return timezone.localtime(
                    datetime.fromtimestamp(ts, tz=dt_timezone.utc)
                )
            except (OverflowError, OSError, ValueError):
                continue
        parsed = parse_datetime(str(val).replace("Z", "+00:00"))
        if parsed is None:
            continue
        if timezone.is_naive(parsed):
            parsed = timezone.make_aware(parsed, timezone.get_current_timezone())
        return timezone.localtime(parsed)
    return None


def _resolve_booking_by_number(payload: dict) -> Optional[WellhubBooking]:
    booking_number = extract_booking_number(payload)
    if not booking_number:
        return None
    return (
        WellhubBooking.objects.filter(wellhub_booking_id=booking_number)
        .select_related("slot", "slot__turma", "slot__turma__ct", "cadastro")
        .first()
    )


def _resolve_booking_by_token(
    cadastro: CadastroWellhub, checkin_em: datetime
) -> Optional[WellhubBooking]:
    """Reserva confirmada do dia para o cadastro (evento ``checkin`` puro).

    Com mais de uma reserva no dia, só vincula à mais próxima do horário do
    check-in quando ela está a até 2h e não há empate — sem chute.
    """
    if not cadastro or not cadastro.pk:
        return None
    data_local = timezone.localtime(checkin_em).date()
    candidatas = list(
        WellhubBooking.objects.filter(
            cadastro=cadastro,
            status="confirmed",
            slot__data_aula=data_local,
        ).select_related("slot", "slot__turma", "slot__turma__ct", "cadastro")
    )
    if not candidatas:
        return None
    if len(candidatas) == 1:
        return candidatas[0]
    ordenadas = sorted(
        candidatas, key=lambda b: abs((b.slot.occur_date - checkin_em).total_seconds())
    )
    melhor, segunda = ordenadas[0], ordenadas[1]
    dist_melhor = abs((melhor.slot.occur_date - checkin_em).total_seconds())
    dist_segunda = abs((segunda.slot.occur_date - checkin_em).total_seconds())
    if dist_melhor <= 2 * 3600 and dist_melhor < dist_segunda:
        return melhor
    return None


def _resolve_ct(gym_id: Optional[int]):
    if gym_id:
        config = (
            WellhubGymConfig.objects.filter(gym_id=gym_id, ativo=True)
            .select_related("ct")
            .first()
        )
        if config:
            return config.ct
    # Sem gym_id no payload: se só há um centro Wellhub ativo, é ele.
    configs = list(
        WellhubGymConfig.objects.filter(ativo=True).select_related("ct")[:2]
    )
    if len(configs) == 1:
        return configs[0].ct
    return None


def _inferir_slot(ct, checkin_em: datetime) -> Optional[WellhubSlot]:
    """Turma do check-in avulso pela regra híbrida (mesmo centro/dia).

    1. Aula em andamento (``início ≤ t < término``) tem prioridade máxima.
       Se duas aulas se sobrepõem no mesmo instante, vence a que começou
       por último (desempate determinístico; empate de início → menor pk).
    2. Fora de aula em andamento, janela oficial
       ``[início−30min, término+30min]`` (bordas inclusivas). Com aulas de
       60 min consecutivas (07:00/08:00) a sobreposição das janelas cai
       sempre dentro de uma das aulas, já resolvida no passo 1; se mesmo
       assim houver dois candidatos (ex.: aulas com intervalo menor que a
       duração), vence o de início mais próximo do check-in, e em empate
       o de início mais cedo (depois, menor pk).
    3. Fora de qualquer janela — ou dia sem slot no centro — retorna
       ``None``: avulso visível sem turma, sem "mais próxima".
    """
    if ct is None:
        return None
    data_local = timezone.localtime(checkin_em).date()
    slots = list(
        WellhubSlot.objects.filter(turma__ct=ct, data_aula=data_local)
        .select_related("turma", "turma__ct")
        .order_by("occur_date", "id")
    )
    em_andamento = [
        slot
        for slot in slots
        if slot.occur_date <= checkin_em < slot.occur_date + DURACAO_AULA
    ]
    if em_andamento:
        # Última a começar; order_by já deixa o menor pk primeiro em empate.
        return max(em_andamento, key=lambda s: (s.occur_date, -s.pk))
    na_janela = [
        slot
        for slot in slots
        if slot.occur_date - JANELA_INFERENCIA_ANTES
        <= checkin_em
        <= slot.occur_date + DURACAO_AULA + JANELA_INFERENCIA_DEPOIS_TERMINO
    ]
    if not na_janela:
        return None
    return min(
        na_janela,
        key=lambda s: (
            abs((s.occur_date - checkin_em).total_seconds()),
            s.occur_date,
            s.pk,
        ),
    )


def _chave_avulso(gympass_id: str, checkin_em: datetime, ct, slot) -> str:
    local = timezone.localtime(checkin_em)
    if slot is not None:
        recorte = f"slot:{slot.pk}"
    else:
        # Sem turma inferida: um registro por aluno/centro/hora do dia —
        # o par checkin + checkin-booking-occurred cai na mesma chave.
        recorte = f"hora:{local.hour:02d}"
    ct_id = ct.pk if ct is not None else "sem-ct"
    return f"{gympass_id}:{local.date().isoformat()}:ct:{ct_id}:{recorte}"[:255]


def _remover_avulso_equivalente(booking: WellhubBooking, cadastro, checkin_em) -> int:
    """Se um avulso foi criado antes de a reserva ser conhecida, remove-o.

    Evita a mesma presença aparecer duas vezes (reserva + avulso).
    """
    if not cadastro or not cadastro.pk:
        return 0
    data_local = timezone.localtime(checkin_em).date()
    qs = WellhubCheckinAvulso.objects.filter(cadastro=cadastro, data=data_local)
    equivalentes = [
        avulso
        for avulso in qs
        if avulso.slot_id == booking.slot_id
        or avulso.turma_id == booking.slot.turma_id
        or abs((avulso.checkin_em - checkin_em).total_seconds()) <= 10 * 60
    ]
    removidos = 0
    for avulso in equivalentes:
        avulso.delete()
        removidos += 1
    return removidos


def _vincular_booking(booking, cadastro, user_data, validate_response, checkin_em, payload):
    booking.cadastro = booking.cadastro or cadastro
    if booking.cadastro:
        enrich_cadastro_identity(booking.cadastro, user_data)
    ja_validado = bool(booking.checkin_validado)
    booking.checkin_validado = True
    if not booking.checkin_validado_em:
        booking.checkin_validado_em = checkin_em
    # Não sobrescreve a resposta real do Access Validate com o marcador
    # "already validated" do evento pareado.
    if validate_response and validate_response != {"already_validated": True}:
        booking.checkin_validate_response = validate_response
    elif validate_response and not booking.checkin_validate_response:
        booking.checkin_validate_response = validate_response
    booking.payload = payload
    booking.save(
        update_fields=[
            "cadastro",
            "checkin_validado",
            "checkin_validado_em",
            "checkin_validate_response",
            "payload",
            "atualizado_em",
        ]
    )
    _remover_avulso_equivalente(booking, booking.cadastro, checkin_em)
    return "already_linked" if ja_validado else "linked_booking"


def _acao_reparo_avulso(slot_antigo_id, slot_novo_id) -> str:
    if slot_antigo_id == slot_novo_id:
        return "avulso_existente"
    if slot_antigo_id is None:
        return "avulso_vinculado_turma"
    return "avulso_corrigido_turma"


def _reparar_avulso(existente, slot, ct, chave, evento):
    """Aplica a inferência atual a um avulso já existente, sem duplicar.

    Cobre o reprocessamento após mudança de regra: avulso sem turma que a
    janela híbrida captura vira ``avulso_vinculado_turma``; avulso preso à
    turma errada (ex.: regra antiga ±30min jogava 07:45 para a aula das
    08:00) vira ``avulso_corrigido_turma``; sem mudança,
    ``avulso_existente`` (idempotente).
    """
    novo_slot_id = slot.pk if slot else None
    acao = _acao_reparo_avulso(existente.slot_id, novo_slot_id)
    outro = (
        WellhubCheckinAvulso.objects.filter(chave_idempotencia=chave)
        .exclude(pk=existente.pk)
        .first()
    )
    if outro is not None:
        # A nova chave já representa este check-in (par de eventos):
        # funde no registro existente para não duplicar na turma.
        existente.delete()
        if outro.slot_id != novo_slot_id:
            outro.slot = slot
            outro.turma = slot.turma if slot else None
            outro.save(update_fields=["slot", "turma", "atualizado_em"])
        return outro, acao
    campos = []
    if existente.chave_idempotencia != chave:
        existente.chave_idempotencia = chave
        campos.append("chave_idempotencia")
    if existente.slot_id != novo_slot_id:
        existente.slot = slot
        existente.turma = slot.turma if slot else None
        campos.extend(["slot", "turma"])
    if ct is not None and existente.ct_id != ct.pk:
        existente.ct = ct
        campos.append("ct")
    if existente.evento_id is None and evento is not None:
        # OneToOne: só aponta para o evento se ele ainda não tem avulso.
        if not WellhubCheckinAvulso.objects.filter(evento=evento).exists():
            existente.evento = evento
            campos.append("evento")
    if campos:
        campos.append("atualizado_em")
        existente.save(update_fields=campos)
    return existente, acao


def _avulso_equivalente(cadastro, gympass_id, checkin_em):
    """Avulso do mesmo aluno/dia a até 10 min deste check-in (mesma visita).

    É o que permite ao reprocessamento reparar um avulso criado sem vínculo
    com este evento (ex.: criado ao vivo) em vez de inserir um segundo
    registro quando a chave de idempotência muda com a nova inferência.
    """
    if not cadastro or not cadastro.pk:
        return None
    data_local = timezone.localtime(checkin_em).date()
    candidatos = [
        avulso
        for avulso in WellhubCheckinAvulso.objects.filter(
            models.Q(cadastro=cadastro) | models.Q(wellhub_user_id=gympass_id),
            data=data_local,
        )
        if abs((avulso.checkin_em - checkin_em).total_seconds()) <= 10 * 60
    ]
    if not candidatos:
        return None
    return min(
        candidatos,
        key=lambda a: (abs((a.checkin_em - checkin_em).total_seconds()), a.pk),
    )


def _criar_avulso(cadastro, gympass_id, gym_id, ct, checkin_em, validate_response, evento):
    slot = _inferir_slot(ct, checkin_em)
    chave = _chave_avulso(gympass_id, checkin_em, ct, slot)
    existente = None
    if evento is not None:
        existente = WellhubCheckinAvulso.objects.filter(evento=evento).first()
    if existente is None:
        existente = _avulso_equivalente(cadastro, gympass_id, checkin_em)
    if existente is None:
        existente = WellhubCheckinAvulso.objects.filter(
            chave_idempotencia=chave
        ).first()
    if existente is not None:
        return _reparar_avulso(existente, slot, ct, chave, evento)
    avulso, created = WellhubCheckinAvulso.objects.get_or_create(
        chave_idempotencia=chave,
        defaults={
            "cadastro": cadastro,
            "ct": ct,
            "turma": slot.turma if slot else None,
            "slot": slot,
            "data": timezone.localtime(checkin_em).date(),
            "checkin_em": checkin_em,
            "wellhub_user_id": gympass_id,
            "gym_id": gym_id,
            "evento": evento,
            "validate_response": validate_response or {},
        },
    )
    if not created:
        return _reparar_avulso(avulso, slot, ct, chave, evento)
    return avulso, "avulso_criado"

@transaction.atomic
def handle_checkin_occurred(
    payload: dict,
    *,
    evento: Optional[WellhubWebhookEvent] = None,
    occurred_at: Optional[datetime] = None,
    validate: bool = True,
) -> Tuple[str, str]:
    """
    Recebe webhook de check-in e confirma na Wellhub via POST /access/v1/validate.

    Retorna (ação, gympass_id), onde ação é uma de: ``linked_booking``,
    ``already_linked``, ``avulso_criado``, ``avulso_existente``,
    ``avulso_vinculado_turma`` (existente sem turma ganhou turma na
    inferência atual) ou ``avulso_corrigido_turma`` (existente estava em
    outra turma).

    ``validate=False`` é o caminho do backfill: o evento já foi validado na
    época (processado ou "already validated"), então não chama a Wellhub de
    novo — só vincula a reserva ou cria o avulso a partir do payload gravado.
    """
    gympass_id = extract_gympass_id(payload)
    if not gympass_id:
        raise ValueError("gympass_id ausente no payload de check-in.")

    checkin_em = occurred_at or extract_checkin_datetime(payload) or timezone.now()
    if timezone.is_naive(checkin_em):
        checkin_em = timezone.make_aware(checkin_em, timezone.get_current_timezone())

    gym_id = extract_gym_id(payload)
    validate_response: dict = {}
    already_validated = False

    if validate:
        client = WellhubClient()
        if not client.configured:
            raise ValueError("Wellhub API não configurada para Access Validate.")
        if gym_id is None:
            gym_id = client.gym_id
        try:
            validate_response = client.validate_access(gympass_id, gym_id=gym_id) or {}
        except WellhubAPIError as exc:
            if _is_already_validated(exc):
                # O par checkin/checkin-booking-occurred valida duas vezes;
                # a segunda resposta é sucesso, não erro.
                already_validated = True
                validate_response = {"already_validated": True}
                logger.info(
                    "Check-in Wellhub já validado (gympass_id=%s); vinculando sem revalidar.",
                    gympass_id,
                )
            else:
                logger.error(
                    "Access Validate falhou para gympass_id=%s gym_id=%s: %s",
                    gympass_id,
                    gym_id or client.gym_id,
                    exc,
                )
                raise

    user_data = extract_user_data(payload)
    if not user_data.get("wellhub_user_id"):
        user_data["wellhub_user_id"] = gympass_id
    _merge_validate_identity(user_data, validate_response)
    cadastro = get_or_create_cadastro(user_data)

    booking = _resolve_booking_by_number(payload) or _resolve_booking_by_token(
        cadastro, checkin_em
    )
    if booking is not None:
        acao = _vincular_booking(
            booking, cadastro, user_data, validate_response, checkin_em, payload
        )
        return acao, gympass_id

    ct = _resolve_ct(gym_id)
    _avulso, acao = _criar_avulso(
        cadastro, gympass_id, gym_id, ct, checkin_em, validate_response, evento
    )
    logger.info(
        "Check-in Wellhub sem reserva registrado como avulso (gympass_id=%s, acao=%s).",
        gympass_id,
        acao,
    )
    return acao, gympass_id


def reprocessar_evento_checkin(evento: WellhubWebhookEvent) -> Tuple[str, str]:
    """Backfill de um evento gravado, sem revalidar na Wellhub.

    Só eventos que comprovadamente foram validados na época devem ser
    reprocessados (``processed=True`` ou erro "already validated"); quem
    chama (management command) faz esse filtro.
    """
    return handle_checkin_occurred(
        evento.payload or {},
        evento=evento,
        occurred_at=extract_checkin_datetime(evento.payload or {}) or evento.criado_em,
        validate=False,
    )
