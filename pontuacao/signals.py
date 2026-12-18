"""Signals que mantêm o ledger sincronizado com presença e mensalidade.

Cobrem todos os fluxos existentes sem alterá-los: check-in do aluno,
registro do professor, correção do gerente, baixa manual/gateway e
exclusão de mensalidade/presença.
"""
import logging

from django.db.models.signals import post_delete, post_save
from django.dispatch import receiver

from financeiro.models import Mensalidade
from funcionarios.models import Presenca

logger = logging.getLogger(__name__)


@receiver(post_save, sender=Presenca)
def _presenca_salva(sender, instance, raw=False, **kwargs):
    if raw:
        return
    from .services import sincronizar_presenca

    try:
        sincronizar_presenca(instance)
    except Exception:
        logger.exception("Falha ao sincronizar pontuação da presença %s", instance.pk)
        raise


@receiver(post_delete, sender=Presenca)
def _presenca_excluida(sender, instance, **kwargs):
    from .services import estornar_fonte

    estornar_fonte(
        "presenca", instance.pk, instance.usuario_id, instance.data,
        "Presença excluída",
    )


@receiver(post_save, sender=Mensalidade)
def _mensalidade_salva(sender, instance, raw=False, **kwargs):
    if raw:
        return
    from .services import sincronizar_mensalidade

    try:
        sincronizar_mensalidade(instance)
    except Exception:
        logger.exception("Falha ao sincronizar pontuação da mensalidade %s", instance.pk)
        raise


@receiver(post_delete, sender=Mensalidade)
def _mensalidade_excluida(sender, instance, **kwargs):
    from .services import estornar_fonte

    estornar_fonte(
        "mensalidade", instance.pk, instance.aluno_id, instance.data_vencimento,
        "Mensalidade excluída",
    )
