"""Testes das regras do Desafio CT Supera 2027."""
from datetime import date, datetime, time, timedelta
from decimal import Decimal

from django.test import TestCase
from django.utils import timezone
from rest_framework.test import APIClient

from ct.models import CentroDeTreinamento
from financeiro.models import Mensalidade
from funcionarios.models import Presenca
from turmas.models import Turma
from usuarios.models import Usuario

from . import services
from .models import LancamentoPontuacao

ANO = 2027
_seq = [0]


def criar_usuario(tipo="aluno", nome="Aluno", sobrenome="Teste"):
    _seq[0] += 1
    n = _seq[0]
    return Usuario.objects.create_user(
        username=f"{n:011d}",
        cpf=f"{n:011d}",
        email=f"user{n}@example.com",
        password="senha-teste",
        first_name=nome,
        last_name=sobrenome,
        tipo=tipo,
        ativo=True,
    )


def dt(d):
    return timezone.make_aware(datetime.combine(d, time(10, 0)))


class BasePontuacao(TestCase):
    @classmethod
    def setUpTestData(cls):
        cls.ct = CentroDeTreinamento.objects.create(nome="CT Teste")
        cls.turma = Turma.objects.create(
            ct=cls.ct, horario=time(8, 0), capacidade_maxima=20
        )
        cls.gerente = criar_usuario("gerente", "Gabi", "Gerente")
        cls.professor = criar_usuario("professor", "Paulo", "Professor")

    def aluno(self, nome="Ana", sobrenome="Silva"):
        return criar_usuario("aluno", nome, sobrenome)

    def presenca(self, aluno, data_ref, checkin=False, confirmada=False, ausencia=False):
        return Presenca.objects.create(
            usuario=aluno,
            turma=self.turma,
            data=data_ref,
            checkin_realizado=checkin,
            presenca_confirmada=confirmada,
            ausencia_registrada=ausencia,
        )

    def mensalidade(self, aluno, vencimento, pago_em=None):
        m = Mensalidade(
            aluno=aluno,
            valor=Decimal("150.00"),
            data_vencimento=vencimento,
            status="pago" if pago_em else "pendente",
            data_pagamento=dt(pago_em) if pago_em else None,
        )
        m.save()
        return m

    def total(self, aluno, escopo="turno1"):
        item = services.posicao_no_ranking(aluno.id, escopo)
        return item["pontos"] if item else 0


