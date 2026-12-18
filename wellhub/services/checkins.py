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
   não ficar invisível ao professor/gerente. A turma só é inferida quando o
   horário cai numa janela inequívoca de um slot do centro naquele dia
   (início da aula ±30 min, um único candidato); fora disso o registro fica
   só no centro/dia, sem turma inventada.

Tudo idempotente: eventos duplicados ou fora de ordem não duplicam vínculo
nem avulso. O backfill (``reprocessar_evento_checkin``) reaproveita a mesma
lógica sem chamar o Access Validate de novo.
"""

from __future__ import annotations

import logging
from datetime import datetime, timedelta, timezone as dt_timezone
from typing import Optional, Tuple

from django.db import transaction
from django.utils import timezone
from django.utils.dateparse import parse_datetime

from wellhub.client import WellhubAPIError, WellhubClient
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

# Janela de inferência de turma para check-in avulso: do início da aula
# menos 30 min até o início mais 30 min (exclusivo no fim, para aulas
# consecutivas de hora em hora não se sobreporem). Só infere com um único
# slot candidato no centro naquele dia.
JANELA_INFERENCIA_ANTES = timedelta(minutes=30)
JANELA_INFERENCIA_DEPOIS = timedelta(minutes=30)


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
    """Slot do centro cuja janela [início-30min, início+30min) contém o check-in.

    Só retorna quando há exatamente um candidato — ambiguidade vira avulso
    sem turma.
    """
    if ct is None:
        return None
    data_local = timezone.localtime(checkin_em).date()
    candidatos = []
    slots = WellhubSlot.objects.filter(
        turma__ct=ct, data_aula=data_local
    ).select_related("turma", "turma__ct")
    for slot in slots:
        inicio = slot.occur_date
        if inicio - JANELA_INFERENCIA_ANTES <= checkin_em < inicio + JANELA_INFERENCIA_DEPOIS:
            candidatos.append(slot)
    if len(candidatos) == 1:
        return candidatos[0]
    return None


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


def _criar_avulso(cadastro, gympass_id, gym_id, ct, checkin_em, validate_response, evento):
    slot = _inferir_slot(ct, checkin_em)
    chave = _chave_avulso(gympass_id, checkin_em, ct, slot)
    if evento is not None:
        # Reprocessamento do mesmo evento: se a inferência mudou desde a
        # criação (ex.: slot passou a existir), repara o avulso existente em
        # vez de tentar inserir outro com o mesmo evento (OneToOne).
        existente = WellhubCheckinAvulso.objects.filter(evento=evento).first()
        if existente is not None:
            outro = (
                WellhubCheckinAvulso.objects.filter(chave_idempotencia=chave)
                .exclude(pk=existente.pk)
                .first()
            )
            if outro is not None:
                # A nova chave já representa este check-in (par de eventos):
                # funde no registro existente para não duplicar na turma.
                existente.delete()
                return outro, "avulso_existente"
            campos = []
            if existente.chave_idempotencia != chave:
                existente.chave_idempotencia = chave
                campos.append("chave_idempotencia")
            novo_slot_id = slot.pk if slot else None
            if existente.slot_id != novo_slot_id:
                existente.slot = slot
                existente.turma = slot.turma if slot else None
                campos.extend(["slot", "turma"])
            if ct is not None and existente.ct_id != ct.pk:
                existente.ct = ct
                campos.append("ct")
            if campos:
                campos.append("atualizado_em")
                existente.save(update_fields=campos)
            return existente, "avulso_existente"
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
        # Reprocessamento/par de eventos: completa o que faltar, sem duplicar.
        campos = []
        if avulso.evento_id is None and evento is not None:
            # OneToOne: só aponta para o evento se ele ainda não tem avulso.
            if not WellhubCheckinAvulso.objects.filter(evento=evento).exists():
                avulso.evento = evento
                campos.append("evento")
        if slot is not None and avulso.slot_id is None:
            avulso.slot = slot
            avulso.turma = slot.turma
            campos.extend(["slot", "turma"])
        if campos:
            campos.append("atualizado_em")
            avulso.save(update_fields=campos)
        return avulso, "avulso_existente"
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
    ``already_linked``, ``avulso_criado`` ou ``avulso_existente``.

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
