# Multi-stage Dockerfile for FastAPI using official Astral uv image
FROM ghcr.io/astral-sh/uv:python3.12-bookworm-slim AS builder

WORKDIR /app

# Enable bytecode compilation
ENV UV_COMPILE_BYTECODE=1

# Copy locked dependency definition
COPY pyproject.toml uv.lock ./

# Install production dependencies deterministically without dev dependencies
RUN --mount=type=cache,target=/root/.cache/uv \
    uv sync --frozen --no-install-project --no-dev

# Production stage
FROM python:3.12-slim-bookworm AS runner

WORKDIR /app

ENV PATH="/app/.venv/bin:$PATH" \
    PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    PLAYWRIGHT_BROWSERS_PATH=/ms-playwright

# Create non-root system user
RUN groupadd --system --gid 10001 appgroup && \
    useradd --system --uid 10001 --gid appgroup --no-create-home appuser && \
    chown -R appuser:appgroup /app

# Copy virtual environment from builder
COPY --from=builder --chown=appuser:appgroup /app/.venv /app/.venv

# Install Playwright Chromium headless shell and minimal OS dependencies for portal sync
RUN /app/.venv/bin/playwright install chromium --only-shell && \
    /app/.venv/bin/playwright install-deps chromium-headless-shell && \
    chmod -R a+rX /ms-playwright && \
    rm -rf /var/lib/apt/lists/*

# Copy application source code
COPY --chown=appuser:appgroup . /app

USER appuser

EXPOSE 8000

HEALTHCHECK --interval=15s --timeout=5s --start-period=10s --retries=3 \
    CMD ["python", "-c", "import os, urllib.parse, urllib.request; raw = os.environ.get('API_PORT') or os.environ.get('API_URL') or os.environ.get('NEXT_PUBLIC_API_URL') or os.environ.get('NEXT_PUBLIC_API') or ''; p = raw if str(raw).isdigit() else (urllib.parse.urlparse(raw).port or 8000); urllib.request.urlopen(f'http://127.0.0.1:{p}/health')"]

# Single worker is required because sync job state (job_manager) is stored in-memory
CMD ["sh", "-c", "exec uvicorn app.main:app --host 0.0.0.0 --port $(python -c \"import os, urllib.parse; raw = os.environ.get('API_PORT') or os.environ.get('API_URL') or os.environ.get('NEXT_PUBLIC_API_URL') or os.environ.get('NEXT_PUBLIC_API') or ''; print(raw if str(raw).isdigit() else (urllib.parse.urlparse(raw).port or 8000))\") --proxy-headers --forwarded-allow-ips \"${FORWARDED_ALLOW_IPS:-*}\" --workers 1"]
