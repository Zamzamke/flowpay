# FlowPay

Flowpay is a finance management system that helps users manage their personal finances by tracking income, expenses, savings goals and spending patterns. The system allows users to record financial transactions, categorize expenses, analyze spending habits through visual reports and monitor progress toward financial goals.

The application is built using a Django REST Framework backend that exposes secure API endpoints for financial data management, a MySQL relational database for structured storage and a React frontend that provides an interactive and responsive user interface.

The goal of this project is to provide individuals with better financial visibility and decision making tools while demonstrating modern full stack development practices including API design, authentication, database modeling and frontend state management.

**Tech stack:** Python, Django REST Framework, MySQL, React, REST APIs, JWT authentication.

[![CI](https://github.com/Zamzamke/flowpay/actions/workflows/ci.yml/badge.svg)](https://github.com/Zamzamke/flowpay/actions/workflows/ci.yml)

## What it does

- **Accounts:** register and log in with a username; JWT access and refresh tokens.
- **Categories:** your own income and expense categories.
- **Transactions:** income and expenses with filters by type, category and date.
- **Budgets:** monthly spending limits per expense category, with progress.
- **Savings goals:** targets with deposits and withdrawals, and progress towards each.
- **Dashboard:** income, expenses and net for a month or all time, plus spending by category.

Every user sees only their own data.

## Project layout

```
backend/    Django project (financetracker/) and one app per feature:
            users, categories, transactions, budgets, goals, dashboard
frontend/   React app (Vite); see frontend/README.md
scripts/    backup-db.sh: database backup for the Docker deployment
.github/    CI workflow: backend tests on MySQL, frontend lint, tests and
            build, and a build and smoke test of the Docker stack
```

## Requirements

- **Python 3.12 or newer**: Django 6 needs it. CI uses 3.13.
- **MySQL 8**: CI uses 8.4.
- **Node.js 20.19+ or 22.12+**: Vite 8 needs it. CI uses 22.
- **Build tools for `mysqlclient`**, the MySQL driver for Python:
  - **Ubuntu/Debian:** `sudo apt install python3-dev default-libmysqlclient-dev build-essential pkg-config`
  - **macOS:** `brew install mysql-client pkg-config`. If `pip` can't find MySQL, set `PKG_CONFIG_PATH` to the path that `brew info mysql-client` prints.
  - **Windows:** usually nothing extra, because `pip` installs a prebuilt package.

## Setup

### 1. Create the database

In the MySQL shell (`mysql -u root -p`):

```sql
CREATE DATABASE flowpay CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
CREATE USER 'flowpay_user'@'localhost' IDENTIFIED BY 'choose-a-strong-password';
GRANT ALL PRIVILEGES ON flowpay.* TO 'flowpay_user'@'localhost';
-- Lets the test runner create and drop its own test_flowpay database:
GRANT ALL PRIVILEGES ON test_flowpay.* TO 'flowpay_user'@'localhost';
```

### 2. Configure the backend

```bash
cd backend
cp .env.example .env
```

Edit `.env`:

- **`SECRET_KEY`:** generate one and paste it in:
  ```bash
  python -c "import secrets; print(secrets.token_urlsafe(50))"
  ```
- **`DB_PASSWORD`:** the password you chose in step 1. Change `DB_NAME`, `DB_USER`, `DB_HOST` or `DB_PORT` only if yours differ.
- **`DEBUG=True`:** for local development only.

`.env` holds secrets and is ignored by git. Never commit it.

### 3. Install and run the backend

```bash
cd backend
python -m venv venv
source venv/bin/activate      # Windows: venv\Scripts\activate
pip install -r requirements.txt
python manage.py migrate
python manage.py createsuperuser   # optional: for the admin at /admin/
python manage.py runserver
```

The API is now at http://127.0.0.1:8000/api/.

### 4. Install and run the frontend

In a second terminal:

```bash
cd frontend
npm install
npm run dev
```

Open http://localhost:5173 and register an account.

### 5. Optional: sign in with Google

Without this, the Google button is hidden and everything else works.

1. In [Google Cloud Console](https://console.cloud.google.com/apis/credentials), create an OAuth client ID of type **Web application**.
2. Under **Authorized JavaScript origins**, add `http://localhost:5173` and `http://localhost`. (For production, add `https://<your domain>`.)
3. Put the client ID in `backend/.env` as `GOOGLE_CLIENT_ID` and in `frontend/.env` as `VITE_GOOGLE_CLIENT_ID`, then restart both servers.

The client ID is public, not a secret. A Google account signs up on its first sign-in and gets a username from its email. If the email already belongs to a password account, Google sign-in is refused, and the user logs in with their password.

In development, the Vite server forwards `/api` requests to Django on port 8000, so no CORS setup is needed. To call the API from another origin, add that origin to `CORS_ALLOWED_ORIGINS` in `backend/.env`.

## Running the checks

These are the same checks CI runs on every pull request and every push to `main`.

**Backend:**

```bash
cd backend
python manage.py test
python manage.py makemigrations --check --dry-run   # fails if a migration is missing
```

**Frontend:**

```bash
cd frontend
npm run lint
npm test
npm run build
```

## API overview

All endpoints are under `/api/`. Everything except register, token, token refresh and google needs an `Authorization: Bearer <access token>` header.

| Endpoint | Methods | Purpose |
|---|---|---|
| `auth/register/` | POST | Create an account. Limited to 10 an hour per IP (429 beyond). |
| `auth/token/` | POST | Log in with username and password; returns access and refresh tokens. Limited to 10 attempts a minute per IP (429 beyond). |
| `auth/google/` | POST | Sign up or log in with the ID token (`credential`) from Google's sign-in button; returns access and refresh tokens (201 for a new account). 409 if the email belongs to a password account. Shares the login limit. |
| `auth/token/refresh/` | POST | Get a new access token (the refresh token is rotated) |
| `auth/logout/` | POST | Blacklist a refresh token |
| `auth/profile/` | GET, PATCH | The logged-in user |
| `categories/`, `categories/{id}/` | GET, POST, DELETE | Categories. A category in use can't be deleted (409). |
| `transactions/`, `transactions/{id}/` | GET, POST, PUT, PATCH, DELETE | Transactions. Filters: `type`, `category`, `date_from`, `date_to`. |
| `budgets/`, `budgets/{id}/` | GET, POST, PUT, PATCH, DELETE | Monthly budgets with spending. Filter: `month=YYYY-MM`. |
| `goals/`, `goals/{id}/` | GET, POST, PUT, PATCH, DELETE | Savings goals with progress. Filter: `status=active\|completed`. |
| `goals/{id}/contributions/` | GET, POST | A goal's deposits and withdrawals |
| `goals/{id}/contributions/{id}/` | DELETE | Remove a deposit or withdrawal |
| `dashboard/` | GET | Totals and spending by category. Filter: `month=YYYY-MM`. |

## Deployment

FlowPay ships as three Docker containers, defined in `docker-compose.yml`:

| Service | What it runs | Reachable from outside |
|---|---|---|
| `web` | Caddy: serves the built React app, forwards `/api`, `/admin` and `/static` to Django, and handles HTTPS | Yes, ports 80 and 443 |
| `backend` | Django on gunicorn. Applies migrations on start. | No |
| `db` | MySQL 8.4, data kept in the `db-data` volume | No |

You need a Linux server with Docker and the Compose plugin, and a domain whose DNS points at the server. Ports 80 and 443 must be open.

**1. Get the code and configure it**

```bash
git clone https://github.com/zamzamke/flowpay.git
```

```bash
cd flowpay
```

```bash
cp .env.deploy.example .env
```

Edit `.env`: put your domain in `SITE_ADDRESS`, `ALLOWED_HOSTS` and `CSRF_TRUSTED_ORIGINS`, and generate `SECRET_KEY`, `DB_PASSWORD` and `MYSQL_ROOT_PASSWORD` (a different value for each):

```bash
python3 -c "import secrets; print(secrets.token_urlsafe(50))"
```

`.env` is ignored by git. Keep it only on the server.

**2. Start it**

```bash
docker compose up -d --build
```

The first start takes a few minutes: the images are built, MySQL initialises, Django creates its tables, and Caddy fetches an HTTPS certificate. Then open `https://your-domain`.

**3. Create an admin account (optional)**

```bash
docker compose exec backend python manage.py createsuperuser
```

**Updating**

Take a backup first (see Backups below), so there is a restore point from before any new migrations:

```bash
scripts/backup-db.sh
```

```bash
git pull
```

```bash
docker compose up -d --build
```

New migrations run automatically when the backend starts. Your data stays in the `db-data` volume.

**Logs**

```bash
docker compose logs -f backend
```

Server errors (500) are logged here with their full traceback, and every request appears in gunicorn's access log. Each container keeps at most 30 MB of logs (3 files of 10 MB), so they can't fill the disk.

**Login limits.** Each IP address gets 10 login attempts a minute and 10 sign-ups an hour; beyond that the API answers 429 and the form shows how long to wait. Counts are kept per gunicorn worker, so with the default 3 workers an address can get up to 3 times these numbers.

**Trying it locally without a domain:** set `SITE_ADDRESS=:80`, `ALLOWED_HOSTS=localhost`, `CSRF_TRUSTED_ORIGINS=http://localhost` and `USE_HTTPS=False`, then open `http://localhost`. CI runs the stack this way on every pull request.

### Backups

The database lives in the `db-data` Docker volume on the server. Do not run `docker compose down -v`: `-v` deletes the volumes, including the database.

**Back up:**

```bash
scripts/backup-db.sh
```

This writes `~/flowpay-backups/flowpay-<date>-<time>.sql` (pass another folder as the first argument), checks the dump completed, and keeps the newest 14. Keep backups outside the repository folder; `.gitignore` excludes `*.sql` in case one lands there.

**Daily, automatically:** add this line with `crontab -e` (use the real path to your clone):

```
0 3 * * * /home/you/flowpay/scripts/backup-db.sh >> /home/you/flowpay-backups/backup.log 2>&1
```

**Keep a copy off the server.** A backup on the same server is lost with the server. For example, from your own computer:

```bash
scp 'you@your-server:flowpay-backups/flowpay-*.sql' .
```

**Restore** (replaces the current data with the backup's). Stop the backend so nothing writes during the restore, load the file, then start it again:

```bash
docker compose stop backend
```

```bash
docker compose exec -T db sh -c 'MYSQL_PWD="$MYSQL_ROOT_PASSWORD" mysql -u root "$MYSQL_DATABASE"' < ~/flowpay-backups/flowpay-YYYY-MM-DD-HHMMSS.sql
```

```bash
docker compose start backend
```

Run these in a Linux or macOS shell, or Git Bash/WSL on Windows. PowerShell's `<` and `>` change the file's encoding and break the dump.

### Changing a database password

MySQL reads `DB_PASSWORD` and `MYSQL_ROOT_PASSWORD` only when the `db-data` volume is first created. Editing them in `.env` afterwards does not change MySQL's passwords; the backend then can't connect. To change one:

1. Open a MySQL prompt (it asks for the current root password):

   ```bash
   docker compose exec db mysql -u root -p
   ```

2. Run the matching statement with the new password (`flowpay` is `DB_USER`, if you changed it):

   ```sql
   ALTER USER 'flowpay'@'%' IDENTIFIED BY 'new-password';
   ```

   For the root password, change both root accounts:

   ```sql
   ALTER USER 'root'@'%' IDENTIFIED BY 'new-password';
   ALTER USER 'root'@'localhost' IDENTIFIED BY 'new-password';
   ```

3. Put the same new value in `.env`, then apply it:

   ```bash
   docker compose up -d
   ```

## Troubleshooting

- **`SECRET_KEY is not set`:** `backend/.env` is missing, or its `SECRET_KEY` line is empty.
- **`Access denied for user 'flowpay_user'`:** check `DB_USER` and `DB_PASSWORD` in `.env`. If MySQL treats `127.0.0.1` differently from `localhost`, either set `DB_HOST=localhost` or create the user for `'127.0.0.1'` too.
- **`pip install` fails on `mysqlclient`:** the build tools listed under Requirements are missing.
- **The frontend shows "Cannot reach the server":** the Django server isn't running on port 8000.
