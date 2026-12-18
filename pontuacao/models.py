"""Modelos da pontuação do Desafio CT Supera.

O livro-razão (``LancamentoPontuacao``) é append-only: correções de presença
ou mensalidade geram lançamentos de ajuste/estorno, nunca editam nem apagam
lançamentos anteriores. Saldo e rankings são derivados da soma do ledger
(mais o bônus anual de mensalidades, calculado em ``services``).
"""
from django.conf import settings
from django.db import models


class TemporadaPontuacao(models.Model):
    """Configuração de uma temporada (ano) da competição.

    Os textos de prêmio ficam em branco até o cliente decidir; o gerente
    preenche pelo painel sem precisar de deploy.
    """

    ano = models.PositiveIntegerField(unique=True)
    nome = models.CharField(max_length=120, default="Desafio CT Supera 2027")
    premio_turno = models.CharField(
        max_length=255,
        blank=True,
        default="",
        help_text="Prêmio do top 5 de cada turno (igual nos dois). Em branco = a definir.",
    )
    premio_anual = models.CharField(
        max_length=255,
        blank=True,
        default="",
        help_text="Prêmio do pódio anual. Em branco = a definir.",
    )
    atualizado_por = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name="temporadas_pontuacao_atualizadas",
    )
    atualizado_em = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["-ano"]
        verbose_name = "Temporada de pontuação"
        verbose_name_plural = "Temporadas de pontuação"

    def __str__(self):
        return f"{self.nome} ({self.ano})"


class LancamentoPontuacao(models.Model):
    ESCOPO_TURNO = "turno"
    ESCOPO_ANUAL = "anual"
    ESCOPO_CHOICES = [
        (ESCOPO_TURNO, "Turno"),
        (ESCOPO_ANUAL, "Somente pódio anual"),
    ]

    TIPO_AULA = "aula"
    TIPO_MENSALIDADE = "mensalidade"
    TIPO_TORNEIO = "torneio"
    TIPO_AJUSTE = "ajuste"
    TIPO_ESTORNO = "estorno"
    TIPO_CHOICES = [
        (TIPO_AULA, "Aula (check-in/presença)"),
        (TIPO_MENSALIDADE, "Mensalidade em dia"),
        (TIPO_TORNEIO, "Torneio"),
        (TIPO_AJUSTE, "Ajuste manual"),
        (TIPO_ESTORNO, "Estorno/correção"),
    ]

    aluno = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="lancamentos_pontuacao",
    )
    temporada_ano = models.PositiveIntegerField(db_index=True)
    escopo = models.CharField(max_length=10, choices=ESCOPO_CHOICES, default=ESCOPO_TURNO)
    turno = models.PositiveSmallIntegerField(
        null=True,
        blank=True,
        help_text="1 (jan–jun) ou 2 (jul–dez). Nulo quando o escopo é só anual.",
    )
    tipo = models.CharField(max_length=15, choices=TIPO_CHOICES)
    pontos = models.IntegerField(help_text="Positivo credita, negativo estorna.")
    data_referencia = models.DateField(
        help_text="Data do fato pontuado (aula, vencimento, torneio ou ajuste)."
    )
    descricao = models.CharField(max_length=255)
    motivo = models.TextField(blank=True, default="")
    # Referência genérica à origem; sobrevive à exclusão da presença/mensalidade.
    referencia_tipo = models.CharField(max_length=30, blank=True, default="")
    referencia_id = models.BigIntegerField(null=True, blank=True)
    presenca = models.ForeignKey(
        "funcionarios.Presenca",
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name="lancamentos_pontuacao",
    )
    mensalidade = models.ForeignKey(
        "financeiro.Mensalidade",
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name="lancamentos_pontuacao",
    )
    chave_idempotencia = models.CharField(max_length=200, unique=True)
    autor = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name="lancamentos_pontuacao_criados",
        help_text="Quem lançou (gerente em torneio/ajuste; nulo = sistema).",
    )
    criado_em = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-criado_em", "-id"]
        indexes = [
            models.Index(fields=["temporada_ano", "escopo", "turno", "aluno"]),
            models.Index(fields=["referencia_tipo", "referencia_id"]),
        ]
        constraints = [
            models.CheckConstraint(
                condition=(
                    models.Q(escopo="anual", turno__isnull=True)
                    | models.Q(escopo="turno", turno__in=[1, 2])
                ),
                name="pontuacao_turno_coerente_com_escopo",
            ),
        ]
        verbose_name = "Lançamento de pontuação"
        verbose_name_plural = "Lançamentos de pontuação"

    def save(self, *args, **kwargs):
        if self.pk is not None:
            raise ValueError(
                "Lançamento de pontuação é append-only: corrija com um novo "
                "lançamento de ajuste/estorno."
            )
        super().save(*args, **kwargs)

    def __str__(self):
        sinal = "+" if self.pontos >= 0 else ""
        return f"{self.aluno_id} {sinal}{self.pontos} pts ({self.tipo}, {self.data_referencia})"
