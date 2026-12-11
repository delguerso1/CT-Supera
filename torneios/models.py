from django.conf import settings
from django.db import models


class Placar(models.Model):
    """Placar de um jogo da maratona (set único: Pró 21 pontos, demais 18)."""

    categoria = models.CharField(max_length=80)
    jogo = models.PositiveIntegerField()
    pontos_a = models.PositiveIntegerField()
    pontos_b = models.PositiveIntegerField()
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
