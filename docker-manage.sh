#!/bin/sh
# Run a Django management command inside a running container, e.g.
#
#   docker compose exec app manage seed_demo --reset
#   docker compose exec app manage createsuperuser
#
# `docker exec` starts a fresh process that does not inherit the secret key the
# entrypoint generated, so pick it back up from /data before handing over.
set -e

if [ -z "${DJANGO_SECRET_KEY}" ] && [ -s /data/secret_key ]; then
    DJANGO_SECRET_KEY="$(cat /data/secret_key)"
    export DJANGO_SECRET_KEY
fi

exec python /app/backend/manage.py "$@"
