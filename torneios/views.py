from rest_framework import status
from rest_framework.permissions import AllowAny
from rest_framework.response import Response
from rest_framework.views import APIView

from usuarios.permissions import IsStaffCT

from .models import Placar


def _serializar(placar):
    return {
        "categoria": placar.categoria,
        "jogo": placar.jogo,
        "pontos_a": placar.pontos_a,
        "pontos_b": placar.pontos_b,
        "atualizado_em": placar.atualizado_em.isoformat(),
    }


class PlacaresAPIView(APIView):
    """Leitura pública dos placares; escrita só de professor/gerente."""

    def get_permissions(self):
        if self.request.method == "GET":
            return [AllowAny()]
        return [IsStaffCT()]

    def get(self, request):
        return Response([_serializar(p) for p in Placar.objects.all()])

    def put(self, request):
        categoria = str(request.data.get("categoria") or "").strip()
        try:
            jogo = int(request.data.get("jogo"))
        except (TypeError, ValueError):
            return Response({"detail": "Jogo inválido."}, status=status.HTTP_400_BAD_REQUEST)
        if not categoria or jogo < 1:
            return Response({"detail": "Categoria e jogo são obrigatórios."},
                            status=status.HTTP_400_BAD_REQUEST)

        pontos_a = request.data.get("pontos_a")
        pontos_b = request.data.get("pontos_b")
        if pontos_a is None and pontos_b is None:
            Placar.objects.filter(categoria=categoria, jogo=jogo).delete()
            return Response(status=status.HTTP_204_NO_CONTENT)
        try:
            pontos_a = int(pontos_a)
            pontos_b = int(pontos_b)
        except (TypeError, ValueError):
            return Response({"detail": "Placar inválido."}, status=status.HTTP_400_BAD_REQUEST)
        if pontos_a < 0 or pontos_b < 0 or pontos_a == pontos_b:
            return Response({"detail": "Placar inválido: sem empate e sem pontos negativos."},
                            status=status.HTTP_400_BAD_REQUEST)

        placar, _ = Placar.objects.update_or_create(
            categoria=categoria, jogo=jogo,
            defaults={"pontos_a": pontos_a, "pontos_b": pontos_b,
                      "atualizado_por": request.user},
        )
        return Response(_serializar(placar))
