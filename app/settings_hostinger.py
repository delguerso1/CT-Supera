"""
Configurações de produção para Hostinger
"""

import os

from app.env_loader import BASE_DIR, load_project_env

# Carrega as variáveis de ambiente do arquivo .env na raiz do projeto
load_project_env()

# SECURITY WARNING: keep the secret key used in production secret!
SECRET_KEY = os.getenv('DJANGO_SECRET_KEY')

# SECURITY WARNING: don't run with debug turned on in production!
DEBUG = False

# Configuração de hosts permitidos para produção
ALLOWED_HOSTS = [
    os.getenv('DOMAIN_NAME', 'ctsupera.com.br'),
    'www.ctsupera.com.br',
    os.getenv('SERVER_IP', '72.60.145.13'),
    'localhost',
    '127.0.0.1',
]

# Application definition
INSTALLED_APPS = [
    'django.contrib.admin',
    'django.contrib.auth',
    'django.contrib.contenttypes',
    'django.contrib.sessions',
    'django.contrib.messages',
    'django.contrib.staticfiles',
    'usuarios.apps.UsuariosConfig',
    'alunos',
    'turmas',
    'ct',
    'funcionarios',
    'financeiro',
    'wellhub',
    'torneios',
    'pontuacao.apps.PontuacaoConfig',
    'rest_framework',
    'rest_framework.authtoken',
    'corsheaders',
]

MIDDLEWARE = [
    'corsheaders.middleware.CorsMiddleware',
    'financeiro.middleware.MensalidadeMesViradoMiddleware',
    'django.middleware.security.SecurityMiddleware',
    'whitenoise.middleware.WhiteNoiseMiddleware',  # Para servir arquivos estáticos
    'django.contrib.sessions.middleware.SessionMiddleware',
    'django.middleware.common.CommonMiddleware',
    'django.middleware.csrf.CsrfViewMiddleware',
    'django.contrib.auth.middleware.AuthenticationMiddleware',
    'django.contrib.messages.middleware.MessageMiddleware',
    'django.middleware.clickjacking.XFrameOptionsMiddleware',
]

# Configurações de CORS para produção
CORS_ALLOWED_ORIGINS = [
    f"https://{os.getenv('DOMAIN_NAME', 'ctsupera.com.br')}",
    f"http://{os.getenv('DOMAIN_NAME', 'ctsupera.com.br')}",
    "https://www.ctsupera.com.br",
    "http://www.ctsupera.com.br",
]

# ⚠️ IMPORTANTE: Em produção, NUNCA use CORS_ALLOW_ALL_ORIGINS = True
# Isso é uma vulnerabilidade de segurança crítica!
# CORS_ALLOW_ALL_ORIGINS = False  # Padrão seguro

CORS_ALLOW_CREDENTIALS = True

CORS_ALLOW_METHODS = [
    'DELETE',
    'GET',
    'OPTIONS',
    'PATCH',
    'POST',
    'PUT',
]

CORS_ALLOW_HEADERS = [
    'accept',
    'accept-encoding',
    'authorization',
    'content-type',
    'dnt',
    'origin',
    'user-agent',
    'x-csrftoken',
    'x-requested-with',
]

# Atrás do Nginx com TLS: o Gunicorn recebe HTTP; este header indica HTTPS ao cliente.
# O nginx deve enviar: proxy_set_header X-Forwarded-Proto $scheme;
SECURE_PROXY_SSL_HEADER = ('HTTP_X_FORWARDED_PROTO', 'https')

# Configurações de segurança para produção
SECURE_BROWSER_XSS_FILTER = True
SECURE_CONTENT_TYPE_NOSNIFF = True
SECURE_SSL_REDIRECT = os.getenv('SECURE_SSL_REDIRECT', 'False').lower() == 'true'
SESSION_COOKIE_SECURE = os.getenv('SESSION_COOKIE_SECURE', 'True').lower() == 'true'
CSRF_COOKIE_SECURE = os.getenv('CSRF_COOKIE_SECURE', 'True').lower() == 'true'
SECURE_HSTS_SECONDS = 31536000
SECURE_HSTS_INCLUDE_SUBDOMAINS = True
SECURE_HSTS_PRELOAD = True
X_FRAME_OPTIONS = 'DENY'

