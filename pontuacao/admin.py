from django.contrib import admin

from .models import LancamentoPontuacao, TemporadaPontuacao


@admin.register(TemporadaPontuacao)
class TemporadaPontuacaoAdmin(admin.ModelAdmin):
    list_display = ("nome", "ano", "premio_turno", "premio_anual", "atualizado_em")


@admin.register(LancamentoPontuacao)
class LancamentoPontuacaoAdmin(admin.ModelAdmin):
    list_display = (
        "criado_em", "aluno", "tipo", "pontos", "escopo", "turno",
        "data_referencia", "descricao",
    )
    list_filter = ("temporada_ano", "tipo", "escopo", "turno")
    search_fields = ("descricao", "chave_idempotencia")
    readonly_fields = [f.name for f in LancamentoPontuacao._meta.fields]

    def has_add_permission(self, request):
        return False

    def has_change_permission(self, request, obj=None):
        return False

    def has_delete_permission(self, request, obj=None):
        return False
