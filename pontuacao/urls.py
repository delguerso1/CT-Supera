from django.urls import path

from .views import (
    GerenteAjusteAPIView,
    GerenteConfigAPIView,
    GerentePontuacaoAPIView,
    GerenteTorneioAPIView,
    MeuDesafioAPIView,
    PublicoDesafioAPIView,
    RankingAPIView,
)

urlpatterns = [
    path("publico/", PublicoDesafioAPIView.as_view(), name="pontuacao_publico"),
    path("meu/", MeuDesafioAPIView.as_view(), name="pontuacao_meu"),
    path("ranking/", RankingAPIView.as_view(), name="pontuacao_ranking"),
    path("gerente/", GerentePontuacaoAPIView.as_view(), name="pontuacao_gerente"),
    path("gerente/torneio/", GerenteTorneioAPIView.as_view(), name="pontuacao_gerente_torneio"),
    path(
        "gerente/torneio/<int:lancamento_id>/",
        GerenteTorneioAPIView.as_view(),
        name="pontuacao_gerente_torneio_estorno",
    ),
    path("gerente/ajuste/", GerenteAjusteAPIView.as_view(), name="pontuacao_gerente_ajuste"),
    path("gerente/config/", GerenteConfigAPIView.as_view(), name="pontuacao_gerente_config"),
]
