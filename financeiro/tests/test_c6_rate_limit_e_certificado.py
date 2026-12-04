import json
import subprocess
import tempfile
from datetime import datetime, timedelta, timezone
from decimal import Decimal
from pathlib import Path
from unittest.mock import patch

from django.core import mail
from django.core.management import call_command
from django.core.management.base import CommandError
from django.test import SimpleTestCase, TestCase, override_settings
from django.utils import timezone as dj_timezone
from rest_framework.test import APIClient

from financeiro.c6_certificate import ALERT_WITHIN_DAYS, days_until, evaluate_certificate
from financeiro.c6_client import (
    C6_MTLS_LOG_MESSAGE,
    C6BankClient,
    C6BankConfigurationError,
    C6BankMethodNotAllowedError,
    C6BankTooManyRequestsError,
    C6RateLimiter,
    C6SharedRateLimiter,
    c6_rate_limit_lock_path,
    _INTERACTIVE_RETRY_BUDGET,
    _INTERACTIVE_RETRY_CAP,
    c6_client,
    c6_sync_calls,
)
from financeiro.models import Mensalidade, TransacaoC6Bank
from financeiro.views import MENSAGEM_PAGAMENTOS_INDISPONIVEIS, MENSAGEM_TENTE_NOVAMENTE
from usuarios.models import Usuario


class _Response:
    def __init__(self, status_code, payload=None, headers=None):
        self.status_code = status_code
        self._payload = {} if payload is None else payload
        self.headers = headers or {}
        self.text = json.dumps(self._payload)
        self.content = self.text.encode()

    def json(self):
        return self._payload


class C6RateLimiterTests(SimpleTestCase):
    def test_cem_chamadas_ficam_em_quatro_por_segundo(self):
        sleeps = []
        clock = {"t": 0.0}

        def monotonic():
            return clock["t"]

        def sleep(seconds):
            sleeps.append(seconds)
            clock["t"] += seconds

        limiter = C6RateLimiter(4, sleep=sleep, clock=monotonic)
        for _ in range(100):
            limiter.acquire()

        self.assertEqual(len(sleeps), 99)
        self.assertAlmostEqual(sum(sleeps), 99 * 0.25, places=6)
        self.assertLessEqual(limiter.requests_per_second, 4)

    def test_duas_instancias_dividem_quatro_por_segundo(self):
        sleeps = []
        clock = {"t": 1_000.0}

        def sleep(seconds):
            sleeps.append(seconds)
            clock["t"] += seconds

        with tempfile.TemporaryDirectory() as tmp:
            path = Path(tmp) / "c6.lock"
            primeiro = C6SharedRateLimiter(4, sleep=sleep, clock=lambda: clock["t"], path=path)
            segundo = C6SharedRateLimiter(4, sleep=sleep, clock=lambda: clock["t"], path=path)
            primeiro.acquire()
            segundo.acquire()
            primeiro.acquire()
        self.assertEqual(sleeps, [0.25, 0.25])

    def test_lock_padrao_fica_em_var_do_projeto(self):
        with tempfile.TemporaryDirectory() as tmp:
            with override_settings(C6_BANK_RATE_LIMIT_DIR="", BASE_DIR=tmp):
                path = c6_rate_limit_lock_path()
            self.assertEqual(
                path,
                Path(tmp) / "var" / "c6_rate_limit" / "ct-supera-c6-rate.lock",
            )
            self.assertTrue(path.parent.is_dir())


