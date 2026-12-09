#!/bin/sh
# Container start: apply any new migrations, then start the API server.
# Migrations only add or change tables as the committed migration files say;
# they never reset the database.
set -e

python manage.py migrate --noinput

exec gunicorn financetracker.wsgi:application \
    --bind 0.0.0.0:8000 \
    --workers "${GUNICORN_WORKERS:-3}" \
    --access-logfile - \
    --error-logfile -
