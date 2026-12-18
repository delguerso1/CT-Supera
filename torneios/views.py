from rest_framework import status
from rest_framework.permissions import AllowAny
from rest_framework.response import Response
from rest_framework.views import APIView

from usuarios.permissions import IsStaffCT

from .models import EventoTorneio, FotoPodio, Placar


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


def _serializar_evento(evento):
    return {
        "id": evento.id,
        "nome": evento.nome,
        "data": evento.data.isoformat(),
        "ano": evento.data.year,
        "descricao": evento.descricao,
        "status": evento.status,
        "status_display": evento.get_status_display(),
    }


class EventosTorneioAPIView(APIView):
    """Lista pública de torneios anunciados por ano; cadastro só do gerente."""

    def get_permissions(self):
        if self.request.method == "GET":
            return [AllowAny()]
        from usuarios.permissions import IsGerente

        return [IsGerente()]

    def get(self, request):
        eventos = EventoTorneio.objects.exclude(status="cancelado")
        ano = request.query_params.get("ano")
        if ano:
            try:
                eventos = eventos.filter(data__year=int(ano))
            except (TypeError, ValueError):
                return Response(
                    {"detail": "Ano inválido."}, status=status.HTTP_400_BAD_REQUEST
                )
        return Response([_serializar_evento(e) for e in eventos])

    def post(self, request):
        from datetime import date as _date

        nome = str(request.data.get("nome") or "").strip()
        try:
            data_evento = _date.fromisoformat(str(request.data.get("data"))[:10])
        except (TypeError, ValueError):
            data_evento = None
        status_evento = str(request.data.get("status") or "anunciado")
        if not nome or data_evento is None:
            return Response(
                {"detail": "Nome e data do torneio são obrigatórios."},
                status=status.HTTP_400_BAD_REQUEST,
            )
        if status_evento not in dict(EventoTorneio.STATUS_CHOICES):
            return Response(
                {"detail": "Status inválido."}, status=status.HTTP_400_BAD_REQUEST
            )
        evento = EventoTorneio.objects.create(
            nome=nome,
            data=data_evento,
            descricao=str(request.data.get("descricao") or "").strip(),
            status=status_evento,
            criado_por=request.user,
        )
        return Response(_serializar_evento(evento), status=status.HTTP_201_CREATED)