class TestAula(BasePontuacao):
    def test_aula_completa_7(self):
        aluno = self.aluno()
        self.presenca(aluno, date(ANO, 2, 1), checkin=True, confirmada=True)
        self.assertEqual(self.total(aluno), 7)

    def test_presenca_sem_checkin_2(self):
        aluno = self.aluno()
        self.presenca(aluno, date(ANO, 2, 1), confirmada=True)
        self.assertEqual(self.total(aluno), 2)

    def test_checkin_com_falta_1(self):
        aluno = self.aluno()
        self.presenca(aluno, date(ANO, 2, 1), checkin=True, ausencia=True)
        self.assertEqual(self.total(aluno), 1)

    def test_checkin_dia_fechado_1_via_reconciliacao_idempotente(self):
        aluno = self.aluno()
        # Data passada em relação a "hoje" real do teste: usa reconciliação
        # com hoje simulado dentro da temporada.
        p = self.presenca(aluno, date(ANO, 2, 1), checkin=True)
        self.assertEqual(
            LancamentoPontuacao.objects.filter(aluno=aluno).count(), 0
        )
        criados = services.reconciliar_checkins(hoje=date(ANO, 2, 2))
        self.assertEqual(criados, 1)
        self.assertEqual(self.total(aluno), 1)
        # Idempotente: rodar de novo não duplica.
        self.assertEqual(services.reconciliar_checkins(hoje=date(ANO, 2, 3)), 0)
        self.assertEqual(self.total(aluno), 1)
        self.assertEqual(
            LancamentoPontuacao.objects.filter(referencia_id=p.id).count(), 1
        )

    def test_transicoes_correcao_gerente(self):
        aluno = self.aluno()
        p = self.presenca(aluno, date(ANO, 2, 1), checkin=True, ausencia=True)
        self.assertEqual(self.total(aluno), 1)
        # Gerente corrige falta -> presente: completa até 7.
        p.ausencia_registrada = False
        p.presenca_confirmada = True
        p.save()
        self.assertEqual(self.total(aluno), 7)
        # Corrige presente -> falta: estorna até restar 1 (houve check-in).
        p.presenca_confirmada = False
        p.ausencia_registrada = True
        p.save()
        self.assertEqual(self.total(aluno), 1)
        # De novo presente: volta a 7 sem duplicar indevidamente.
        p.ausencia_registrada = False
        p.presenca_confirmada = True
        p.save()
        self.assertEqual(self.total(aluno), 7)

    def test_correcao_sem_checkin_estorna_ate_zero(self):
        aluno = self.aluno()
        p = self.presenca(aluno, date(ANO, 2, 1), confirmada=True)
        self.assertEqual(self.total(aluno), 2)
        p.presenca_confirmada = False
        p.ausencia_registrada = True
        p.save()
        self.assertEqual(self.total(aluno), 0)

    def test_exclusao_presenca_estorna(self):
        aluno = self.aluno()
        p = self.presenca(aluno, date(ANO, 2, 1), checkin=True, confirmada=True)
        self.assertEqual(self.total(aluno), 7)
        p.delete()
        self.assertEqual(self.total(aluno), 0)

    def test_fora_da_temporada_nao_pontua(self):
        aluno = self.aluno()
        self.presenca(aluno, date(ANO - 1, 12, 1), checkin=True, confirmada=True)
        self.mensalidade(aluno, date(ANO - 1, 12, 10), pago_em=date(ANO - 1, 12, 10))
        self.assertEqual(LancamentoPontuacao.objects.filter(aluno=aluno).count(), 0)

    def test_sincronizacao_repetida_idempotente(self):
        aluno = self.aluno()
        p = self.presenca(aluno, date(ANO, 2, 1), checkin=True, confirmada=True)
        services.sincronizar_presenca(p)
        services.sincronizar_presenca(p)
        self.assertEqual(self.total(aluno), 7)
        self.assertEqual(LancamentoPontuacao.objects.filter(aluno=aluno).count(), 1)


class TestMensalidade(BasePontuacao):
    def test_20_10_0(self):
        a1, a2, a3 = self.aluno("A1"), self.aluno("A2"), self.aluno("A3")
        self.mensalidade(a1, date(ANO, 2, 10), pago_em=date(ANO, 2, 10))
        self.mensalidade(a2, date(ANO, 2, 10), pago_em=date(ANO, 2, 15))
        self.mensalidade(a3, date(ANO, 2, 10), pago_em=date(ANO, 2, 16))
        self.assertEqual(self.total(a1), 20)
        self.assertEqual(self.total(a2), 10)
        self.assertEqual(self.total(a3), 0)

    def test_pendente_nao_pontua_e_baixa_credita(self):
        aluno = self.aluno()
        m = self.mensalidade(aluno, date(ANO, 2, 10))
        self.assertEqual(self.total(aluno), 0)
        m.status = "pago"
        m.data_pagamento = dt(date(ANO, 2, 9))
        m.save()
        self.assertEqual(self.total(aluno), 20)

    def test_reversao_e_exclusao_estornam(self):
        aluno = self.aluno()
        m = self.mensalidade(aluno, date(ANO, 2, 10), pago_em=date(ANO, 2, 10))
        self.assertEqual(self.total(aluno), 20)
        m.status = "pendente"
        m.data_pagamento = None
        m.save()
        self.assertEqual(self.total(aluno), 0)
        m.status = "pago"
        m.data_pagamento = dt(date(ANO, 2, 12))
        m.save()
        self.assertEqual(self.total(aluno), 10)
        m.delete()
        self.assertEqual(self.total(aluno), 0)


