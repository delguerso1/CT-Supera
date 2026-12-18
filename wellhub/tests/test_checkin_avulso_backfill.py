"""Check-in Wellhub com/sem reserva, already-validated e backfill."""

from datetime import datetime, time, timedelta
from io import StringIO
from unittest.mock import MagicMock, patch

from django.core.management import call_command
from django.test import TestCase, override_settings
from django.utils import timezone
from rest_framework.test import APIClient

from ct.models import CentroDeTreinamento
from turmas.models import DiaSemana, Turma
from usuarios.models import Usuario
from wellhub.client import WellhubAPIError
from wellhub.models import (
    CadastroWellhub,
    WellhubBooking,
    WellhubCheckinAvulso,
    WellhubGymConfig,
    WellhubSlot,
    WellhubTurmaConfig,
    WellhubWebhookEvent,
)
from wellhub.services.checkins import handle_checkin_occurred


def _payload(user_id, *, booking_number=None, nome="Ana Silva", timestamp=None):
    event_data = {
        "gym_id": 438,
        "user": {"unique_token": user_id, "name": nome, "email": f"{user_id}@test.com"},
        "gym": {"id": 438},
        "location": {},
    }
    if booking_number:
        event_data["booking"] = {"booking_number": booking_number}
    if timestamp:
        event_data["timestamp"] = timestamp
    return {"event_type": "checkin", "event_data": event_data}