# Configurações de CSRF para produção
CSRF_TRUSTED_ORIGINS = [
    f"https://{os.getenv('DOMAIN_NAME', 'ctsupera.com.br')}",
    "https://www.ctsupera.com.br",
    f"http://{os.getenv('DOMAIN_NAME', 'ctsupera.com.br')}",  # Apenas se não estiver usando SSL
    "http://www.ctsupera.com.br",  # Apenas se não estiver usando SSL
]

# Configurações do REST Framework
REST_FRAMEWORK = {
    'DEFAULT_AUTHENTICATION_CLASSES': [
        'rest_framework.authentication.TokenAuthentication',
        'rest_framework.authentication.SessionAuthentication',
    ],
    'DEFAULT_PERMISSION_CLASSES': [
        'rest_framework.permissions.IsAuthenticated',
    ],
    'DEFAULT_PAGINATION_CLASS': 'rest_framework.pagination.PageNumberPagination',
    'PAGE_SIZE': 10,
    'NUM_PROXIES': 1,  # só o nginx na frente: throttle usa o IP que ele acrescentou, não o forjado pelo cliente
        'DEFAULT_THROTTLE_RATES': {
        'login': '10/min',
        'recuperacao_senha': '5/min',
        'primeiro_acesso': '5/min',
    },
}

ROOT_URLCONF = 'app.urls'

TEMPLATES = [
    {
        'BACKEND': 'django.template.backends.django.DjangoTemplates',
        'DIRS': [BASE_DIR / 'templates'],
        'APP_DIRS': True,
        'OPTIONS': {
            'context_processors': [
                'django.template.context_processors.debug',
                'django.template.context_processors.request',
                'django.contrib.auth.context_processors.auth',
                'django.contrib.messages.context_processors.messages',
                'django.template.context_processors.static',
            ],
        },
    },
]

WSGI_APPLICATION = 'app.wsgi.application'

# Configuração do banco de dados PostgreSQL (Hostinger)
DATABASES = {
    'default': {
        'ENGINE': 'django.db.backends.postgresql',
        'NAME': os.getenv('POSTGRES_DB_NAME', 'ctsupera'),
        'USER': os.getenv('POSTGRES_DB_USER', 'ctsupera'),
        'PASSWORD': os.getenv('POSTGRES_DB_PASSWORD', ''),
        'HOST': os.getenv('POSTGRES_DB_HOST', 'localhost'),
        'PORT': os.getenv('POSTGRES_DB_PORT', '5432'),
    }
}

# Password validation
AUTH_PASSWORD_VALIDATORS = [
    {
        'NAME': 'django.contrib.auth.password_validation.UserAttributeSimilarityValidator',
    },
    {
        'NAME': 'django.contrib.auth.password_validation.MinimumLengthValidator',
    },
    {
        'NAME': 'django.contrib.auth.password_validation.CommonPasswordValidator',
    },
    {
        'NAME': 'django.contrib.auth.password_validation.NumericPasswordValidator',
    },
]

# Internationalization
LANGUAGE_CODE = 'pt-br'
TIME_ZONE = 'America/Sao_Paulo'
USE_I18N = True
USE_TZ = True

# Static files (CSS, JavaScript, Images)
STATIC_URL = '/static/'
STATIC_ROOT = os.path.join(BASE_DIR, 'staticfiles')

# Configuração do WhiteNoise para servir arquivos estáticos
STATICFILES_STORAGE = 'whitenoise.storage.CompressedManifestStaticFilesStorage'

