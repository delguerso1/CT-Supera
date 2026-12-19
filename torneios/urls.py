from django.urls import path

from .views import (
    ConfirmarInscricaoAPIView,
    EventoTorneioDetalheAPIView,
    EventosTorneioAPIView,
    FotosPodioAPIView,
    InscricaoPixAPIView,
    InscricaoPixStatusAPIView,
    InscricoesEventoAPIView,
    MinhasInscricoesAPIView,
    PlacaresAPIView,
)

urlpatterns = [
    path("placares/", PlacaresAPIView.as_view(), name="torneios_placares_api"),
    path("eventos/", EventosTorneioAPIView.as_view(), name="torneios_eventos_api"),
    path("eventos/<int:evento_id>/", EventoTorneioDetalheAPIView.as_view(), name="torneios_evento_detalhe_api"),
    path(
        "eventos/<int:evento_id>/inscricoes/",
        InscricoesEventoAPIView.as_view(),
        name="torneios_evento_inscricoes_api",
    ),
    path("inscricoes/minhas/", MinhasInscricoesAPIView.as_view(), name="torneios_minhas_inscricoes_api"),
    path(
        "inscricoes/<int:inscricao_id>/pix/",
        InscricaoPixAPIView.as_view(),
        name="torneios_inscricao_pix_api",
    ),
    path(
        "inscricoes/<int:inscricao_id>/pix/status/",
        InscricaoPixStatusAPIView.as_view(),
        name="torneios_inscricao_pix_status_api",
    ),
    path(
        "inscricoes/<int:inscricao_id>/confirmar/",
        ConfirmarInscricaoAPIView.as_view(),
        name="torneios_inscricao_confirmar_api",
    ),
    path("hall-da-fama/", FotosPodioAPIView.as_view(), name="torneios_hall_da_fama_api"),
]