class TestTurnosRanking(BasePontuacao):
    def test_turnos_sem_zerar_e_ranking_segundo_so_do_segundo(self):
        veterano = self.aluno("Vera", "Veterana")
        novato = self.aluno("Nico", "Novato")
        # Veterano pontua no 1º turno; novato entra no 2º.
        self.presenca(veterano, date(ANO, 3, 1), checkin=True, confirmada=True)
        self.presenca(novato, date(ANO, 8, 2), checkin=True, confirmada=True)
        self.presenca(veterano, date(ANO, 8, 2), confirmada=True)
        self.assertEqual(self.total(veterano, "turno1"), 7)
        self.assertEqual(self.total(veterano, "turno2"), 2)
        self.assertEqual(self.total(novato, "turno2"), 7)
        # Anual soma os dois turnos (não zera).
        self.assertEqual(self.total(veterano, "anual"), 9)
        self.assertEqual(self.total(novato, "anual"), 7)
        ranking2 = services.ranking("turno2")
        self.assertEqual(ranking2[0]["aluno_id"], novato.id)

    def test_top5_geral_independente_de_centro(self):
        outro_ct = CentroDeTreinamento.objects.create(nome="CT Outro")
        outra_turma = Turma.objects.create(
            ct=outro_ct, horario=time(19, 0), capacidade_maxima=20
        )
        alunos = []
        for i in range(7):
            aluno = self.aluno(f"Aluno{i}", "Top")
            alunos.append(aluno)
            turma = outra_turma if i % 2 else self.turma
            for dia in range(i + 1):
                Presenca.objects.create(
                    usuario=aluno,
                    turma=turma,
                    data=date(ANO, 2, 1) + timedelta(days=dia),
                    checkin_realizado=True,
                    presenca_confirmada=True,
                )
        top5 = services.top_ranking("turno1", limite=5)
        self.assertEqual(len(top5), 5)
        self.assertEqual(top5[0]["aluno_id"], alunos[6].id)
        self.assertEqual(top5[0]["pontos"], 49)
        # Nome seguro no ranking do aluno.
        self.assertEqual(top5[0]["nome"], "Aluno6 T.")

    def test_desempate_presencas_depois_checkins(self):
        a = self.aluno("Aline", "A")
        b = self.aluno("Bruno", "B")
        # Ambos 14 pts: A com 2 aulas completas; B com 7 presenças sem check-in.
        for dia in (1, 2):
            self.presenca(a, date(ANO, 2, dia), checkin=True, confirmada=True)
        for dia in range(1, 8):
            self.presenca(b, date(ANO, 2, dia), confirmada=True)
        ranking = services.ranking("turno1")
        # B tem mais presenças confirmadas (7 > 2): vence o desempate.
        self.assertEqual(ranking[0]["aluno_id"], b.id)
        self.assertEqual(ranking[1]["aluno_id"], a.id)

    def test_desempate_mensalidades_e_faltas(self):
        a = self.aluno("Aline", "A")
        b = self.aluno("Bruno", "B")
        # Mesmos pontos/presenças/check-ins; A pagou até o vencimento,
        # B pagou na tolerância mas compensou com ajuste manual.
        self.presenca(a, date(ANO, 2, 1), checkin=True, confirmada=True)
        self.presenca(b, date(ANO, 2, 1), checkin=True, confirmada=True)
        self.mensalidade(a, date(ANO, 2, 10), pago_em=date(ANO, 2, 10))
        self.mensalidade(b, date(ANO, 2, 10), pago_em=date(ANO, 2, 12))
        services.ajuste_manual(
            gerente=self.gerente, aluno=b, pontos=10, escopo="turno", turno=1,
            motivo="compensação teste", data_ref=date(ANO, 2, 20),
        )
        ranking = services.ranking("turno1")
        self.assertEqual(ranking[0]["pontos"], ranking[1]["pontos"])
        self.assertEqual(ranking[0]["aluno_id"], a.id)


