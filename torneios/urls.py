from django.urls import path

from .views import PlacaresAPIView

urlpatterns = [
    path("placares/", PlacaresAPIView.as_view(), name="torneios_placares_api"),
]
