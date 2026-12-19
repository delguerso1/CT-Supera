from django.conf import settings
from django.db import migrations, models
import django.db.models.deletion


class Migration(migrations.Migration):

    dependencies = [
        ("torneios", "0004_eventotorneio"),
        migrations.swappable_dependency(settings.AUTH_USER_MODEL),
    ]

    operations = [
        migrations.AddField(
            model_name="eventotorneio",
            name="prazo_inscricao",
            field=models.DateField(blank=True, null=True),
        ),
        migrations.AddField(
            model_name="eventotorneio",
            name="valor_inscricao",
            field=models.DecimalField(decimal_places=2, default=0, max_digits=8),
        ),
        migrations.AddField(
            model_name="eventotorneio",
            name="publico",
            field=models.CharField(
                choices=[("alunos", "Somente alunos"), ("aberto", "Aberto a qualquer dupla")],
                default="alunos",
                max_length=10,
            ),
        ),
        migrations.AddField(
            model_name="eventotorneio",
            name="regras",
            field=models.TextField(blank=True, default=""),
        ),
        migrations.CreateModel(
            name="InscricaoDupla",
            fields=[
                ("id", models.BigAutoField(auto_created=True, primary_key=True, serialize=False, verbose_name="ID")),
                ("atleta1_nome", models.CharField(max_length=160)),
                ("atleta2_nome", models.CharField(max_length=160)),
                ("telefone", models.CharField(blank=True, default="", max_length=20)),
                ("email", models.EmailField(blank=True, default="", max_length=254)),
                ("cpf", models.CharField(blank=True, default="", max_length=11)),
                (
                    "status",
                    models.CharField(
                        choices=[
                            ("pendente", "Aguardando pagamento"),
                            ("pago", "Pago"),
                            ("cancelado", "Cancelado"),
                        ],
                        default="pendente",
                        max_length=12,
                    ),
                ),
                ("valor", models.DecimalField(decimal_places=2, default=0, max_digits=8)),
                ("codigo_acesso", models.CharField(max_length=40, unique=True)),
                ("txid", models.CharField(blank=True, default="", max_length=100)),
                ("codigo_pix", models.TextField(blank=True, default="")),
                ("pix_expira_em", models.DateTimeField(blank=True, null=True)),
                ("pago_em", models.DateTimeField(blank=True, null=True)),
                ("criado_em", models.DateTimeField(auto_now_add=True)),
                ("atualizado_em", models.DateTimeField(auto_now=True)),
                (
                    "aluno",
                    models.ForeignKey(
                        blank=True,
                        null=True,
                        on_delete=django.db.models.deletion.SET_NULL,
                        related_name="inscricoes_torneio",
                        to=settings.AUTH_USER_MODEL,
                    ),
                ),
                (
                    "evento",
                    models.ForeignKey(
                        on_delete=django.db.models.deletion.CASCADE,
                        related_name="inscricoes",
                        to="torneios.eventotorneio",
                    ),
                ),
            ],
            options={
                "verbose_name": "Inscrição de dupla",
                "verbose_name_plural": "Inscrições de duplas",
                "ordering": ["-criado_em", "-id"],
            },
        ),
    ]
