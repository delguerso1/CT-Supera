"""Recupera check-ins Wellhub já gravados (backfill idempotente).

Reprocessa os ``WellhubWebhookEvent`` de check-in que comprovadamente foram
validados na época (``processed=True`` ou erro "already validated"):

- vincula reservas confirmadas que ficaram sem ``checkin_validado``;
- cria ``WellhubCheckinAvulso`` para check-ins sem reserva.

Eventos com erro real de validação (404/403/não configurada) são pulados —
não há prova de check-in validado. Nenhuma chamada ao Access Validate é
feita. Por padrão é **dry-run** (nada é gravado); use ``--apply`` para gravar.
Rodar de novo não duplica nada.
"""

from collections import Counter
from datetime import date

from django.core.management.base import BaseCommand, CommandError
from django.db import transaction
from django.utils import timezone

from wellhub.models import WellhubWebhookEvent
from wellhub.services.checkins import reprocessar_evento_checkin
from wellhub.webhooks import is_checkin_event


def _parse_data(valor, nome):
    if not valor:
        return None
    try:
        return date.fromisoformat(valor)
    except ValueError as exc:
        raise CommandError(f"{nome} inválida (use YYYY-MM-DD): {valor}") from exc


class Command(BaseCommand):
    help = "Recupera vínculos/avulsos dos check-ins Wellhub gravados (dry-run por padrão)."

    def add_arguments(self, parser):
        parser.add_argument(
            "--apply",
            action="store_true",
            help="Grava as mudanças. Sem esta flag, apenas simula (dry-run).",
        )
        parser.add_argument("--desde", help="Data inicial local YYYY-MM-DD.")
        parser.add_argument("--ate", help="Data final local YYYY-MM-DD.")

    def handle(self, *args, **options):
        aplicar = options["apply"]
        desde = _parse_data(options.get("desde"), "--desde")
        ate = _parse_data(options.get("ate"), "--ate")

        eventos = [
            evento
            for evento in WellhubWebhookEvent.objects.order_by("criado_em", "id")
            if is_checkin_event(evento.event_type or "")
        ]
        if desde or ate:
            filtrados = []
            for evento in eventos:
                dia = timezone.localtime(evento.criado_em).date()
                if desde and dia < desde:
                    continue
                if ate and dia > ate:
                    continue
                filtrados.append(evento)
            eventos = filtrados

        elegiveis = [
            evento
            for evento in eventos
            if evento.processed
            or "already validated" in (evento.error_message or "").lower()
        ]
        pulados = len(eventos) - len(elegiveis)

        contagens = Counter()
        erros = []

        def executar():
            for evento in elegiveis:
                try:
                    # Savepoint por evento: um payload ruim não derruba o lote.
                    with transaction.atomic():
                        acao, _gympass_id = reprocessar_evento_checkin(evento)
                        if aplicar and not evento.processed:
                            evento.processed = True
                            evento.error_message = ""
                            evento.save(update_fields=["processed", "error_message"])
                    contagens[acao] += 1
                except Exception as exc:  # noqa: BLE001 - relatório do lote
                    erros.append((evento.event_id, str(exc)[:300]))
                    contagens["erro"] += 1

        if aplicar:
            executar()
        else:
            # Dry-run de verdade: executa a lógica inteira e desfaz tudo.
            with transaction.atomic():
                executar()
                transaction.set_rollback(True)

        modo = "APLICADO" if aplicar else "DRY-RUN (nada gravado)"
        self.stdout.write(f"Recuperação de check-ins Wellhub — {modo}")
        self.stdout.write(f"Eventos de check-in no recorte: {len(eventos)}")
        self.stdout.write(f"Elegíveis (validados na época): {len(elegiveis)}")
        self.stdout.write(f"Pulados (sem validação comprovada): {pulados}")
        self.stdout.write(f"Reservas vinculadas agora: {contagens['linked_booking']}")
        self.stdout.write(f"Reservas já vinculadas: {contagens['already_linked']}")
        self.stdout.write(f"Avulsos criados: {contagens['avulso_criado']}")
        self.stdout.write(f"Avulsos já existentes: {contagens['avulso_existente']}")
        self.stdout.write(f"Erros: {contagens['erro']}")
        for event_id, mensagem in erros[:20]:
            self.stdout.write(self.style.WARNING(f"  erro evento {event_id}: {mensagem}"))
        if not aplicar:
            self.stdout.write("Para gravar: rode novamente com --apply.")