class TestTorneioEBonus(BasePontuacao):
    def test_torneio_valores_so_anual_e_idempotente(self):
        aluno = self.aluno()
        lanc, criado = services.lancar_torneio(
            gerente=self.gerente, aluno=aluno, nome="Torneio de Verão",
            data_torneio=date(ANO, 3, 13), colocacao=0,
        )
        self.assertTrue(criado)
        self.assertEqual(lanc.pontos, 30)
        # Repetir o mesmo lançamento não duplica.
        lanc2, criado2 = services.lancar_torneio(
            gerente=self.gerente, aluno=aluno, nome="Torneio de Verão",
            data_torneio=date(ANO, 3, 13), colocacao=0,
        )
        self.assertFalse(criado2)
        self.assertEqual(lanc2.id, lanc.id)
        self.assertEqual(self.total(aluno, "turno1"), 0)
        self.assertEqual(self.total(aluno, "anual"), 30)

    def test_torneio_podio_totais(self):
        esperado = {1: 60, 2: 50, 3: 40}
        for colocacao, pontos in esperado.items():
            aluno = self.aluno(f"P{colocacao}")
            lanc, _ = services.lancar_torneio(
                gerente=self.gerente, aluno=aluno, nome=f"Torneio {colocacao}",
                data_torneio=date(ANO, 3, 13), colocacao=colocacao,
            )
            self.assertEqual(lanc.pontos, pontos)

    def test_estorno_torneio(self):
        aluno = self.aluno()
        lanc, _ = services.lancar_torneio(
            gerente=self.gerente, aluno=aluno, nome="Torneio X",
            data_torneio=date(ANO, 3, 13), colocacao=1,
        )
        self.assertEqual(self.total(aluno, "anual"), 60)
        services.estornar_lancamento(gerente=self.gerente, lancamento=lanc)
        self.assertEqual(self.total(aluno, "anual"), 0)
        # Estornar de novo é idempotente.
        services.estornar_lancamento(gerente=self.gerente, lancamento=lanc)
        self.assertEqual(self.total(aluno, "anual"), 0)

    def test_torneio_muda_colocacao_sem_duplicar_saldo(self):
        aluno = self.aluno()
        lanc, criado = services.lancar_torneio(
            gerente=self.gerente, aluno=aluno, nome="Torneio Y",
            data_torneio=date(ANO, 3, 13), colocacao=0,
        )
        self.assertTrue(criado)
        self.assertEqual(self.total(aluno, "anual"), 30)

        atualizado, criado2 = services.lancar_torneio(
            gerente=self.gerente, aluno=aluno, nome="Torneio Y",
            data_torneio=date(ANO, 3, 13), colocacao=1,
        )
        self.assertTrue(criado2)
        self.assertNotEqual(atualizado.id, lanc.id)
        self.assertEqual(atualizado.pontos, 60)
        self.assertEqual(self.total(aluno, "anual"), 60)
        # Livro-razão append-only: crédito original, estorno e novo crédito.
        self.assertEqual(
            LancamentoPontuacao.objects.filter(aluno=aluno, tipo="torneio").count(), 2
        )
        self.assertEqual(
            LancamentoPontuacao.objects.filter(aluno=aluno, tipo="estorno").count(), 1
        )

        repetido, criado3 = services.lancar_torneio(
            gerente=self.gerente, aluno=aluno, nome="Torneio Y",
            data_torneio=date(ANO, 3, 13), colocacao=1,
        )
        self.assertFalse(criado3)
        self.assertEqual(repetido.id, atualizado.id)
        self.assertEqual(self.total(aluno, "anual"), 60)

    def test_torneio_relanca_depois_de_estorno(self):
        aluno = self.aluno()
        lanc, _ = services.lancar_torneio(
            gerente=self.gerente, aluno=aluno, nome="Torneio Z",
            data_torneio=date(ANO, 3, 13), colocacao=2,
        )
        services.estornar_lancamento(gerente=self.gerente, lancamento=lanc)
        self.assertEqual(self.total(aluno, "anual"), 0)

        novo, criado = services.lancar_torneio(
            gerente=self.gerente, aluno=aluno, nome="Torneio Z",
            data_torneio=date(ANO, 3, 13), colocacao=2,
        )
        self.assertTrue(criado)
        self.assertNotEqual(novo.id, lanc.id)
        self.assertEqual(novo.pontos, 50)
        self.assertEqual(self.total(aluno, "anual"), 50)

        repetido, criado2 = services.lancar_torneio(
            gerente=self.gerente, aluno=aluno, nome="Torneio Z",
            data_torneio=date(ANO, 3, 13), colocacao=2,
        )
        self.assertFalse(criado2)
        self.assertEqual(repetido.id, novo.id)
        self.assertEqual(self.total(aluno, "anual"), 50)

        # Original permanece no ledger; o relançamento não reabre a linha antiga.
        lanc.refresh_from_db()
        self.assertEqual(lanc.pontos, 50)
        self.assertEqual(
            LancamentoPontuacao.objects.filter(aluno=aluno, tipo="torneio").count(), 2
        )

    def _mensalidades_em_dia(self, aluno, meses):
        for mes in meses:
            venc = date(ANO, mes, 10)
            self.mensalidade(aluno, venc, pago_em=venc)

    def test_bonus_proporcional_teto_minimo(self):
        ano_todo = self.aluno("Ano", "Todo")
        self._mensalidades_em_dia(ano_todo, range(1, 13))
        bonus = services.bonus_anual(ano_todo.id, hoje=date(ANO, 12, 20))
        self.assertEqual(bonus["pontos"], 60)
        self.assertEqual(bonus["status"], "provisorio")

        julho = self.aluno("Julio", "Novo")
        self._mensalidades_em_dia(julho, range(7, 13))
        self.assertEqual(
            services.bonus_anual(julho.id, hoje=date(ANO, 12, 20))["pontos"], 30
        )

        outubro = self.aluno("Otavio", "Novo")
        self._mensalidades_em_dia(outubro, range(10, 13))
        self.assertEqual(
            services.bonus_anual(outubro.id, hoje=date(ANO, 12, 20))["pontos"], 15
        )

        poucos = self.aluno("Paulo", "Poucos")
        self._mensalidades_em_dia(poucos, [11, 12])
        bonus_poucos = services.bonus_anual(poucos.id, hoje=date(ANO, 12, 20))
        self.assertEqual(bonus_poucos["pontos"], 0)
        self.assertEqual(bonus_poucos["status"], "aguardando_minimo")

    def test_bonus_perde_com_atraso_e_so_anual(self):
        aluno = self.aluno()
        self._mensalidades_em_dia(aluno, [1, 2, 3])
        # Abril pago fora da tolerância: perde o bônus inteiro.
        self.mensalidade(aluno, date(ANO, 4, 10), pago_em=date(ANO, 4, 20))
        bonus = services.bonus_anual(aluno.id, hoje=date(ANO, 5, 1))
        self.assertEqual(bonus["status"], "perdido")
        self.assertEqual(bonus["pontos"], 0)

        outro = self.aluno("Beto", "Bonus")
        self._mensalidades_em_dia(outro, [1, 2, 3])
        # Bônus entra no anual, não no turno.
        self.assertEqual(self.total(outro, "turno1"), 60)  # 3 x 20 mensais
        anual = services.posicao_no_ranking(outro.id, "anual", hoje=date(ANO, 4, 1))
        self.assertEqual(anual["pontos"], 60 + 15)
        self.assertEqual(anual["bonus_anual"]["status"], "provisorio")


