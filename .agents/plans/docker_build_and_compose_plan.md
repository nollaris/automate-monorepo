# Dockerfiles and Docker Compose Update Plan

## Implementation Goals

Align `.docker/web/Dockerfile`, `.docker/api/Dockerfile`, and `docker-compose.yaml` with the monorepo architecture and `AGENTS.md` conventions so that:

1. **Web Docker build works from a clean repository checkout**: `.docker/web/Dockerfile` generates the gitignored `@repo/api-client` OpenAPI types (`packages/api-client/src/schema.d.ts`) from `apps/api/openapi.json` before building `@repo/web`.
2. **API Docker build and runtime configuration are consistent**: `.docker/api/Dockerfile` remains aligned with Python 3.12, `uv`, Playwright headless shell, and `app.worker` PostgreSQL-backed sync queue.
3. **Docker Compose supports local builds and `.env.example` defaults**: `docker-compose.yaml` includes `build` contexts for `api` and `web`, uses sensible defaults for `DATABASE_HOST`, `DATABASE_PORT`, `DATABASE_USER`, and `DATABASE_NAME` matching `.env.example`, fixes the `postgres` healthcheck to use the configured user/database, and passes optional runtime variables (`FORWARDED_ALLOW_IPS`, `ADMIN_PASSWORD`, `CORS_ORIGINS`) to `api`.

## Affected Files / Components

- `.docker/web/Dockerfile` — Copy `apps/api/openapi.json` into the `installer` stage and run `pnpm --filter @repo/api-client generate:client` prior to `pnpm --filter @repo/web... run --if-present build`.
- `.docker/api/Dockerfile` — Review and ensure alignment with `apps/api` and `AGENTS.md` (single-source Playwright + `uv` setup, healthcheck, and entrypoint).
- `docker-compose.yaml` — Add `build` sections for `api` and `web`, update `postgres` healthcheck to use `$$POSTGRES_USER` / `$$POSTGRES_DB`, add default values for `DATABASE_HOST`, `DATABASE_PORT`, `DATABASE_USER`, and `DATABASE_NAME`, and forward `FORWARDED_ALLOW_IPS`, `ADMIN_PASSWORD`, and `CORS_ORIGINS` to `api`.

## Concrete Implementation Steps

1. Update `.docker/web/Dockerfile`:
   - In the `installer` stage, copy `apps/api/openapi.json` from `builder` (`COPY --from=builder /app/apps/api/openapi.json ./apps/api/openapi.json`).
   - Run `pnpm --filter @repo/api-client generate:client` before `pnpm --filter @repo/web... run --if-present build` so `schema.d.ts` is always present during `next build`.
2. Review `.docker/api/Dockerfile`:
   - Keep Python 3.12 + `uv` multi-stage build, `PLAYWRIGHT_BROWSERS_PATH=/ms-playwright`, non-root `appuser`, `/health` check, and `uvicorn` entrypoint (noting `app.worker` handles PostgreSQL-backed sync jobs).
3. Update `docker-compose.yaml`:
   - Fix `postgres` healthcheck command to `pg_isready -U $$POSTGRES_USER -d $$POSTGRES_DB`.
   - Use default values `${DATABASE_USER:-automate}`, `${DATABASE_NAME:-automate}`, `${DATABASE_HOST:-postgres}`, `${DATABASE_PORT:-5432}` across `postgres`, `api`, and `worker` so `.env.example` works out-of-the-box.
   - Add `build:` blocks to `api` (`context: ./apps/api`, `dockerfile: ../../.docker/api/Dockerfile`) and `web` (`context: .`, `dockerfile: .docker/web/Dockerfile`).
   - Pass `FORWARDED_ALLOW_IPS: ${FORWARDED_ALLOW_IPS:-127.0.0.1}`, `ADMIN_PASSWORD: ${ADMIN_PASSWORD:-}`, and `CORS_ORIGINS: ${CORS_ORIGINS:-}` to `api`.
4. Verify formatting and diffs:
   - Run `pnpm format:check` (Prettier) and inspect `git diff`.

## Verification Approach

- Run `pnpm format:check` to verify YAML formatting passes Prettier checks.
- Review `git diff` across all modified files to ensure no unintended changes and full consistency with `AGENTS.md`, `turbo.json`, `package.json`, `.env.example`, and `apps/api/app/core/config.py`.
- Note: `docker` CLI is not installed in this environment, so `docker compose config` / `docker build` cannot be executed locally here and will be reported accordingly.
