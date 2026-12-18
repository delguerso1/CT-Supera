from django.conf import settings
from django.db import models


class Placar(models.Model):
    """Placar de um jogo da maratona (set único: Pró 21 pontos, demais 18)."""

    categoria = models.CharField(max_length=80)
    jogo = models.PositiveIntegerField()
    pontos_a = models.PositiveIntegerField()
    pontos_b = models.PositiveIntegerField()
    # Final do Pró Masculino: melhor de 3 sets [[a, b], ...]; pontos_a/b = sets vencidos.
    sets = models.JSONField(null=True, blank=True)
    atualizado_por = models.ForeignKey(
        settings.AUTH_USER_MODEL, null=True, blank=True,
        on_delete=models.SET_NULL, related_name="placares_registrados",
    )
    atualizado_em = models.DateTimeField(auto_now=True)

    class Meta:
        unique_together = ("categoria", "jogo")
        ordering = ["categoria", "jogo"]

    def __str__(self):
        return f"{self.categoria} · jogo {self.jogo}: {self.pontos_a}x{self.pontos_b}"


class FotoPodio(models.Model):
    """Foto do Hall da Fama: 1º, 2º e 3º de cada categoria."""

    categoria = models.CharField(max_length=80)
    posicao = models.PositiveSmallIntegerField()
    foto = models.ImageField(upload_to="hall-da-fama/")
    atualizado_por = models.ForeignKey(
        settings.AUTH_USER_MODEL, null=True, blank=True,
        on_delete=models.SET_NULL, related_name="fotos_podio_enviadas",
    )
    atualizado_em = models.DateTimeField(auto_now=True)

    class Meta:
        unique_together = ("categoria", "posicao")
        ordering = ["categoria", "posicao"]

    def __str__(self):
        return f"{self.categoria} · {self.posicao}º lugar"


class EventoTorneio(models.Model):
    """Torneio anunciado pelo gerente (ex.: próximos torneios de 2027).

    Aparece na lista pública da aba de torneios do ano correspondente e pode
    ser referenciado no lançamento de participação/pódio da pontuação.
    """

    STATUS_CHOICES = [
        ("anunciado", "Anunciado"),
        ("inscricoes_abertas", "Inscrições abertas"),
        ("realizado", "Realizado"),
        ("cancelado", "Cancelado"),
    ]

    nome = models.CharField(max_length=160)
    data = models.DateField()
    descricao = models.TextField(blank=True, default="")
    status = models.CharField(max_length=25, choices=STATUS_CHOICES, default="anunciado")
    criado_por = models.ForeignKey(
        settings.AUTH_USER_MODEL, null=True, blank=True,
        on_delete=models.SET_NULL, related_name="eventos_torneio_criados",
    )
    criado_em = models.DateTimeField(auto_now_add=True)
    atualizado_em = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["data", "id"]
        verbose_name = "Evento de torneio"
        verbose_name_plural = "Eventos de torneio"

    def __str__(self):
        return f"{self.nome} ({self.data})"
