FROM node:24-bookworm-slim AS frontend
WORKDIR /build/frontend
COPY frontend/package.json frontend/package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY frontend/ ./
RUN npm run build

FROM python:3.12-slim-bookworm AS dependencies
ENV PIP_DISABLE_PIP_VERSION_CHECK=1 PIP_NO_CACHE_DIR=1
RUN apt-get update && apt-get install -y --no-install-recommends \
    build-essential default-libmysqlclient-dev pkg-config \
    && rm -rf /var/lib/apt/lists/*
WORKDIR /build
COPY backend/requirements*.txt ./
RUN python -m venv /opt/venv \
    && /opt/venv/bin/pip install -r requirements-production.txt

FROM python:3.12-slim-bookworm AS runtime
# Render runtime secret files are readable by group 1000; keep the app non-root.
RUN apt-get update && apt-get install -y --no-install-recommends libmariadb3 ca-certificates \
    && rm -rf /var/lib/apt/lists/* \
    && groupadd --gid 1000 runtime-secrets \
    && useradd --uid 10001 --user-group --groups runtime-secrets --create-home app
ENV PATH="/opt/venv/bin:$PATH" \
    PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1 \
    DJANGO_SETTINGS_MODULE=config.settings.production \
    MALLOC_ARENA_MAX=2
COPY --from=dependencies /opt/venv /opt/venv
WORKDIR /app/backend
COPY --chown=app:app backend/ ./
COPY --from=frontend --chown=app:app /build/frontend/dist /app/frontend/dist
USER app
EXPOSE 3000
# Schema changes are a separate, explicitly approved operation.
# Startup never migrates; the optional Administrator bootstrap fails closed.
CMD ["python", "start_production.py"]