class TestPermissoesAPI(BasePontuacao):
    def setUp(self):
        self.client = APIClient()
        self.aluno = self.aluno("Ana", "Silva")
        self.presenca(self.aluno, date(ANO, 2, 1), checkin=True, confirmada=True)

    def test_aluno_ve_proprio_desafio_e_extrato(self):
        self.client.force_authenticate(self.aluno)
        resp = self.client.get("/api/pontuacao/meu/")
        self.assertEqual(resp.status_code, 200)
        self.assertEqual(resp.data["competicao"]["nome"], "Desafio CT Supera 2027")
        self.assertEqual(resp.data["competicao"]["premio_turno"], "")
        self.assertEqual(resp.data["extrato"]["total"], 1)
        self.assertEqual(len(resp.data["extrato"]["itens"]), 1)
        self.assertEqual(resp.data["extrato"]["itens"][0]["pontos"], 7)

    def test_extrato_paginado_dez_por_pagina(self):
        for i in range(23):
            LancamentoPontuacao.objects.create(
                aluno=self.aluno,
                temporada_ano=ANO,
                escopo=LancamentoPontuacao.ESCOPO_TURNO,
                turno=1,
                tipo=LancamentoPontuacao.TIPO_AJUSTE,
                pontos=1,
                data_referencia=date(ANO, 3, 1),
                descricao=f"Ajuste {i}",
                chave_idempotencia=f"teste-paginacao-{self.aluno.id}-{i}",
            )
        self.client.force_authenticate(self.aluno)
        # 23 ajustes + 1 aula do setUp = 24 lançamentos -> 3 páginas (10/10/4).
        p1 = self.client.get("/api/pontuacao/meu/")
        self.assertEqual(p1.data["extrato"]["total"], 24)
        self.assertEqual(p1.data["extrato"]["total_paginas"], 3)
        self.assertEqual(p1.data["extrato"]["pagina"], 1)
        self.assertEqual(len(p1.data["extrato"]["itens"]), 10)
        p3 = self.client.get("/api/pontuacao/meu/?extrato_pagina=3")
        self.assertEqual(p3.data["extrato"]["pagina"], 3)
        self.assertEqual(len(p3.data["extrato"]["itens"]), 4)
        ids_p1 = {i["id"] for i in p1.data["extrato"]["itens"]}
        ids_p3 = {i["id"] for i in p3.data["extrato"]["itens"]}
        self.assertFalse(ids_p1 & ids_p3)
        # Página fora do intervalo cai na última válida; inválida, na primeira.
        fora = self.client.get("/api/pontuacao/meu/?extrato_pagina=99")
        self.assertEqual(fora.data["extrato"]["pagina"], 3)
        invalida = self.client.get("/api/pontuacao/meu/?extrato_pagina=abc")
        self.assertEqual(invalida.data["extrato"]["pagina"], 1)

    def test_aluno_nao_acessa_gerente_nem_ranking_completo(self):
        self.client.force_authenticate(self.aluno)
        self.assertEqual(self.client.get("/api/pontuacao/gerente/").status_code, 403)
        self.assertEqual(
            self.client.get("/api/pontuacao/ranking/?escopo=turno1&completo=1").status_code,
            403,
        )
        self.assertEqual(
            self.client.post(
                "/api/pontuacao/gerente/ajuste/",
                {"aluno_id": self.aluno.id, "pontos": 100, "motivo": "x"},
                format="json",
            ).status_code,
            403,
        )

    def test_professor_nao_altera_pontos(self):
        self.client.force_authenticate(self.professor)
        self.assertEqual(self.client.get("/api/pontuacao/meu/").status_code, 403)
        self.assertEqual(
            self.client.post(
                "/api/pontuacao/gerente/torneio/",
                {
                    "aluno_id": self.aluno.id,
                    "nome": "Torneio X",
                    "data": f"{ANO}-03-13",
                    "colocacao": 1,
                },
                format="json",
            ).status_code,
            403,
        )
        # Resumo público do ranking é permitido.
        resp = self.client.get("/api/pontuacao/ranking/?escopo=turno1")
        self.assertEqual(resp.status_code, 200)
        self.assertEqual(resp.data["ranking"][0]["nome"], "Ana S.")

    def test_gerente_fluxos(self):
        self.client.force_authenticate(self.gerente)
        resp = self.client.get("/api/pontuacao/gerente/")
        self.assertEqual(resp.status_code, 200)
        self.assertEqual(resp.data["ranking_turno1"][0]["nome"], "Ana Silva")

        resp = self.client.post(
            "/api/pontuacao/gerente/torneio/",
            {
                "aluno_id": self.aluno.id,
                "nome": "Torneio de Verão",
                "data": f"{ANO}-03-13",
                "colocacao": 2,
            },
            format="json",
        )
        self.assertEqual(resp.status_code, 201)
        self.assertEqual(resp.data["pontos"], 50)
        self.assertFalse(resp.data["duplicado"])

        resp = self.client.post(
            "/api/pontuacao/gerente/torneio/",
            {
                "aluno_id": self.aluno.id,
                "nome": "Torneio de Verão",
                "data": f"{ANO}-03-13",
                "colocacao": 2,
            },
            format="json",
        )
        self.assertEqual(resp.status_code, 200)
        self.assertTrue(resp.data["duplicado"])
        self.assertEqual(resp.data["pontos"], 50)

        resp = self.client.post(
            "/api/pontuacao/gerente/torneio/",
            {
                "aluno_id": self.aluno.id,
                "nome": "Torneio de Verão",
                "data": f"{ANO}-03-13",
                "colocacao": 1,
            },
            format="json",
        )
        self.assertEqual(resp.status_code, 201)
        self.assertFalse(resp.data["duplicado"])
        self.assertEqual(resp.data["pontos"], 60)
        self.assertEqual(self.total(self.aluno, "anual"), 67)

        # Ajuste sem motivo é recusado; com motivo, auditado.
        resp = self.client.post(
            "/api/pontuacao/gerente/ajuste/",
            {"aluno_id": self.aluno.id, "pontos": 5, "escopo": "turno", "turno": 1},
            format="json",
        )
        self.assertEqual(resp.status_code, 400)
        resp = self.client.post(
            "/api/pontuacao/gerente/ajuste/",
            {
                "aluno_id": self.aluno.id,
                "pontos": 5,
                "escopo": "turno",
                "turno": 1,
                "motivo": "Correção combinada",
            },
            format="json",
        )
        self.assertEqual(resp.status_code, 201)

        resp = self.client.put(
            "/api/pontuacao/gerente/config/",
            {"premio_turno": "Camisa do CT", "premio_anual": ""},
            format="json",
        )
        self.assertEqual(resp.status_code, 200)
        self.assertEqual(resp.data["premio_turno"], "Camisa do CT")

    def test_anonimo_sem_acesso(self):
        self.assertIn(self.client.get("/api/pontuacao/meu/").status_code, (401, 403))