class C6Retry429Tests(SimpleTestCase):
    def _client(self):
        client = C6BankClient()
        client._access_token = None
        client._access_token_deadline = 0.0
        return client

    def _run(self, responses, callback):
        calls = []
        sleeps = []

        def fake_request(method, url, **kwargs):
            calls.append((method, url, kwargs.get("headers")))
            if not responses:
                raise AssertionError(f"chamada HTTP extra: {method} {url}")
            return responses.pop(0)

        client = self._client()
        with override_settings(C6_BANK_REQUESTS_PER_SECOND=1000, C6_BANK_429_MAX_RETRIES=3):
            with patch("financeiro.c6_client.requests.request", side_effect=fake_request), \
                    patch("financeiro.c6_client.time.sleep", side_effect=lambda seconds: sleeps.append(seconds)), \
                    patch("financeiro.c6_client.cache.get", return_value=None), \
                    patch("financeiro.c6_client.cache.set"):
                result = callback(client)
        return result, calls, sleeps

    def test_429_repete_com_retry_after_e_reusa_o_token(self):
        responses = [
            _Response(200, {"access_token": "tok-run", "expires_in": 3600}),
            _Response(429, {"title": "Muitas requisições"}, {"Retry-After": "2"}),
            _Response(200, {"status": "ATIVA", "txid": "abc"}),
            _Response(200, {"status": "ATIVA", "txid": "def"}),
        ]

        def call(client):
            return client.get_pix_payment_status("abc"), client.get_pix_payment_status("def")

        (first, second), calls, sleeps = self._run(responses, call)

        self.assertEqual(first["txid"], "abc")
        self.assertEqual(second["txid"], "def")
        auth = [url for _method, url, _headers in calls if url.rstrip("/").endswith("/v1/auth")]
        pix = [url for _method, url, headers in calls if "/cob/" in url]
        self.assertEqual(len(auth), 1)
        self.assertEqual(len(pix), 3)
        self.assertTrue(all(headers.get("Authorization") == "Bearer tok-run" for _m, url, headers in calls if "/cob/" in url))
        self.assertIn(2.0, sleeps)

    def test_429_sem_retry_after_usa_backoff(self):
        responses = [
            _Response(200, {"access_token": "tok-run", "expires_in": 3600}),
            _Response(429, {"title": "Muitas requisições"}),
            _Response(200, {"status": "ATIVA"}),
        ]
        _result, _calls, sleeps = self._run(
            responses,
            lambda client: client.get_pix_payment_status("abc"),
        )
        self.assertIn(1.0, sleeps)

    def test_429_persistente_levanta_too_many_requests(self):
        responses = [
            _Response(200, {"access_token": "tok-run", "expires_in": 3600}),
            _Response(429, {"title": "Muitas requisições"}),
            _Response(429, {"title": "Muitas requisições"}),
            _Response(429, {"title": "Muitas requisições"}),
            _Response(429, {"title": "Muitas requisições"}),
        ]
        def call(client):
            with self.assertRaises(C6BankTooManyRequestsError):
                client.get_pix_payment_status("abc")

        _result, calls, _sleeps = self._run(responses, call)
        auth = [url for _method, url, _headers in calls if url.rstrip("/").endswith("/v1/auth")]
        pix = [url for _method, url, _headers in calls if "/cob/" in url]
        self.assertEqual(len(auth), 1)
        self.assertEqual(len(pix), 4)

    def test_retry_after_longo_nao_passa_de_5s_nem_de_10s_no_total(self):
        responses = [
            _Response(200, {"access_token": "tok-run", "expires_in": 3600}),
            _Response(429, {"title": "Muitas requisições"}, {"Retry-After": "120"}),
            _Response(429, {"title": "Muitas requisições"}, {"Retry-After": "120"}),
            _Response(429, {"title": "Muitas requisições"}, {"Retry-After": "120"}),
        ]

        def call(client):
            with self.assertRaises(C6BankTooManyRequestsError):
                client.get_pix_payment_status("abc")

        _result, _calls, sleeps = self._run(responses, call)
        esperas = [s for s in sleeps if s >= 1]
        self.assertEqual(esperas, [_INTERACTIVE_RETRY_CAP, _INTERACTIVE_RETRY_CAP])
        self.assertLessEqual(sum(esperas), _INTERACTIVE_RETRY_BUDGET)

    def test_sync_pode_esperar_mais_que_o_pedido_web(self):
        responses = [
            _Response(200, {"access_token": "tok-run", "expires_in": 3600}),
            _Response(429, {"title": "Muitas requisições"}, {"Retry-After": "12"}),
            _Response(200, {"status": "ATIVA"}),
        ]

        def call(client):
            with c6_sync_calls():
                return client.get_pix_payment_status("abc")

        _result, _calls, sleeps = self._run(responses, call)
        self.assertIn(12.0, sleeps)

    def test_retry_after_zero_repete_na_hora(self):
        responses = [
            _Response(200, {"access_token": "tok-run", "expires_in": 3600}),
            _Response(429, {"title": "Muitas requisições"}, {"Retry-After": "0"}),
            _Response(200, {"status": "ATIVA", "txid": "abc"}),
        ]
        result, calls, sleeps = self._run(
            responses,
            lambda client: client.get_pix_payment_status("abc"),
        )
        self.assertEqual(result["txid"], "abc")
        pix = [url for _method, url, _headers in calls if "/cob/" in url]
        self.assertEqual(len(pix), 2)
        self.assertNotIn(5.0, sleeps)


