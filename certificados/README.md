# Certificados mTLS do C6 Bank

Estes arquivos **não entram no git**. Eles ficam apenas no servidor, na pasta do projeto.

Produção (quando `C6_BANK_ENVIRONMENT=production`):

- `certificados/Producao/cert.crt`
- `certificados/Producao/cert.key`

Sandbox:

- `certificados/Sandbox/certificado.crt`
- `certificados/Sandbox/chave.key`

Os caminhos podem ser outros se `C6_BANK_PRODUCTION_CERT_PATH` e `C6_BANK_PRODUCTION_KEY_PATH` (ou os equivalentes de sandbox) apontarem para outro lugar.

O deploy por rsync **exclui** `certificados/` e não usa `--delete-excluded`. Apagar estes arquivos do repositório não remove os que já estão em `/root/ct-supera/certificados/` no servidor. Não apague essa pasta no servidor no momento do deploy.
