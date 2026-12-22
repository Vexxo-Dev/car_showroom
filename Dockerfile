# syntax=docker/dockerfile:1
#
# Car Showroom Management System (CSMS) — single image.
#
# Stage 1 builds the React app with Vite; stage 2 runs Django + gunicorn, which
# serves the API, the uploaded media and the built React app from one process
# (see config/urls.py). Build from the repository root:
#
#   docker build -t csms .
#   docker run -p 8000:8000 -v csms-data:/data csms

# ---------------------------------------------------------------- frontend ---
FROM node:22-alpine AS frontend-build

WORKDIR /app/frontend

# Playwright is a devDependency; its browsers are not needed to build.
ENV PLAYWRIGHT_SKIP_BROWSER_DOWNLOAD=1 \
    CI=1

COPY frontend/package.json frontend/package-lock.json ./
RUN npm ci

COPY frontend/ ./
RUN npm run build

# ----------------------------------------------------------------- runtime ---
FROM python:3.12-slim AS runtime

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    PIP_NO_CACHE_DIR=1 \
    # Production defaults; override with -e / compose as needed.
    DJANGO_DEBUG=0 \
    DJANGO_ALLOWED_HOSTS="localhost,127.0.0.1,[::1]" \
    FRONTEND_DIST=/app/frontend/dist \
    DATABASE_PATH=/data/db.sqlite3 \
    MEDIA_ROOT=/data/media \
    PORT=8000 \
    WEB_CONCURRENCY=3

# curl is only used by the container healthcheck.
RUN apt-get update \
 && apt-get install -y --no-install-recommends curl \
 && rm -rf /var/lib/apt/lists/*

WORKDIR /app/backend

COPY backend/requirements.txt ./requirements.txt
RUN pip install --no-cache-dir -r requirements.txt "gunicorn>=23,<24"

COPY backend/ ./
COPY --from=frontend-build /app/frontend/dist /app/frontend/dist
COPY docker-entrypoint.sh /usr/local/bin/docker-entrypoint.sh
COPY docker-manage.sh /usr/local/bin/manage

# The SQLite database, the generated secret key and uploaded vehicle images all
# live in /data so they survive container replacement.
RUN chmod +x /usr/local/bin/docker-entrypoint.sh /usr/local/bin/manage \
 && useradd --create-home --uid 10001 app \
 && mkdir -p /data/media \
 && chown -R app:app /data /app

USER app
VOLUME ["/data"]
EXPOSE 8000

HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3 \
    CMD curl -fsS "http://127.0.0.1:${PORT}/api/public/config/" > /dev/null || exit 1

ENTRYPOINT ["docker-entrypoint.sh"]
CMD ["sh", "-c", "exec gunicorn config.wsgi:application --bind 0.0.0.0:${PORT} --workers ${WEB_CONCURRENCY} --timeout 60 --access-logfile - --error-logfile -"]