class TestEventosEPublico(BasePontuacao):
    def setUp(self):
        self.client = APIClient()
        self.aluno = self.aluno("Ana", "Silva")
        self.presenca(self.aluno, date(ANO, 2, 1), checkin=True, confirmada=True)

    def test_publico_2027_sem_eventos_estado_vazio(self):
        resp = self.client.get(f"/api/pontuacao/publico/?ano={ANO}")
        self.assertEqual(resp.status_code, 200)
        self.assertEqual(resp.data["eventos"], [])
        self.assertEqual(resp.data["competicao"]["nome"], "Desafio CT Supera 2027")
        self.assertEqual(resp.data["top5_turno"][0]["nome"], "Ana S.")

    def test_gerente_cadastra_evento_e_aparece_publico(self):
        self.client.force_authenticate(self.aluno)
        resp = self.client.post(
            "/api/torneios/eventos/",
            {"nome": "Torneio de Verão", "data": f"{ANO}-03-13"},
            format="json",
        )
        self.assertEqual(resp.status_code, 403)

        self.client.force_authenticate(self.gerente)
        resp = self.client.post(
            "/api/torneios/eventos/",
            {
                "nome": "Torneio de Verão",
                "data": f"{ANO}-03-13",
                "descricao": "Categorias a anunciar",
                "status": "inscricoes_abertas",
            },
            format="json",
        )
        self.assertEqual(resp.status_code, 201)
        evento_id = resp.data["id"]

        self.client.force_authenticate(user=None)
        resp = self.client.get(f"/api/torneios/eventos/?ano={ANO}")
        self.assertEqual(len(resp.data), 1)
        self.assertEqual(resp.data[0]["nome"], "Torneio de Verão")
        resp = self.client.get("/api/torneios/eventos/?ano=2026")
        self.assertEqual(resp.data, [])
        resp = self.client.get(f"/api/pontuacao/publico/?ano={ANO}")
        self.assertEqual(len(resp.data["eventos"]), 1)

        # Participação lançada a partir do evento vale 30 + pódio, só anual.
        self.client.force_authenticate(self.gerente)
        resp = self.client.post(
            "/api/pontuacao/gerente/torneio/",
            {"aluno_id": self.aluno.id, "evento_id": evento_id, "colocacao": 1},
            format="json",
        )
        self.assertEqual(resp.status_code, 201)
        self.assertEqual(resp.data["pontos"], 60)
        self.assertEqual(self.total(self.aluno, "anual"), 67)
