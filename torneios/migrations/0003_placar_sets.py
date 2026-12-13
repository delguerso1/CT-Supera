from django.db import migrations, models


class Migration(migrations.Migration):
    dependencies = [
        ("torneios", "0002_fotopodio"),
    ]

    operations = [
        migrations.AddField(
            model_name="placar",
            name="sets",
            field=models.JSONField(blank=True, null=True),
        ),
    ]