class C6InvalidClientTests(SimpleTestCase):
    def test_405_invalid_client_nao_e_metodo_nao_permitido(self):
        response = _Response(
            405,
            {
                "error": "invalid_client",
                "error_description": "MTLS authentication failed",
            },
        )
        with self.assertLogs("financeiro.c6_client", level="ERROR") as logs:
            error = c6_client._parse_rfc7807_error(response)
        self.assertIsInstance(error, C6BankConfigurationError)
        self.assertNotIsInstance(error, C6BankMethodNotAllowedError)
        self.assertEqual(error.status, 405)
        self.assertIn("MTLS authentication failed", error.detail)
        self.assertTrue(any(C6_MTLS_LOG_MESSAGE in message for message in logs.output))

    def test_401_com_mtls_authentication_failed(self):
        response = _Response(
            401,
            {
                "type": "https://developers.c6bank.com.br/v1/error/invalid_client",
                "title": "invalid_client",
                "detail": "MTLS authentication failed",
                "status": 401,
            },
        )
        error = c6_client._parse_rfc7807_error(response)
        self.assertIsInstance(error, C6BankConfigurationError)
        self.assertEqual(error.status, 401)

    def test_405_real_continua_metodo_nao_permitido(self):
        response = _Response(
            405,
            {
                "type": "https://developers.c6bank.com.br/v1/error/method_not_allowed",
                "title": "Método não permitido",
                "status": 405,
            },
        )
        error = c6_client._parse_rfc7807_error(response)
        self.assertIsInstance(error, C6BankMethodNotAllowedError)
        self.assertNotIsInstance(error, C6BankConfigurationError)


