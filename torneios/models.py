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
    PUBLICO_CHOICES = [
        ("alunos", "Somente alunos"),
        ("aberto", "Aberto a qualquer dupla"),
    ]

    nome = models.CharField(max_length=160)
    data = models.DateField()
    prazo_inscricao = models.DateField(null=True, blank=True)
    valor_inscricao = models.DecimalField(max_digits=8, decimal_places=2, default=0)
    publico = models.CharField(max_length=10, choices=PUBLICO_CHOICES, default="alunos")
    regras = models.TextField(blank=True, default="")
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


class InscricaoDupla(models.Model):
    """Inscrição de uma dupla em um torneio, com pagamento da taxa."""

    STATUS_CHOICES = [
        ("pendente", "Aguardando pagamento"),
        ("pago", "Pago"),
        ("cancelado", "Cancelado"),
    ]

    evento = models.ForeignKey(
        EventoTorneio, on_delete=models.CASCADE, related_name="inscricoes"
    )
    aluno = models.ForeignKey(
        settings.AUTH_USER_MODEL, null=True, blank=True,
        on_delete=models.SET_NULL, related_name="inscricoes_torneio",
    )
    atleta1_nome = models.CharField(max_length=160)
    atleta2_nome = models.CharField(max_length=160)
    telefone = models.CharField(max_length=20, blank=True, default="")
    email = models.EmailField(blank=True, default="")
    cpf = models.CharField(max_length=11, blank=True, default="")
    status = models.CharField(max_length=12, choices=STATUS_CHOICES, default="pendente")
    valor = models.DecimalField(max_digits=8, decimal_places=2, default=0)
    codigo_acesso = models.CharField(max_length=40, unique=True)
    txid = models.CharField(max_length=100, blank=True, default="")
    codigo_pix = models.TextField(blank=True, default="")
    pix_expira_em = models.DateTimeField(null=True, blank=True)
    pago_em = models.DateTimeField(null=True, blank=True)
    criado_em = models.DateTimeField(auto_now_add=True)
    atualizado_em = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["-criado_em", "-id"]
        verbose_name = "Inscrição de dupla"
        verbose_name_plural = "Inscrições de duplas"

    def __str__(self):
        return f"{self.atleta1_nome} / {self.atleta2_nome} · {self.evento_id}"
