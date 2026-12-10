#!/bin/sh
# Back up the FlowPay database to a dated .sql file.
#
#   scripts/backup-db.sh [backup folder]      (default: ~/flowpay-backups)
#
# Works from any folder, and from cron. Keeps the newest 14 backups
# (KEEP_BACKUPS=n to change). The folder should be outside the repository.
# Restoring is described in the README.
set -eu
umask 077   # backups hold every user's data: readable by this user only

cd "$(dirname "$0")/.."
dir="${1:-$HOME/flowpay-backups}"
keep="${KEEP_BACKUPS:-14}"
mkdir -p "$dir"

file="$dir/flowpay-$(date +%Y-%m-%d-%H%M%S).sql"
partial="$file.partial"
trap 'rm -f -- "$partial"' EXIT   # never leave a half-written dump behind

# -T: no terminal, so the dump is written byte for byte.
# MYSQL_PWD: keeps the password off the command line (and its warning out of
# the file). --single-transaction: a consistent copy without locking the app.
docker compose exec -T db sh -c \
    'MYSQL_PWD="$MYSQL_ROOT_PASSWORD" exec mysqldump -u root --single-transaction --routines --triggers "$MYSQL_DATABASE"' \
    > "$partial"

# A complete dump ends with this line; anything else means it failed midway.
if ! tail -n 1 "$partial" | grep -q '^-- Dump completed'; then
    echo "Backup FAILED: the dump was incomplete; nothing was saved" >&2
    exit 1
fi
mv "$partial" "$file"
echo "Backup written: $file"

# Delete all but the newest $keep backups.
ls -1t "$dir"/flowpay-*.sql | tail -n +"$((keep + 1))" | while read -r old; do
    rm -f -- "$old"
    echo "Deleted old backup: $old"
done