# Media files
MEDIA_URL = '/media/'
MEDIA_ROOT = os.path.join(BASE_DIR, 'media')

# Upload de fotos: 10MB para evitar TemporaryUploadedFile (BufferedRandom) que causa
# "cannot pickle 'BufferedRandom' instances" em arquivos > 2.5MB (padrão Django)
FILE_UPLOAD_MAX_MEMORY_SIZE = 10 * 1024 * 1024  # 10MB

# Default primary key field type
DEFAULT_AUTO_FIELD = 'django.db.models.BigAutoField'

# Configurações de usuário customizado
AUTH_USER_MODEL = 'usuarios.Usuario'

# Configurações de autenticação
LOGIN_URL = '/usuarios/login/'
LOGOUT_REDIRECT_URL = '/usuarios/login/'

AUTHENTICATION_BACKENDS = [
    "django.contrib.auth.backends.ModelBackend",
]

# Handler de erro 404
HANDLER404 = "usuarios.views.error_404"

# Configurações de e-mail para produção
EMAIL_BACKEND = "django.core.mail.backends.smtp.EmailBackend"
EMAIL_HOST = os.getenv('EMAIL_HOST', 'smtp.gmail.com')
EMAIL_PORT = int(os.getenv('EMAIL_PORT', '587'))
EMAIL_USE_TLS = True
EMAIL_HOST_USER = os.getenv('EMAIL_HOST_USER', '')
EMAIL_HOST_PASSWORD = os.getenv('EMAIL_HOST_PASSWORD', '')
DEFAULT_FROM_EMAIL = os.getenv('DEFAULT_FROM_EMAIL', 'administracao@ctsupera.com.br')
SERVER_EMAIL = os.getenv('SERVER_EMAIL', DEFAULT_FROM_EMAIL)


def _admin_emails(raw):
    admins = []
    for part in (raw or "").split(","):
        email = part.strip()
        if email:
            admins.append((email, email))
    return admins


# Destinatários de mail_admins (alerta do certificado C6). Vazio = só log.
ADMINS = _admin_emails(os.getenv("DJANGO_ADMINS", ""))

# URL do frontend para links de ativação
FRONTEND_URL = os.getenv('FRONTEND_URL', 'https://ctsupera.com.br')

# Configurações de pagamento (removido)
# PAYMENT_ACCESS_TOKEN = os.getenv('PAYMENT_ACCESS_TOKEN', '')
# PAYMENT_PUBLIC_KEY = os.getenv('PAYMENT_PUBLIC_KEY', '')

# Configurações do C6 Bank (valores devem vir do arquivo .env)
# Em produção (Hostinger), o padrão seguro é production para evitar fallback acidental para sandbox.
C6_BANK_ENVIRONMENT = os.getenv('C6_BANK_ENVIRONMENT', 'production').lower()  # sandbox ou production

# Seleciona as configurações baseadas no ambiente
if C6_BANK_ENVIRONMENT == 'production':
    C6_BANK_CLIENT_ID = os.getenv('C6_BANK_PRODUCTION_CLIENT_ID')
    C6_BANK_CLIENT_SECRET = os.getenv('C6_BANK_PRODUCTION_CLIENT_SECRET')
    C6_BANK_CHAVE_PIX = os.getenv('C6_BANK_PRODUCTION_CHAVE_PIX')
    C6_BANK_CERT_PATH = os.getenv('C6_BANK_PRODUCTION_CERT_PATH', 'certificados/Producao/cert.crt')
    C6_BANK_KEY_PATH = os.getenv('C6_BANK_PRODUCTION_KEY_PATH', 'certificados/Producao/cert.key')
    C6_BANK_BASE_URL = os.getenv('C6_BANK_PRODUCTION_URL', 'https://baas-api.c6bank.info')
