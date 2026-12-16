from datetime import date
from unittest.mock import MagicMock, patch

from django.test import TestCase

from financeiro.models import Mensalidade
from financeiro.services import criar_mensalidade_ao_vincular_turma
from usuarios.models import Usuario


class MensalidadeReingressoAposVencimentoTests(TestCase):
    def setUp(self):
        self.aluno = Usuario.objects.create_user(
            username="15892884760",
            password="Aluno123!",
            tipo="aluno",
            first_name="Rein",
            last_name="Gresso",
            email="rein@test.com",
            cpf="15892884760",
            dia_vencimento=10,
        )
        self.turma = MagicMock()
        self.turma.ct.sem_financeiro = False

    def _criar(self, **kw):
        with patch("financeiro.services.timezone.localdate", return_value=date(2026, 12, 14)):
            return criar_mensalidade_ao_vincular_turma(self.aluno, self.turma, **kw)

    def test_padrao_pula_para_mes_seguinte(self):
        m = self._criar()
        self.assertEqual((m.data_vencimento.year, m.data_vencimento.month), (2027, 1))

    def test_reingresso_cria_mes_corrente_atrasado(self):
        m = self._criar(manter_mes_corrente=True)
        self.assertEqual((m.data_vencimento.year, m.data_vencimento.month), (2026, 12))
        self.assertEqual(Mensalidade.objects.filter(aluno=self.aluno).count(), 1)
