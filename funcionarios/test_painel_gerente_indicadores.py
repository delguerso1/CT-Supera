"""Testes dos indicadores do painel do gerente (Receita Mensal, Ocupação, Atenção)."""
from datetime import date, datetime, time, timedelta
from decimal import Decimal

from django.test import TestCase
from django.utils import timezone
from rest_framework.test import APIClient

from ct.models import CentroDeTreinamento
from financeiro.models import Mensalidade
from turmas.models import DiaSemana, Turma
from usuarios.models import PreCadastro, Usuario

URL = "/api/funcionarios/painel-gerente/indicadores/"


def _mes_deslocado(hoje, meses_atras):
    ano, mes = hoje.year, hoje.month - meses_atras
    while mes <= 0:
        mes += 12
        ano -= 1
    return ano, mes


def _dt_no_mes(ano, mes, dia=15):
    return timezone.make_aware(datetime.combine(date(ano, mes, dia), time(12, 0)))


class PainelGerenteIndicadoresTests(TestCase):
    def setUp(self):
        self.client = APIClient()
        self.hoje = timezone.localdate()
        self.gerente = Usuario.objects.create_user(
            username="gerente.ind",
            password="senha-teste-123",
            tipo="gerente",
            first_name="Gestor",
            email="gerente.ind@test.com",
            cpf="39053344705",
            is_active=True,
            ativo=True,
        )
        self.professor = Usuario.objects.create_user(
            username="prof.ind",
            password="senha-teste-123",
            tipo="professor",
            first_name="Prof",
            email="prof.ind@test.com",
            cpf="15350946056",
            is_active=True,
            ativo=True,
        )
        self.aluno = self._criar_aluno("11144477735", "Aluno Um")
        self.aluno2 = self._criar_aluno("52998224725", "Aluno Dois")

    def _criar_aluno(self, cpf, nome, **kwargs):
        defaults = dict(
            username=cpf,
            password="senha-teste-123",
            tipo="aluno",
            first_name=nome,
            email=f"{cpf}@test.com",
            cpf=cpf,
            is_active=True,
            ativo=True,
            valor_mensalidade=Decimal("150.00"),
            dia_vencimento=10,
            parq_completed=True,
            contrato_aceito=True,
        )
        defaults.update(kwargs)
        return Usuario.objects.create_user(**defaults)

    def _get_como_gerente(self):
        self.client.force_authenticate(user=self.gerente)
        response = self.client.get(URL)
        self.assertEqual(response.status_code, 200)
        return response.data

    # ---------- permissão ----------

    def test_aluno_e_professor_nao_acessam(self):
        for usuario in (self.aluno, self.professor):
            self.client.force_authenticate(user=usuario)
            response = self.client.get(URL)
            self.assertEqual(response.status_code, 403)

    def test_anonimo_nao_acessa(self):
        self.client.force_authenticate(user=None)
        response = self.client.get(URL)
        self.assertIn(response.status_code, (401, 403))

    # ---------- receita mensal ----------

    def test_receita_6_meses_com_mes_zerado_e_fallback_vencimento(self):
        ano_atual, mes_atual = self.hoje.year, self.hoje.month
        ano_2, mes_2 = _mes_deslocado(self.hoje, 2)
        ano_5, mes_5 = _mes_deslocado(self.hoje, 5)
        ano_6, mes_6 = _mes_deslocado(self.hoje, 6)

        # Mês atual: valor_pago (com multa) prevalece sobre o valor base.
        Mensalidade.objects.create(
            aluno=self.aluno,
            valor=Decimal("150.00"),
            valor_pago=Decimal("165.00"),
            data_vencimento=date(ano_atual, mes_atual, 10),
            data_pagamento=_dt_no_mes(ano_atual, mes_atual),
            status="pago",
        )
        # Há 2 meses: sem valor_pago, usa o valor base.
        Mensalidade.objects.create(
            aluno=self.aluno,
            valor=Decimal("150.00"),
            data_vencimento=date(ano_2, mes_2, 10),
            data_pagamento=_dt_no_mes(ano_2, mes_2),
            status="pago",
        )
        # Há 5 meses: baixa manual sem data_pagamento -> mês do vencimento.
        antiga = Mensalidade.objects.create(
            aluno=self.aluno2,
            valor=Decimal("200.00"),
            data_vencimento=date(ano_5, mes_5, 10),
            data_pagamento=_dt_no_mes(ano_5, mes_5),
            status="pago",
        )
        Mensalidade.objects.filter(pk=antiga.pk).update(data_pagamento=None)
        # Fora da janela (há 6 meses): não entra.
        Mensalidade.objects.create(
            aluno=self.aluno2,
            valor=Decimal("999.00"),
            data_vencimento=date(ano_6, mes_6, 10),
            data_pagamento=_dt_no_mes(ano_6, mes_6),
            status="pago",
        )
        # Não paga: não entra na receita.
        Mensalidade.objects.create(
            aluno=self.aluno2,
            valor=Decimal("150.00"),
            data_vencimento=self.hoje + timedelta(days=5),
            status="pendente",
        )

        data = self._get_como_gerente()
        receita = data["receita_mensal"]
        self.assertEqual(len(receita), 6)
        self.assertEqual((receita[-1]["ano"], receita[-1]["mes"]), (ano_atual, mes_atual))
        self.assertEqual((receita[0]["ano"], receita[0]["mes"]), (ano_5, mes_5))

        por_mes = {(m["ano"], m["mes"]): m for m in receita}
        self.assertEqual(por_mes[(ano_atual, mes_atual)]["total"], 165.00)
        self.assertEqual(por_mes[(ano_2, mes_2)]["total"], 150.00)
        self.assertEqual(por_mes[(ano_5, mes_5)]["total"], 200.00)
        # Mês sem pagamento aparece zerado (há 1 mês).
        ano_1, mes_1 = _mes_deslocado(self.hoje, 1)
        self.assertEqual(por_mes[(ano_1, mes_1)]["total"], 0.0)
        self.assertEqual(por_mes[(ano_1, mes_1)]["quantidade"], 0)
        self.assertEqual(data["receita_total_6_meses"], 515.00)

    # ---------- ocupação ----------

    def test_ocupacao_cheia_com_vagas_e_sem_capacidade(self):
        ct = CentroDeTreinamento.objects.create(nome="Praia")
        segunda, _ = DiaSemana.objects.get_or_create(nome="Segunda-feira")
        inativo = self._criar_aluno("98765432100", "Aluno Inativo", ativo=False)

        cheia = Turma.objects.create(
            ct=ct, horario=time(18, 0), capacidade_maxima=2, ativo=True
        )
        cheia.dias_semana.add(segunda)
        cheia.alunos.add(self.aluno, self.aluno2, inativo)

        com_vagas = Turma.objects.create(
            ct=ct, horario=time(19, 0), capacidade_maxima=10, ativo=True
        )
        com_vagas.alunos.add(self.aluno)

        sem_capacidade = Turma.objects.create(
            ct=ct, horario=time(20, 0), capacidade_maxima=0, ativo=True
        )
        sem_capacidade.alunos.add(self.aluno)

        # Turma inativa não aparece.
        Turma.objects.create(ct=ct, horario=time(21, 0), capacidade_maxima=5, ativo=False)

        # Turmas sem alunos ativos ficam escondidas: vazia e só com inativo.
        vazia = Turma.objects.create(
            ct=ct, horario=time(7, 0), capacidade_maxima=10, ativo=True
        )
        so_inativo = Turma.objects.create(
            ct=ct, horario=time(8, 0), capacidade_maxima=10, ativo=True
        )
        so_inativo.alunos.add(inativo)

        data = self._get_como_gerente()
        por_id = {t["id"]: t for t in data["ocupacao_turmas"]}
        self.assertEqual(len(por_id), 3)
        self.assertNotIn(vazia.id, por_id)
        self.assertNotIn(so_inativo.id, por_id)

        turma_cheia = por_id[cheia.id]
        self.assertEqual(turma_cheia["alunos_ativos"], 2)  # inativo não conta
        self.assertEqual(turma_cheia["vagas_disponiveis"], 0)
        self.assertEqual(turma_cheia["percentual_ocupacao"], 100)
        self.assertTrue(turma_cheia["cheia"])
        self.assertEqual(turma_cheia["dias_semana"], ["Segunda-feira"])

        turma_vagas = por_id[com_vagas.id]
        self.assertEqual(turma_vagas["vagas_disponiveis"], 9)
        self.assertEqual(turma_vagas["percentual_ocupacao"], 10)
        self.assertFalse(turma_vagas["cheia"])

        turma_sem = por_id[sem_capacidade.id]
        self.assertFalse(turma_sem["capacidade_definida"])
        self.assertIsNone(turma_sem["vagas_disponiveis"])
        self.assertIsNone(turma_sem["percentual_ocupacao"])
        self.assertFalse(turma_sem["cheia"])

        self.assertEqual(data["precisa_atencao"]["turmas_cheias"], 1)

    def test_ocupacao_vazia_quando_nenhuma_turma_tem_alunos(self):
        ct = CentroDeTreinamento.objects.create(nome="Praia")
        Turma.objects.create(ct=ct, horario=time(18, 0), capacidade_maxima=10, ativo=True)
        Turma.objects.create(ct=ct, horario=time(19, 0), capacidade_maxima=0, ativo=True)

        data = self._get_como_gerente()
        self.assertEqual(data["ocupacao_turmas"], [])
        self.assertEqual(data["precisa_atencao"]["turmas_cheias"], 0)

    # ---------- precisa de atenção ----------

    def test_precisa_atencao_contadores(self):
        # 1 mensalidade atrasada (vencida e não paga); paga vencida não conta.
        Mensalidade.objects.create(
            aluno=self.aluno,
            valor=Decimal("150.00"),
            data_vencimento=self.hoje - timedelta(days=3),
            status="pendente",
        )
        Mensalidade.objects.create(
            aluno=self.aluno2,
            valor=Decimal("150.00"),
            data_vencimento=self.hoje - timedelta(days=3),
            data_pagamento=timezone.now(),
            status="pago",
        )
        # Pré-cadastro pendente conta; ex-aluno pendente não (aba própria).
        PreCadastro.objects.create(
            first_name="Interessado",
            telefone="21999998888",
            email="interessado@test.com",
            status="pendente",
            origem="formulario",
        )
        PreCadastro.objects.create(
            first_name="Ex Aluno",
            telefone="21999997777",
            email="exaluno@test.com",
            status="pendente",
            origem="ex_aluno",
        )
        # Aluno sem PAR-Q e sem contrato; outro só sem contrato.
        self._criar_aluno(
            "12345678909", "Sem Parq", parq_completed=False, contrato_aceito=False
        )
        self._criar_aluno("98765432101", "Sem Contrato", contrato_aceito=False)
        # Inativo sem PAR-Q não entra na base (aluno ativo + conta liberada).
        self._criar_aluno(
            "12312312387", "Inativo Sem Parq", ativo=False, parq_completed=False,
            contrato_aceito=False,
        )

        data = self._get_como_gerente()
        atencao = data["precisa_atencao"]
        self.assertEqual(atencao["mensalidades_atrasadas"], 1)
        self.assertEqual(atencao["precadastros_pendentes"], 1)
        self.assertEqual(atencao["parq_pendente"], 1)
        self.assertEqual(atencao["contrato_pendente"], 2)
        self.assertEqual(atencao["parq_ou_contrato_pendente"], 2)
        self.assertEqual(atencao["turmas_cheias"], 0)