class C6CertificateTests(SimpleTestCase):
    def setUp(self):
        mail.outbox.clear()
    @classmethod
    def setUpClass(cls):
        super().setUpClass()
        cls._tmp = tempfile.TemporaryDirectory()
        cls.cert = Path(cls._tmp.name) / "cert.pem"
        key = Path(cls._tmp.name) / "cert.key"
        subprocess.run(
            [
                "openssl", "req", "-x509", "-newkey", "rsa:2048", "-nodes",
                "-keyout", str(key),
                "-out", str(cls.cert),
                "-subj", "/CN=c6-test",
                "-days", "90",
            ],
            check=True,
            capture_output=True,
        )

    @classmethod
    def tearDownClass(cls):
        cls._tmp.cleanup()
        super().tearDownClass()

    def test_days_until_no_limite_de_30_dias(self):
        not_after = datetime(2026, 12, 31, tzinfo=timezone.utc)
        self.assertEqual(days_until(not_after, datetime(2026, 12, 1, tzinfo=timezone.utc)), 30)
        self.assertEqual(days_until(not_after, datetime(2026, 11, 30, tzinfo=timezone.utc)), 31)
        self.assertEqual(ALERT_WITHIN_DAYS, 30)

    def test_le_not_after_do_certificado_gerado(self):
        not_after, days = evaluate_certificate(self.cert)
        self.assertGreater(days, ALERT_WITHIN_DAYS)
        self.assertEqual(not_after.tzinfo, timezone.utc)

    @override_settings(
        EMAIL_BACKEND="django.core.mail.backends.locmem.EmailBackend",
        ADMINS=[("Secretaria", "secretaria@example.com")],
    )
    def test_comando_ok_quando_faltam_mais_de_30_dias(self):
        with override_settings(C6_BANK_CERT_PATH=str(self.cert)):
            call_command("check_c6_certificate")
        self.assertEqual(len(mail.outbox), 0)

    @override_settings(
        EMAIL_BACKEND="django.core.mail.backends.locmem.EmailBackend",
        ADMINS=[("Secretaria", "secretaria@example.com")],
    )
    def test_comando_alerta_e_email_quando_faltam_10_dias(self):
        not_after, _days = evaluate_certificate(self.cert)
        frozen = not_after - timedelta(days=10, hours=2)
        with override_settings(C6_BANK_CERT_PATH=str(self.cert)):
            with patch("financeiro.c6_certificate._utcnow", return_value=frozen):
                with self.assertLogs(
                    "financeiro.management.commands.check_c6_certificate",
                    level="ERROR",
                ) as logs:
                    with self.assertRaises(CommandError):
                        call_command("check_c6_certificate")
        self.assertTrue(any("vence em 10 dia" in message for message in logs.output))
        self.assertEqual(len(mail.outbox), 1)
        self.assertEqual(mail.outbox[0].to, ["secretaria@example.com"])

    @override_settings(
        EMAIL_BACKEND="django.core.mail.backends.locmem.EmailBackend",
        ADMINS=[("Secretaria", "secretaria@example.com")],
    )
    def test_comando_certificado_expirado(self):
        not_after, _days = evaluate_certificate(self.cert)
        frozen = not_after + timedelta(days=1)
        with override_settings(C6_BANK_CERT_PATH=str(self.cert)):
            with patch("financeiro.c6_certificate._utcnow", return_value=frozen):
                with self.assertLogs(
                    "financeiro.management.commands.check_c6_certificate",
                    level="ERROR",
                ) as logs:
                    with self.assertRaises(CommandError):
                        call_command("check_c6_certificate")
        self.assertTrue(any(C6_MTLS_LOG_MESSAGE in message for message in logs.output))
        self.assertEqual(len(mail.outbox), 1)

    @override_settings(
        EMAIL_BACKEND="django.core.mail.backends.locmem.EmailBackend",
        ADMINS=[],
    )
    def test_sem_admins_so_loga_e_sai_com_erro(self):
        not_after, _days = evaluate_certificate(self.cert)
        frozen = not_after - timedelta(days=5)
        with override_settings(C6_BANK_CERT_PATH=str(self.cert)):
            with patch("financeiro.c6_certificate._utcnow", return_value=frozen):
                with self.assertLogs(
                    "financeiro.management.commands.check_c6_certificate",
                    level="ERROR",
                ) as logs:
                    with self.assertRaises(CommandError):
                        call_command("check_c6_certificate")
        self.assertTrue(any("ADMINS não configurado" in message for message in logs.output))
        self.assertEqual(len(mail.outbox), 0)

    def test_arquivo_ausente_sai_com_erro(self):
        missing = str(Path(self._tmp.name) / "nao-existe.crt")
        with override_settings(C6_BANK_CERT_PATH=missing):
            with self.assertRaises(CommandError):
                call_command("check_c6_certificate")


def _vencimento_atrasado():
    hoje = dj_timezone.localdate()
    if hoje.day >= 10:
        return datetime(hoje.year, hoje.month, 10).date()
    ano = hoje.year if hoje.month > 1 else hoje.year - 1
    mes = hoje.month - 1 if hoje.month > 1 else 12
    return datetime(ano, mes, 10).date()


