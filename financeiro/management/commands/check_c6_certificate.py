"""
Alerta diário de vencimento do certificado mTLS do C6 Bank.

Exemplo de crontab (09:00, venv de produção):

    0 9 * * * cd /root/ct-supera && /root/ct-supera/venv/bin/python manage.py check_c6_certificate --settings=app.settings_hostinger >> /root/ct-supera/logs/check_c6_certificate.log 2>&1

Quando faltam 30 dias ou menos (ou o certificado já venceu), registra ERROR
e envia e-mail aos ADMINS (DJANGO_ADMINS). Sem ADMINS, só registra o log e
encerra com código diferente de zero. Não imprime certificado nem chave.
"""
import logging

from django.conf import settings
from django.core.mail import mail_admins
from django.core.management.base import BaseCommand, CommandError

from financeiro.c6_certificate import (
    ALERT_WITHIN_DAYS,
    configured_cert_path,
    evaluate_certificate,
)

logger = logging.getLogger(__name__)


class Command(BaseCommand):
    help = (
        "Verifica o notAfter do certificado mTLS do C6 (C6_BANK_CERT_PATH) "
        f"e alerta se faltarem {ALERT_WITHIN_DAYS} dias ou menos."
    )

    def handle(self, *args, **options):
        path = configured_cert_path()
        if path is None:
            message = "C6_BANK_CERT_PATH não configurado; certificado mTLS do C6 não verificado."
            logger.error(message)
            self.stderr.write(message)
            raise CommandError(message)

        if not path.is_file():
            message = f"Certificado mTLS do C6 não encontrado em {path}."
            logger.error(message)
            self.stderr.write(message)
            raise CommandError(message)

        try:
            not_after, days = evaluate_certificate(path)
        except ValueError as exc:
            message = f"Falha ao ler notAfter do certificado C6 em {path}: {exc}"
            logger.error(message)
            self.stderr.write(message)
            raise CommandError(message) from exc

        if days > ALERT_WITHIN_DAYS:
            self.stdout.write(
                self.style.SUCCESS(
                    f"Certificado C6 ok: vence em {days} dia(s) "
                    f"({not_after.date().isoformat()})."
                )
            )
            return

        if days < 0:
            message = (
                "C6 mTLS/credentials invalid or certificate expired. "
                f"Certificado em {path} venceu em {not_after.date().isoformat()} "
                f"({abs(days)} dia(s) atrás)."
            )
            subject = "Certificado mTLS C6 Bank expirado"
        else:
            message = (
                f"Certificado mTLS do C6 em {path} vence em {days} dia(s) "
                f"(notAfter={not_after.date().isoformat()}, alerta a partir de "
                f"{ALERT_WITHIN_DAYS} dias)."
            )
            subject = "Certificado mTLS C6 Bank próximo do vencimento"

        logger.error(message)
        self.stderr.write(message)
        self._email_admins(subject, message)
        raise CommandError(message)

    def _email_admins(self, subject, message):
        if not getattr(settings, "ADMINS", None):
            logger.error(
                "ADMINS não configurado (defina DJANGO_ADMINS); "
                "alerta do certificado C6 ficou apenas no log."
            )
            return
        try:
            mail_admins(subject, message, fail_silently=False)
        except Exception:
            logger.exception("Falha ao enviar e-mail de alerta do certificado C6.")
