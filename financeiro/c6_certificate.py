"""
Leitura da validade do certificado mTLS configurado para o C6 Bank.

Usa o mesmo C6_BANK_CERT_PATH que o cliente (em produção, o certificado
de produção). Não registra o conteúdo do certificado nem da chave.
"""
import subprocess
from datetime import datetime, timezone
from pathlib import Path

from django.conf import settings

ALERT_WITHIN_DAYS = 30

_MONTHS = {
    "Jan": 1,
    "Feb": 2,
    "Mar": 3,
    "Apr": 4,
    "May": 5,
    "Jun": 6,
    "Jul": 7,
    "Aug": 8,
    "Sep": 9,
    "Oct": 10,
    "Nov": 11,
    "Dec": 12,
}


def configured_cert_path():
    """Caminho absoluto do certificado que o cliente C6 usa neste processo."""
    raw = getattr(settings, "C6_BANK_CERT_PATH", None)
    if not raw:
        return None
    path = Path(raw)
    if not path.is_absolute():
        base = Path(getattr(settings, "BASE_DIR", Path.cwd()))
        path = base / path
    return path


def _utcnow():
    return datetime.now(timezone.utc)


def load_not_after(path):
    """
    Retorna notAfter timezone-aware (UTC) do primeiro certificado PEM.

    Depende do binário openssl, já usado no servidor para o material mTLS.
    """
    result = subprocess.run(
        ["openssl", "x509", "-enddate", "-noout", "-in", str(path)],
        check=False,
        capture_output=True,
        text=True,
    )
    if result.returncode != 0:
        detail = (result.stderr or result.stdout or "").strip()
        raise ValueError(f"openssl não leu o certificado: {detail or 'erro desconhecido'}")
    line = (result.stdout or "").strip()
    if "=" not in line:
        raise ValueError(f"saída inesperada do openssl: {line!r}")
    raw = " ".join(line.split("=", 1)[1].split())
    try:
        month_name, day, clock, year, zone = raw.split()
        hour, minute, second = clock.split(":")
        parsed = datetime(
            int(year),
            _MONTHS[month_name],
            int(day),
            int(hour),
            int(minute),
            int(second),
            tzinfo=timezone.utc,
        )
    except (KeyError, ValueError) as exc:
        raise ValueError(f"notAfter ilegível ({raw!r})") from exc
    if zone != "GMT":
        raise ValueError(f"notAfter com fuso inesperado ({raw!r})")
    return parsed


def days_until(not_after, now=None):
    """Dias inteiros até notAfter. Negativo se já expirou."""
    if not_after.tzinfo is None:
        not_after = not_after.replace(tzinfo=timezone.utc)
    current = now or _utcnow()
    if current.tzinfo is None:
        current = current.replace(tzinfo=timezone.utc)
    return (not_after - current).days


def evaluate_certificate(path, now=None):
    """Devolve (not_after, dias_restantes) para o arquivo informado."""
    not_after = load_not_after(path)
    return not_after, days_until(not_after, now=now)