class PagamentoIndisponivelViewTests(TestCase):
    def setUp(self):
        self.aluno = Usuario.objects.create_user(
            username="15892884759",
            password="Aluno123!",
            tipo="aluno",
            first_name="Aluno",
            last_name="Boleto",
            email="aluno.boleto@test.com",
            cpf="15892884759",
            is_active=True,
            ativo=True,
            valor_mensalidade=Decimal("160.00"),
            dia_vencimento=10,
        )
        self.mensalidade = Mensalidade.objects.create(
            aluno=self.aluno,
            valor=Decimal("160.00"),
            data_vencimento=_vencimento_atrasado(),
            status="atrasado",
        )
        self.api = APIClient()
        self.api.force_authenticate(user=self.aluno)
        self.erro = C6BankConfigurationError(
            type_uri="https://developers.c6bank.com.br/v1/error/invalid_client",
            title="Autenticação mTLS inválida",
            status=405,
            detail="MTLS authentication failed",
        )

    def test_gerar_boleto_nao_fala_em_metodo_http(self):
        with patch("financeiro.views.c6_client.create_bank_slip", side_effect=self.erro):
            with self.assertLogs("financeiro.views", level="ERROR") as logs:
                response = self.api.post(
                    f"/api/financeiro/mensalidades/{self.mensalidade.id}/gerar-boleto/"
                )
        self.assertEqual(response.status_code, 503)
        self.assertEqual(response.data["error"], MENSAGEM_PAGAMENTOS_INDISPONIVEIS)
        self.assertNotIn("método HTTP", response.data["error"].lower())
        self.assertTrue(any(C6_MTLS_LOG_MESSAGE in message for message in logs.output))

    @override_settings(C6_BANK_CHAVE_PIX="chave-teste")
    def test_gerar_pix_mostra_a_mesma_mensagem(self):
        with patch("financeiro.views.c6_client.create_pix_payment", side_effect=self.erro):
            response = self.api.post(f"/api/financeiro/pix/gerar/{self.mensalidade.id}/")
        self.assertEqual(response.status_code, 503)
        self.assertEqual(response.data["error"], MENSAGEM_PAGAMENTOS_INDISPONIVEIS)

    @override_settings(C6_BANK_CHAVE_PIX="chave-teste")
    def test_gerar_pix_pede_para_tentar_novamente_no_429(self):
        erro = C6BankTooManyRequestsError(
            type_uri="https://developers.c6bank.com.br/v1/error/too_many_requests",
            title="Muitas requisições",
            status=429,
        )
        with patch("financeiro.views.c6_client.create_pix_payment", side_effect=erro):
            response = self.api.post(f"/api/financeiro/pix/gerar/{self.mensalidade.id}/")
        self.assertEqual(response.status_code, 429)
        self.assertEqual(response.data["error"], MENSAGEM_TENTE_NOVAMENTE)

    def test_sync_pix_aborta_na_primeira_falha_de_mtls(self):
        for indice in (1, 2):
            TransacaoC6Bank.objects.create(
                mensalidade=self.mensalidade,
                tipo="pix",
                valor=Decimal("160.00"),
                status="pendente",
                txid=f"txid-sync-mtls-{indice}",
                data_expiracao=dj_timezone.now() + timedelta(hours=1),
            )
        chamadas = []

        def falha(txid):
            chamadas.append(txid)
            raise self.erro

        with patch("financeiro.c6_pix_sync.c6_client.get_pix_payment_status", side_effect=falha):
            with self.assertLogs(
                "financeiro.management.commands.sincronizar_pix_c6",
                level="ERROR",
            ) as logs:
                with self.assertRaises(CommandError):
                    call_command("sincronizar_pix_c6")
        self.assertEqual(len(chamadas), 1)
        self.assertEqual(sum(C6_MTLS_LOG_MESSAGE in message for message in logs.output), 1)
