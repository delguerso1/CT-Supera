from datetime import date, timedelta
from decimal import Decimal

from django.test import TestCase
from rest_framework.test import APIClient

from torneios.models import EventoTorneio, InscricaoDupla
from usuarios.models import Usuario

_seq = [0]


def criar_usuario(tipo="aluno", nome="Pessoa"):
    _seq[0] += 1
    n = _seq[0]
    return Usuario.objects.create_user(
        username=f"{n:011d}",
        cpf=f"{n:011d}",
        email=f"user{n}@example.com",
        password="senha-teste",
        first_name=nome,
        last_name="Teste",
        tipo=tipo,
        ativo=True,
    )


class TorneioInscricaoTests(TestCase):
    def setUp(self):
        self.client = APIClient()
        self.gerente = criar_usuario("gerente", "Gerente")
        self.aluno = criar_usuario("aluno", "Aluno")
        self.hoje = date.today()

    def _criar_evento(self, **extra):
        dados = {
            "nome": "Open de Verão",
            "data": (self.hoje + timedelta(days=20)).isoformat(),
            "prazo_inscricao": (self.hoje + timedelta(days=10)).isoformat(),
            "valor_inscricao": "80.00",
            "publico": "aberto",
            "regras": "Duplas, melhor de 3 sets.",
            "status": "inscricoes_abertas",
        }
        dados.update(extra)
        self.client.force_authenticate(self.gerente)
        resposta = self.client.post("/api/torneios/eventos/", dados, format="json")
        self.client.force_authenticate(None)
        self.assertEqual(resposta.status_code, 201, resposta.data)
        return EventoTorneio.objects.get(id=resposta.data["id"])

    def test_gerente_cria_torneio_com_dados_completos(self):
        evento = self._criar_evento()
        self.assertEqual(evento.publico, "aberto")
        self.assertEqual(evento.valor_inscricao, Decimal("80.00"))
        publico = self.client.get("/api/torneios/eventos/", {"ano": evento.data.year})
        self.assertEqual(publico.status_code, 200)
        self.assertEqual(publico.data[0]["prazo_inscricao"], evento.prazo_inscricao.isoformat())
        self.assertTrue(publico.data[0]["inscricoes_abertas"])

    def test_aluno_se_inscreve_em_torneio_aberto_pelo_gerente(self):
        evento = self._criar_evento(publico="alunos")
        self.client.force_authenticate(self.aluno)
        resposta = self.client.post(
            f"/api/torneios/eventos/{evento.id}/inscricoes/",
            {"atleta2_nome": "Parceiro Silva"},
            format="json",
        )
        self.assertEqual(resposta.status_code, 201, resposta.data)
        self.assertEqual(resposta.data["status"], "pendente")
        self.assertEqual(InscricaoDupla.objects.filter(evento=evento, aluno=self.aluno).count(), 1)

    def test_torneio_so_alunos_recusa_inscricao_publica(self):
        evento = self._criar_evento(publico="alunos")
        resposta = self.client.post(
            f"/api/torneios/eventos/{evento.id}/inscricoes/",
            {
                "atleta1_nome": "Ana",
                "atleta2_nome": "Bia",
                "telefone": "21999999999",
                "email": "dupla@example.com",
                "cpf": "52998224725",
            },
            format="json",
        )
        self.assertEqual(resposta.status_code, 400)
        self.assertIn("só para alunos", resposta.data["detail"])

    def test_torneio_aberto_aceita_dupla_publica_e_gerente_confirma(self):
        evento = self._criar_evento(publico="aberto")
        resposta = self.client.post(
            f"/api/torneios/eventos/{evento.id}/inscricoes/",
            {
                "atleta1_nome": "Ana",
                "atleta2_nome": "Bia",
                "telefone": "21999999999",
                "email": "dupla@example.com",
                "cpf": "52998224725",
            },
            format="json",
        )
        self.assertEqual(resposta.status_code, 201, resposta.data)
        inscricao_id = resposta.data["id"]
        self.client.force_authenticate(self.gerente)
        confirma = self.client.post(f"/api/torneios/inscricoes/{inscricao_id}/confirmar/")
        self.assertEqual(confirma.status_code, 200)
        self.assertEqual(confirma.data["status"], "pago")
