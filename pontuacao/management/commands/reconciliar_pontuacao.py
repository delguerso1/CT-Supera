"""Reconcilia check-ins sem confirmação de dias fechados (1 ponto).

Idempotente: pode rodar quantas vezes for preciso (ex.: cron diário).
A leitura dos rankings também reconcilia de forma preguiçosa.
"""
from django.core.management.base import BaseCommand

from pontuacao.services import reconciliar_checkins


class Command(BaseCommand):
    help = "Credita 1 ponto dos check-ins sem aula confirmada de dias fechados."

    def handle(self, *args, **options):
        criados = reconciliar_checkins()
        self.stdout.write(
            self.style.SUCCESS(f"Reconciliação concluída: {criados} lançamento(s) criado(s).")
        )
