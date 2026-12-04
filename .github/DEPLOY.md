# Deploy em produção (GitHub Actions → Hostinger)

O deploy automático está no workflow [`.github/workflows/deploy.yml`](workflows/deploy.yml).

## Quando roda

| Gatilho | Comportamento |
|--------|----------------|
| **Push na branch `main`** | Executa testes do backend, build do React, `rsync` para o VPS, migrações, `collectstatic`, reinício do `gunicorn` (`systemd`) |
| **Actions → “Deploy CT Supera to Hostinger” → Run workflow** | Mesmo fluxo, sem precisar push |

## Segredos obrigatórios (GitHub)

No repositório: **Settings → Secrets and variables → Actions → New repository secret**

| Nome | Descrição |
|------|-----------|
| `SSH_PRIVATE_KEY` | Chave privada SSH (formato PEM/OpenSSH) com acesso ao servidor |
| `HOST` | IP ou hostname do VPS (ex.: `123.45.67.89`) |
| `USERNAME` | Usuário SSH (ex.: `root`) |
| `DJANGO_SECRET_KEY` | Secret usado só no job de CI para `makemigrations --check` e `manage.py check` |

O ambiente **production** (com URL `https://ctsupera.com.br`) pode exigir aprovação manual se estiver configurado em **Settings → Environments**.

## Servidor (já esperado pelo workflow)

- Código em `/root/ct-supera/`
- Virtualenv em `/root/ct-supera/venv`
- Django com `app.settings_hostinger`
- Serviço systemd `ctsupera`
- Nginx com site configurado (ex.: `nginx_hostinger.conf` no repositório)
- Endpoint de saúde testado: `http://localhost:8001/api/status/` ou `https://ctsupera.com.br/api/status/`

O `.env` **não** é sobrescrito pelo deploy (está no `rsync --exclude`).

## Rollback

Use o workflow [`.github/workflows/rollback.yml`](workflows/rollback.yml) (manual). Ele restaura o último tarball em `/root/backups/` ou um backup informado.

## CI em PRs

O workflow [`.github/workflows/test.yml`](workflows/test.yml) roda em **pull requests** para `main` / `develop` e em push em `develop`.

## Certificado mTLS do C6

O workflow de deploy reescreve o crontab do root e já inclui a checagem diária (09:00):

```
0 9 * * * cd /root/ct-supera && /root/ct-supera/venv/bin/python manage.py check_c6_certificate --settings=app.settings_hostinger >> /root/ct-supera/logs/check_c6_certificate.log 2>&1
```

O comando usa o certificado já configurado em `C6_BANK_CERT_PATH` / `C6_BANK_PRODUCTION_CERT_PATH`. Não há migração nem variável obrigatória nova. Para o e-mail de alerta (30 dias ou menos, e certificado vencido), defina no `.env` do servidor `DJANGO_ADMINS=pessoa@ctsupera.com.br` (vários e-mails separados por vírgula). Sem isso, o alerta fica só no log e o comando sai com código 1.

Os arquivos em `certificados/` não vão no git. O rsync do deploy exclui essa pasta e não usa `--delete-excluded`, então o deploy **não apaga** `cert.crt` nem `cert.key` que já estão em `/root/ct-supera/certificados/`. Não remova essa pasta no servidor.

A sincronização PIX/boleto/cartão e as requisições dos workers compartilham um limitador de 4 req/s. O arquivo de `flock` fica em `var/c6_rate_limit/` dentro do projeto (não em `/tmp`: o gunicorn usa `PrivateTmp`). O rsync exclui `var/`, então o deploy não apaga esse estado. Diretório opcional: `C6_BANK_RATE_LIMIT_DIR`. Retentativa de HTTP 429: até 5s por espera e 10s no total nas requisições web; o cron pode esperar mais.

## Checklist antes de subir para `main`

1. `python manage.py migrate` aplicável testado (ou confiar no deploy que roda migrate no servidor)
2. Frontend: `cd ct-supera-frontend && npm run build` localmente
3. Sem credenciais commitadas; `.env` só no servidor

## Primeira vez / novo repositório

1. Criar os segredos acima.
2. Garantir que o VPS já tenha o layout, venv, `systemd` e banco como no ambiente atual.
3. Fazer merge ou push para `main` (ou disparar o workflow manualmente).
