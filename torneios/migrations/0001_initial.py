import django.db.models.deletion
from django.conf import settings
from django.db import migrations, models


class Migration(migrations.Migration):
    initial = True

    dependencies = [
        migrations.swappable_dependency(settings.AUTH_USER_MODEL),
    ]

    operations = [
        migrations.CreateModel(
            name="Placar",
            fields=[
                ("id", models.BigAutoField(auto_created=True, primary_key=True, serialize=False, verbose_name="ID")),
                ("categoria", models.CharField(max_length=80)),
                ("jogo", models.PositiveIntegerField()),
                ("pontos_a", models.PositiveIntegerField()),
                ("pontos_b", models.PositiveIntegerField()),
                ("atualizado_em", models.DateTimeField(auto_now=True)),
                ("atualizado_por", models.ForeignKey(blank=True, null=True, on_delete=django.db.models.deletion.SET_NULL, related_name="placares_registrados", to=settings.AUTH_USER_MODEL)),
            ],
            options={
                "ordering": ["categoria", "jogo"],
                "unique_together": {("categoria", "jogo")},
            },
        ),
    ]
