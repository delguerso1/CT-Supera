from django.urls import path

from .views import EventosTorneioAPIView, FotosPodioAPIView, PlacaresAPIView

urlpatterns = [
    path("placares/", PlacaresAPIView.as_view(), name="torneios_placares_api"),
    path("eventos/", EventosTorneioAPIView.as_view(), name="torneios_eventos_api"),
    path("hall-da-fama/", FotosPodioAPIView.as_view(), name="torneios_hall_da_fama_api"),
]
