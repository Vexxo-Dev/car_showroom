#!/bin/sh
# Prepare /data, run migrations, then hand over to the CMD (gunicorn).
set -e

mkdir -p /data/media

# Django refuses to start with DJANGO_DEBUG off and no secret key. If none was
# supplied, keep a generated one in /data so sessions survive a restart.
if [ -z "${DJANGO_SECRET_KEY}" ]; then
    key_file=/data/secret_key
    if [ ! -s "$key_file" ]; then
        python -c 'from django.core.management.utils import get_random_secret_key as g; print(g())' > "$key_file"
        chmod 600 "$key_file"
        echo "entrypoint: generated a new DJANGO_SECRET_KEY in $key_file"
    fi
    DJANGO_SECRET_KEY="$(cat "$key_file")"
    export DJANGO_SECRET_KEY
fi

echo "entrypoint: applying database migrations"
python manage.py migrate --noinput

# Optional fictional demo data (vehicles, customers, sales, admin/staff logins).
if [ "${SEED_DEMO:-0}" = "1" ]; then
    echo "entrypoint: seeding demo data"
    python manage.py seed_demo ${SEED_DEMO_ARGS:-}
fi

exec "$@"
