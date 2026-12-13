from rest_framework import status
from rest_framework.permissions import AllowAny
from rest_framework.response import Response
from rest_framework.views import APIView

from usuarios.permissions import IsStaffCT

from .models import FotoPodio, Placar


def _serializar(placar):
    return {
        "categoria": placar.categoria,
        "jogo": placar.jogo,
        "pontos_a": placar.pontos_a,
        "pontos_b": placar.pontos_b,
        "sets": placar.sets,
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

        sets = request.data.get("sets")
        if sets is not None:
            try:
                sets = [[int(a), int(b)] for a, b in sets]
            except (TypeError, ValueError):
                return Response({"detail": "Sets inválidos."},
                                status=status.HTTP_400_BAD_REQUEST)
            vencidos_a = sum(1 for a, b in sets if a > b)
            vencidos_b = sum(1 for a, b in sets if b > a)
            valido = (
                len(sets) in (2, 3)
                and all(a >= 0 and b >= 0 and a != b for a, b in sets)
                and max(vencidos_a, vencidos_b) == 2
                and (len(sets) == 2 or (sets[0][0] > sets[0][1]) != (sets[1][0] > sets[1][1]))
            )
            if not valido:
                return Response(
                    {"detail": "Final em melhor de 3 sets: informe 2 sets, ou 3 se empatar 1x1."},
                    status=status.HTTP_400_BAD_REQUEST)
            placar, _ = Placar.objects.update_or_create(
                categoria=categoria, jogo=jogo,
                defaults={"pontos_a": vencidos_a, "pontos_b": vencidos_b,
                          "sets": sets, "atualizado_por": request.user},
            )
            return Response(_serializar(placar))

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
            defaults={"pontos_a": pontos_a, "pontos_b": pontos_b, "sets": None,
                      "atualizado_por": request.user},
        )
        return Response(_serializar(placar))


def _serializar_foto(foto, request):
    return {
        "categoria": foto.categoria,
        "posicao": foto.posicao,
        "foto_url": request.build_absolute_uri(foto.foto.url),
        "atualizado_em": foto.atualizado_em.isoformat(),
    }


class FotosPodioAPIView(APIView):
    """Hall da Fama: leitura pública; envio de foto só de professor/gerente."""

    def get_permissions(self):
        if self.request.method == "GET":
            return [AllowAny()]
        return [IsStaffCT()]

    def get(self, request):
        return Response([_serializar_foto(f, request) for f in FotoPodio.objects.all()])

    def put(self, request):
        categoria = str(request.data.get("categoria") or "").strip()
        try:
            posicao = int(request.data.get("posicao"))
        except (TypeError, ValueError):
            return Response({"detail": "Posição inválida."}, status=status.HTTP_400_BAD_REQUEST)
        arquivo = request.FILES.get("foto")
        if not categoria or posicao not in (1, 2, 3) or not arquivo:
            return Response({"detail": "Categoria, posição (1-3) e foto são obrigatórios."},
                            status=status.HTTP_400_BAD_REQUEST)
        if arquivo.size > 10 * 1024 * 1024:
            return Response({"detail": "Foto maior que 10 MB."}, status=status.HTTP_400_BAD_REQUEST)
        foto, _ = FotoPodio.objects.update_or_create(
            categoria=categoria, posicao=posicao,
            defaults={"foto": arquivo, "atualizado_por": request.user},
        )
        return Response(_serializar_foto(foto, request))