else:  # sandbox (padrão)
    C6_BANK_CLIENT_ID = os.getenv('C6_BANK_SANDBOX_CLIENT_ID')
    C6_BANK_CLIENT_SECRET = os.getenv('C6_BANK_SANDBOX_CLIENT_SECRET')
    C6_BANK_CHAVE_PIX = os.getenv('C6_BANK_SANDBOX_CHAVE_PIX')
    C6_BANK_CERT_PATH = os.getenv('C6_BANK_SANDBOX_CERT_PATH', 'certificados/Sandbox/certificado.crt')
    C6_BANK_KEY_PATH = os.getenv('C6_BANK_SANDBOX_KEY_PATH', 'certificados/Sandbox/chave.key')
    C6_BANK_BASE_URL = os.getenv('C6_BANK_SANDBOX_URL', 'https://baas-api-sandbox.c6bank.info')

# URLs mantidas para compatibilidade
C6_BANK_SANDBOX_URL = os.getenv('C6_BANK_SANDBOX_URL', 'https://baas-api-sandbox.c6bank.info')
C6_BANK_PRODUCTION_URL = os.getenv('C6_BANK_PRODUCTION_URL', 'https://baas-api.c6bank.info')

# Diretório do arquivo compartilhado do limitador C6. Vazio = <BASE_DIR>/var/c6_rate_limit
# (não use /tmp: o gunicorn tem PrivateTmp e não vê o /tmp do cron).
C6_BANK_RATE_LIMIT_DIR = os.getenv('C6_BANK_RATE_LIMIT_DIR', '')

# Wellhub (Gympass) Booking API
WELLHUB_API_BASE_URL = os.getenv(
    'WELLHUB_API_BASE_URL',
    'https://apitesting.partners.gympass.com',
)
WELLHUB_API_KEY = os.getenv('WELLHUB_API_KEY', '')
WELLHUB_GYM_ID = os.getenv('WELLHUB_GYM_ID', '')
WELLHUB_WEBHOOK_SECRET = os.getenv('WELLHUB_WEBHOOK_SECRET', '')
WELLHUB_PRODUCT_ID = int(os.getenv('WELLHUB_PRODUCT_ID', '1') or '1')
WELLHUB_HTTP_TIMEOUT = int(os.getenv('WELLHUB_HTTP_TIMEOUT', '30') or '30')
WELLHUB_HTTP_MAX_RETRIES = int(os.getenv('WELLHUB_HTTP_MAX_RETRIES', '2') or '2')

# Configurações de logging para produção
LOGGING = {
    'version': 1,
    'disable_existing_loggers': False,
    'formatters': {
        'verbose': {
            'format': '{levelname} {asctime} {module} {process:d} {thread:d} {message}',
            'style': '{',
        },
        'simple': {
            'format': '{levelname} {message}',
            'style': '{',
        },
    },
    'handlers': {
        'file': {
            'level': 'INFO',
            'class': 'logging.FileHandler',
            'filename': os.path.join(BASE_DIR, 'logs', 'django.log'),
            'formatter': 'verbose',
        },
        'console': {
            'level': 'INFO',
            'class': 'logging.StreamHandler',
            'formatter': 'simple',
        },
    },
    'root': {
        'handlers': ['console', 'file'],
        'level': 'INFO',
    },
    'loggers': {
        'django': {
            'handlers': ['console', 'file'],
            'level': 'INFO',
            'propagate': False,
        },
    },
}

# Cache compartilhado entre os workers do Gunicorn (contadores do throttle
# do login contam uma vez só, não uma por worker). VPS única: arquivo resolve.
CACHES = {
    'default': {
        'BACKEND': 'django.core.cache.backends.filebased.FileBasedCache',
        'LOCATION': '/tmp/ct-supera-cache',
        'OPTIONS': {'MAX_ENTRIES': 10000},  # teto alto: limpeza não apaga contador de throttle nem chave de mensalidades
    }
}

# Temporada da competição de pontuação (Desafio CT Supera). Sem retroativo:
# só fatos deste ano pontuam.
PONTUACAO_ANO = 2027