@override_settings(WELLHUB_API_KEY="test-key", WELLHUB_GYM_ID=438)
class WellhubCheckinAvulsoTests(TestCase):
    def setUp(self):
        self.ct = CentroDeTreinamento.objects.create(nome="Praia de Itaipuaçu")
        WellhubGymConfig.objects.create(ct=self.ct, gym_id=438, ativo=True)
        sex, _ = DiaSemana.objects.get_or_create(nome="Sexta-feira")
        self.turma7 = Turma.objects.create(
            ct=self.ct, horario=time(7, 0), capacidade_maxima=20, ativo=True
        )
        self.turma8 = Turma.objects.create(
            ct=self.ct, horario=time(8, 0), capacidade_maxima=20, ativo=True
        )
        self.turma19 = Turma.objects.create(
            ct=self.ct, horario=time(19, 0), capacidade_maxima=20, ativo=True
        )
        for turma in (self.turma7, self.turma8, self.turma19):
            turma.dias_semana.set([sex])
            WellhubTurmaConfig.objects.create(
                turma=turma,
                wellhub_class_id=f"class-{turma.horario.hour}",
                publicar_wellhub=True,
            )
        self.hoje = timezone.localdate()
        self.tz = timezone.get_current_timezone()
        self.slot7 = self._slot(self.turma7)
        self.slot8 = self._slot(self.turma8)
        self.slot19 = self._slot(self.turma19)
        self.cadastro = CadastroWellhub.objects.create(
            wellhub_user_id="1001", first_name="Ana", last_name="Silva"
        )
        self.booking = WellhubBooking.objects.create(
            wellhub_booking_id="BK-1",
            slot=self.slot7,
            cadastro=self.cadastro,
            status="confirmed",
        )

    def _slot(self, turma):
        occur = timezone.make_aware(datetime.combine(self.hoje, turma.horario), self.tz)
        return WellhubSlot.objects.create(
            turma=turma,
            data_aula=self.hoje,
            occur_date=occur,
            wellhub_slot_id=f"slot-{turma.id}-{self.hoje}",
            total_capacity=5,
            opens_at=occur - timedelta(days=2),
            closes_at=occur - timedelta(minutes=10),
        )

    def _em(self, hora, minuto=0):
        return timezone.make_aware(
            datetime.combine(self.hoje, time(hora, minuto)), self.tz
        )

    def _mock_client(self, mock_cls, side_effect=None):
        client = MagicMock()
        client.configured = True
        client.gym_id = 438
        if side_effect is not None:
            client.validate_access.side_effect = side_effect
        else:
            client.validate_access.return_value = {"results": {"user": {}}}
        mock_cls.return_value = client
        return client

    @patch("wellhub.services.checkins.WellhubClient")
    def test_par_checkin_e_booking_occurred_vincula_uma_vez(self, mock_cls):
        # 1º evento: checkin puro (sem booking_number) valida e vincula pelo token.
        self._mock_client(mock_cls)
        acao, _ = handle_checkin_occurred(
            _payload("1001"), occurred_at=self._em(7, 4)
        )
        self.assertEqual(acao, "linked_booking")
        self.booking.refresh_from_db()
        self.assertTrue(self.booking.checkin_validado)

        # 2º evento: checkin-booking-occurred revalida e recebe already validated.
        self._mock_client(
            mock_cls,
            side_effect=WellhubAPIError(
                "Wellhub API POST /access/v1/validate → HTTP 400",
                status_code=400,
                body={"errors": [{"message": "Check-In already validated"}]},
            ),
        )
        acao, _ = handle_checkin_occurred(
            _payload("1001", booking_number="BK-1"), occurred_at=self._em(7, 4)
        )
        self.assertEqual(acao, "already_linked")
        self.assertEqual(WellhubCheckinAvulso.objects.count(), 0)

    @patch("wellhub.services.checkins.WellhubClient")
    def test_already_validated_isolado_vincula_reserva(self, mock_cls):
        self._mock_client(
            mock_cls,
            side_effect=WellhubAPIError(
                "HTTP 400",
                status_code=400,
                body="Check-In already validated",
            ),
        )
        acao, _ = handle_checkin_occurred(
            _payload("1001", booking_number="BK-1"), occurred_at=self._em(7, 5)
        )
        self.assertEqual(acao, "linked_booking")
        self.booking.refresh_from_db()
        self.assertTrue(self.booking.checkin_validado)
        self.assertEqual(
            self.booking.checkin_validate_response, {"already_validated": True}
        )

    @patch("wellhub.services.checkins.WellhubClient")
    def test_checkin_sem_reserva_cria_avulso_com_turma_inferida(self, mock_cls):
        self._mock_client(mock_cls)
        acao, _ = handle_checkin_occurred(
            _payload("2002", nome="Bia Souza"), occurred_at=self._em(8, 7)
        )
        self.assertEqual(acao, "avulso_criado")
        avulso = WellhubCheckinAvulso.objects.get()
        self.assertEqual(avulso.turma, self.turma8)
        self.assertEqual(avulso.slot, self.slot8)
        self.assertEqual(avulso.ct, self.ct)
        self.assertEqual(avulso.data, self.hoje)

    @patch("wellhub.services.checkins.WellhubClient")
    def test_timestamp_epoch_no_payload(self, mock_cls):
        # Produção: timestamp epoch (segundos). Django 5 não tem timezone.utc.
        self._mock_client(mock_cls)
        payload = _payload(
            "2002", nome="Bia Souza", timestamp=int(self._em(8, 7).timestamp())
        )
        acao, _ = handle_checkin_occurred(payload)
        self.assertEqual(acao, "avulso_criado")
        avulso = WellhubCheckinAvulso.objects.get()
        self.assertEqual(avulso.turma, self.turma8)
        self.assertEqual(avulso.data, self.hoje)

    @patch("wellhub.services.checkins.WellhubClient")
    def test_checkin_0905_vincula_aula_das_08_janela_oficial(self, mock_cls):
        # Aula 08:00-09:00; janela oficial vai até término+30 = 09:30.
        self._mock_client(mock_cls)
        acao, _ = handle_checkin_occurred(
            _payload("3003", nome="Caio Lima"), occurred_at=self._em(9, 5)
        )
        self.assertEqual(acao, "avulso_criado")
        avulso = WellhubCheckinAvulso.objects.get()
        self.assertEqual(avulso.turma, self.turma8)
        self.assertEqual(avulso.slot, self.slot8)
        self.assertEqual(avulso.ct, self.ct)

    @patch("wellhub.services.checkins.WellhubClient")
    def test_checkin_durante_aula_tem_prioridade_sobre_a_seguinte(self, mock_cls):
        # 07:45 é durante a aula das 07:00 (e dentro da janela da das 08:00):
        # a regra antiga ±30min do início jogava para a aula seguinte.
        self._mock_client(mock_cls)
        acao, _ = handle_checkin_occurred(
            _payload("2002", nome="Bia Souza"), occurred_at=self._em(7, 45)
        )
        self.assertEqual(acao, "avulso_criado")
        avulso = WellhubCheckinAvulso.objects.get()
        self.assertEqual(avulso.turma, self.turma7)
        self.assertEqual(avulso.slot, self.slot7)

    @patch("wellhub.services.checkins.WellhubClient")
    def test_bordas_da_janela_oficial(self, mock_cls):
        self._mock_client(mock_cls)
        casos = [
            # (hora, minuto, turma esperada ou None)
            (6, 30, self.turma7),    # início-30 exato: dentro
            (6, 29, None),           # 1 min antes da janela: fora
            (9, 30, self.turma8),    # término+30 exato: dentro
            (9, 31, None),           # 1 min depois da janela: fora
            (18, 35, self.turma19),  # antes da aula das 19:00, na janela
            (19, 45, self.turma19),  # durante/depois do início, na janela
            (20, 30, self.turma19),  # término (20:00) +30 exato: dentro
            (20, 31, None),
        ]
        for i, (hora, minuto, turma_esperada) in enumerate(casos):
            with self.subTest(hora=hora, minuto=minuto):
                acao, _ = handle_checkin_occurred(
                    _payload(f"5{i:03d}", nome=f"Aluno {i}"),
                    occurred_at=self._em(hora, minuto),
                )
                self.assertEqual(acao, "avulso_criado")
                avulso = WellhubCheckinAvulso.objects.get(
                    wellhub_user_id=f"5{i:03d}"
                )
                self.assertEqual(avulso.turma, turma_esperada)
                self.assertEqual(avulso.ct, self.ct)

    @patch("wellhub.services.checkins.WellhubClient")
    def test_dia_sem_slot_fica_avulso_sem_turma(self, mock_cls):
        self._mock_client(mock_cls)
        amanha = self._em(8, 5) + timedelta(days=1)
        acao, _ = handle_checkin_occurred(
            _payload("3003", nome="Caio Lima"), occurred_at=amanha
        )
        self.assertEqual(acao, "avulso_criado")
        avulso = WellhubCheckinAvulso.objects.get()
        self.assertIsNone(avulso.turma)
        self.assertIsNone(avulso.slot)
        self.assertEqual(avulso.ct, self.ct)

    @patch("wellhub.services.checkins.WellhubClient")
    def test_reserva_manda_mesmo_durante_outra_aula(self, mock_cls):
        # Reserva é da aula das 07:00; check-in às 08:10 (durante a das
        # 08:00) continua vinculado à reserva, sem criar avulso.
        self._mock_client(mock_cls)
        acao, _ = handle_checkin_occurred(
            _payload("1001", booking_number="BK-1"), occurred_at=self._em(8, 10)
        )
        self.assertEqual(acao, "linked_booking")
        self.booking.refresh_from_db()
        self.assertTrue(self.booking.checkin_validado)
        self.assertEqual(WellhubCheckinAvulso.objects.count(), 0)

    @patch("wellhub.services.checkins.WellhubClient")
    def test_duplicidade_nao_duplica_avulso(self, mock_cls):
        self._mock_client(mock_cls)
        handle_checkin_occurred(_payload("2002", nome="Bia Souza"), occurred_at=self._em(8, 7))
        acao, _ = handle_checkin_occurred(
            _payload("2002", nome="Bia Souza"), occurred_at=self._em(8, 7)
        )
        self.assertEqual(acao, "avulso_existente")
        self.assertEqual(WellhubCheckinAvulso.objects.count(), 1)

    @override_settings(ALLOWED_HOSTS=["testserver"], SECURE_SSL_REDIRECT=False)
    @patch("wellhub.services.checkins.WellhubClient")
    def test_avulso_visivel_professor_gerente_e_nao_aluno(self, mock_cls):
        self._mock_client(mock_cls)
        handle_checkin_occurred(_payload("2002", nome="Bia Souza"), occurred_at=self._em(8, 7))
        professor = Usuario.objects.create_user(
            username="prof_avulso", password="x", tipo="professor",
            first_name="Prof", email="prof@test.com", cpf="11111111111",
        )
        gerente = Usuario.objects.create_user(
            username="ger_avulso", password="x", tipo="gerente",
            first_name="Ger", email="ger@test.com", cpf="33333333333",
        )
        aluno = Usuario.objects.create_user(
            username="alu_avulso", password="x", tipo="aluno",
            first_name="Alu", email="alu@test.com", cpf="22222222222", ativo=True,
        )
        client = APIClient()

        client.force_authenticate(user=professor)
        resp = client.get(f"/api/wellhub/checkins-avulsos/?ct_id={self.ct.id}")
        self.assertEqual(resp.status_code, 200)
        self.assertEqual(len(resp.data), 1)
        self.assertEqual(resp.data[0]["cadastro_nome"], "Bia Souza")
        self.assertEqual(resp.data[0]["turma"], self.turma8.id)

        # Lista de presença da turma inferida inclui o avulso confirmado.
        resp = client.get(f"/api/funcionarios/verificar-checkin/{self.turma8.id}/")
        self.assertEqual(resp.status_code, 200)
        avulsos = [a for a in resp.data["alunos"] if a["tipo"] == "wellhub_avulso"]
        self.assertEqual(len(avulsos), 1)
        self.assertTrue(avulsos[0]["checkin_realizado"])
        self.assertTrue(avulsos[0]["sem_reserva"])

        # Gerente: cadastro aparece no filtro do mês/semana só pelo avulso.
        client.force_authenticate(user=gerente)
        mes = self.hoje.strftime("%Y-%m")
        resp = client.get(f"/api/wellhub/cadastros/?mes={mes}")
        self.assertEqual(resp.status_code, 200)
        nomes = [c["nome_completo"] for c in resp.data]
        self.assertIn("Bia Souza", nomes)
        bia = next(c for c in resp.data if c["nome_completo"] == "Bia Souza")
        self.assertEqual(len(bia["checkins_avulsos"]), 1)
        self.assertIsNotNone(bia["ultimo_checkin_avulso"])

        client.force_authenticate(user=aluno)
        resp = client.get("/api/wellhub/checkins-avulsos/")
        self.assertEqual(resp.status_code, 403)

    @patch("wellhub.services.checkins.WellhubClient")
    def test_reprocessar_evento_com_inferencia_mudada_repara_avulso(self, mock_cls):
        # Bugbot PR #42: mesmo evento, chave muda (hora -> slot) não pode
        # tentar inserir segundo avulso com o mesmo evento.
        self._mock_client(mock_cls)
        evento = WellhubWebhookEvent.objects.create(
            event_id="evt-muda-inferencia",
            event_type="checkin",
            payload=_payload("2002", nome="Bia Souza"),
            processed=True,
        )
        handle_checkin_occurred(
            _payload("2002", nome="Bia Souza"),
            evento=evento,
            occurred_at=self._em(9, 31),
        )
        avulso = WellhubCheckinAvulso.objects.get()
        self.assertIsNone(avulso.turma)

        acao, _ = handle_checkin_occurred(
            _payload("2002", nome="Bia Souza"),
            evento=evento,
            occurred_at=self._em(8, 7),
        )
        self.assertEqual(acao, "avulso_vinculado_turma")
        self.assertEqual(WellhubCheckinAvulso.objects.count(), 1)
        avulso.refresh_from_db()
        self.assertEqual(avulso.turma, self.turma8)
        self.assertEqual(avulso.slot, self.slot8)

    def _avulso_existente(self, *, slot, turma, quando, chave):
        cadastro = CadastroWellhub.objects.create(
            wellhub_user_id="2002", first_name="Bia", last_name="Souza"
        )
        return WellhubCheckinAvulso.objects.create(
            cadastro=cadastro,
            ct=self.ct,
            turma=turma,
            slot=slot,
            data=self.hoje,
            checkin_em=quando,
            wellhub_user_id="2002",
            gym_id=438,
            chave_idempotencia=chave,
        )

    def test_reprocessamento_corrige_turma_errada_e_e_idempotente(self):
        # Estado deixado pela regra antiga: 07:45 preso à aula das 08:00.
        avulso = self._avulso_existente(
            slot=self.slot8,
            turma=self.turma8,
            quando=self._em(7, 45),
            chave=f"2002:{self.hoje.isoformat()}:ct:{self.ct.id}:slot:{self.slot8.id}",
        )
        acao, _ = handle_checkin_occurred(
            _payload("2002", nome="Bia Souza"),
            occurred_at=self._em(7, 45),
            validate=False,
        )
        self.assertEqual(acao, "avulso_corrigido_turma")
        self.assertEqual(WellhubCheckinAvulso.objects.count(), 1)
        avulso.refresh_from_db()
        self.assertEqual(avulso.turma, self.turma7)
        self.assertEqual(avulso.slot, self.slot7)

        # Segunda passada: nada muda, nada duplica.
        acao, _ = handle_checkin_occurred(
            _payload("2002", nome="Bia Souza"),
            occurred_at=self._em(7, 45),
            validate=False,
        )
        self.assertEqual(acao, "avulso_existente")
        self.assertEqual(WellhubCheckinAvulso.objects.count(), 1)

    def test_reprocessamento_vincula_sem_turma_na_janela_oficial(self):
        # Estado antigo: 09:05 sem turma; híbrida vincula à aula das 08:00.
        avulso = self._avulso_existente(
            slot=None,
            turma=None,
            quando=self._em(9, 5),
            chave=f"2002:{self.hoje.isoformat()}:ct:{self.ct.id}:hora:09",
        )
        acao, _ = handle_checkin_occurred(
            _payload("2002", nome="Bia Souza"),
            occurred_at=self._em(9, 5),
            validate=False,
        )
        self.assertEqual(acao, "avulso_vinculado_turma")
        self.assertEqual(WellhubCheckinAvulso.objects.count(), 1)
        avulso.refresh_from_db()
        self.assertEqual(avulso.turma, self.turma8)
        self.assertEqual(avulso.slot, self.slot8)

    def _evento(self, event_id, payload, *, processed, error="", quando=None):
        evento = WellhubWebhookEvent.objects.create(
            event_id=event_id,
            event_type="checkin-booking-occurred" if "booking" in str(payload) else "checkin",
            payload=payload,
            processed=processed,
            error_message=error,
        )
        if quando is not None:
            WellhubWebhookEvent.objects.filter(pk=evento.pk).update(criado_em=quando)
            evento.refresh_from_db()
        return evento

    def test_backfill_dry_run_e_apply_idempotente(self):
        # Reserva com already-validated não processado + avulso processado +
        # evento com erro real (404) que deve ser pulado.
        self._evento(
            "evt-booking",
            _payload("1001", booking_number="BK-1"),
            processed=False,
            error="HTTP 400 Check-In already validated",
            quando=self._em(7, 4),
        )
        self._evento(
            "evt-avulso",
            _payload("2002", nome="Bia Souza"),
            processed=True,
            quando=self._em(8, 7),
        )
        self._evento(
            "evt-erro",
            _payload("4004", nome="Duda Reis"),
            processed=False,
            error="HTTP 404 Check-In not found",
            quando=self._em(8, 10),
        )

        saida = StringIO()
        call_command("recuperar_checkins_wellhub", stdout=saida)
        texto = saida.getvalue()
        self.assertIn("DRY-RUN", texto)
        self.assertIn("Reservas vinculadas agora: 1", texto)
        self.assertIn("Avulsos criados: 1", texto)
        self.assertIn("Pulados (sem validação comprovada): 1", texto)
        # Dry-run não grava nada.
        self.booking.refresh_from_db()
        self.assertFalse(self.booking.checkin_validado)
        self.assertEqual(WellhubCheckinAvulso.objects.count(), 0)

        saida = StringIO()
        call_command("recuperar_checkins_wellhub", "--apply", stdout=saida)
        self.booking.refresh_from_db()
        self.assertTrue(self.booking.checkin_validado)
        self.assertEqual(WellhubCheckinAvulso.objects.count(), 1)
        self.assertTrue(
            WellhubWebhookEvent.objects.get(event_id="evt-booking").processed
        )

        # Segunda aplicação: idempotente, sem duplicar.
        saida = StringIO()
        call_command("recuperar_checkins_wellhub", "--apply", stdout=saida)
        texto = saida.getvalue()
        self.assertIn("Avulsos criados: 0", texto)
        self.assertEqual(WellhubCheckinAvulso.objects.count(), 1)

    def test_recorte_por_data_do_checkin_bate_com_estado_final(self):
        # Evento gravado no dia seguinte, mas check-in (timestamp) de hoje
        # 09:05: o recorte --desde/--ate de hoje inclui o evento e o estado
        # final (filtrado pela data do avulso) mostra o mesmo avulso.
        self._evento(
            "evt-atrasado",
            _payload(
                "2002",
                nome="Bia Souza",
                timestamp=int(self._em(9, 5).timestamp()),
            ),
            processed=True,
            quando=self._em(9, 5) + timedelta(days=1),
        )
        saida = StringIO()
        call_command(
            "recuperar_checkins_wellhub",
            "--apply",
            "--desde",
            self.hoje.isoformat(),
            "--ate",
            self.hoje.isoformat(),
            stdout=saida,
        )
        texto = saida.getvalue()
        self.assertIn("Eventos de check-in no recorte: 1", texto)
        self.assertIn("Avulsos criados: 1", texto)
        self.assertIn("Com turma: 1", texto)
        avulso = WellhubCheckinAvulso.objects.get()
        self.assertEqual(avulso.data, self.hoje)
        self.assertEqual(avulso.turma, self.turma8)
