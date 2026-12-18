from django.apps import AppConfig


class PontuacaoConfig(AppConfig):
    default_auto_field = "django.db.models.BigAutoField"
    name = "pontuacao"
    verbose_name = "Pontuação (Desafio CT Supera)"

    def ready(self):
        # Conecta os signals que sincronizam o livro-razão com presença e
        # mensalidade (check-in, professor, correção do gerente, baixa e
        # exclusão de mensalidade passam todos por save/delete desses models).
        from . import signals  # noqa: F401
