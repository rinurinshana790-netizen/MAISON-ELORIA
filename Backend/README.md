# Maison Eloria account API

## Local setup

From this directory, activate the existing virtual environment (or install `requirements.txt`), then run:

```powershell
.\env\Scripts\python.exe manage.py migrate
.\env\Scripts\python.exe manage.py createsuperuser
.\env\Scripts\python.exe manage.py runserver
```

The default local database is SQLite. Create a staff account with `createsuperuser` to use the customer administration screen. The Vite development server proxies `/api` to Django; start it from `Frontend` with `npm run dev`.

Registration and recovery codes use Django's console email backend by default. In local development, read the code in the Django server terminal. To send real email, configure `EMAIL_BACKEND`, `EMAIL_HOST`, `EMAIL_PORT`, `EMAIL_HOST_USER`, `EMAIL_HOST_PASSWORD`, `EMAIL_USE_TLS`, and `DEFAULT_FROM_EMAIL` in the environment. Set a strong `DJANGO_SECRET_KEY`, `DJANGO_DEBUG=0`, and `DJANGO_ALLOWED_HOSTS` before deployment.

For local SMTP setup, copy `.env.example` to `.env`, replace the sender address and password with your real provider credentials, then restart Django. The settings load `Backend/.env` automatically; `.env` is git-ignored. For Gmail, use a Google App Password instead of your normal account password.

To use MySQL, install a compatible `mysqlclient` package and set `DB_ENGINE=mysql`, `DB_NAME`, `DB_USER`, `DB_PASSWORD`, `DB_HOST`, and `DB_PORT`. The default local configuration does not require a MySQL server.

## API overview

- `POST /api/auth/register/`, `POST /api/auth/register/verify/`, `POST /api/auth/register/resend/`
- `POST /api/auth/login/`, `POST /api/auth/logout/`, `GET /api/auth/me/`
- `POST /api/auth/password-reset/`, `PUT /api/auth/password-reset/`, `POST /api/auth/password/`
- `GET/PATCH /api/profile/`, `POST/PUT /api/profile/email/`
- `GET/POST /api/addresses/`, `GET/PATCH/DELETE /api/addresses/{id}/`, `POST /api/addresses/{id}/default/`
- `GET /api/admin/users/?search=&page=`, `POST /api/admin/users/{id}/block/` with `{ "blocked": true|false }`

The API uses Django sessions and CSRF protection. Admin API routes require a staff account. Account, login, registration, and OTP endpoints use throttles; user passwords and OTPs are stored as hashes.
