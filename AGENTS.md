# Agent Instructions

## Required workflow

- Before implementing any change, create a new Git branch.
- Do not begin editing, generating files, or running implementation work on the current branch.
- Choose a descriptive branch name that reflects the change, such as `feat/...`, `fix/...`, or `chore/...` looking .
- Confirm the new branch is active before making changes.
- Before implementation begins, write a `*_plan.md` file in the `.agents\plans\` directory.
- Treat the plan file as a prerequisite: no source, configuration, documentation, or test implementation may begin until the plan exists.
- Include at least the implementation goals, affected files or components, concrete implementation steps, and verification approach in the plan.

| Type       | Meaning                                                 |
| ---------- | ------------------------------------------------------- |
| `feat`     | A new feature                                           |
| `fix`      | A bug fix                                               |
| `docs`     | Documentation only changes                              |
| `style`    | Formatting, whitespace, no logic change                 |
| `refactor` | Code change that neither fixes a bug nor adds a feature |
| `perf`     | A performance improvement                               |
| `test`     | Adding or correcting tests                              |
| `build`    | Build system or dependency changes                      |
| `ci`       | Continuous integration configuration changes            |
| `chore`    | Maintenance work with no production code change         |
| `revert`   | Reverts a previous commit                               |

## Project Overview

- **Automate** is a full-stack hospital IT request-management system for submitting, reviewing, and tracking access/account requests (`ad`, `email`, `internet`, `webapp`, `vpn`), parsing uploaded PDF forms, synchronizing requests from the Paolo/Phyathai portals via `httpx` + `BeautifulSoup`, and maintaining audit logs under RBAC (`admin`, `operator`, `audit`).
- Monorepo with a **Next.js** web app (`apps/web`), a **FastAPI** backend (`apps/api`), and shared workspace packages (`packages/*`).

## Tech Stack

- **Monorepo**: `pnpm@11.5.2` (`>=11.0.0`), `turbo@^2.11.10`, Node.js `>=20.9.0` (Docker uses `node:26-alpine`)
- **Web (`apps/web`)**: Next.js `^16.4.6`, React `^19.0.0`, TypeScript `^5.7.3`, Tailwind CSS `^4.0.9`, `@tanstack/react-query`, `react-hook-form`, `zod`, `openapi-fetch`
- **API (`apps/api`)**: Python `>=3.12` (`uv` / `scripts/venv.mjs`), FastAPI `>=0.115.0`, Pydantic `>=2.10.0`, `psycopg[binary]>=3.2.0` + `psycopg-pool`, `httpx` + `beautifulsoup4`, `pypdf`, `pyjwt`, `cryptography`
- **Database**: PostgreSQL 16 (`postgres:16-alpine` in `docker-compose.yaml`)
- **Quality**: ESLint 9, Prettier `^3.5.3`, Ruff `>=0.9.0`, Pytest `>=8.3.0`

## Project Structure

- `apps/web/` — Next.js App Router UI + `/api/[...path]` reverse proxy (`app/api/[...path]/route.ts`) to FastAPI
- `apps/api/` — FastAPI backend (`app/routers/`, `app/services/`, `app/db/`, `app/schemas/`, `app/core/`, `tests/`)
- `packages/api-client/` — OpenAPI-generated TypeScript types (`src/schema.d.ts` from `apps/api/openapi.json`)
- `packages/ui/` — Shared React UI components (`@base-ui/react`, Tailwind, `@tanstack/react-table`)
- `packages/eslint-config/`, `packages/typescript-config/` — Shared lint and `tsconfig` presets
- `.docker/`, `docker-compose.yaml` — Multi-stage Dockerfiles and local/prod stack

## Setup & Commands

> TODO: Must verify in a bootstrapped environment (`node_modules`, `apps/api/.venv`, and `.env` were absent during review; `pnpm check-types` and `pnpm lint` failed because `turbo` is not installed yet).

```bash
pnpm setup            # Install JS deps, create apps/api/.venv, generate @repo/api-client
pnpm seed             # Init schema + default users (seed:sample, seed:reset [destructive])
pnpm dev              # Run web (:3000) and api (:8000) (or dev:web / dev:api)
pnpm build            # Build all workspaces (or build:web / build:api)
pnpm lint             # ESLint (TS) + Ruff check & format --check (Python)
pnpm check-types      # TypeScript type-check across workspaces
pnpm format           # Prettier + Ruff format (check via format:check)
pnpm test             # Runs pytest in apps/api (requires TEST_DATABASE_URL)
pnpm generate:client  # Export apps/api/openapi.json and regenerate packages/api-client
```

- **DB Migrations**: No Alembic. Schema creation and migrations run on startup via `apps/api/app/db/migrations.py` (`db.init_db()`) under a PostgreSQL advisory lock.

## Coding Conventions

- **API Layers**: Thin routers (`apps/api/app/routers/*.py`) -> domain logic in `app/services/` (including modular `app/services/sync/`) -> raw `psycopg` SQL in `app/db/` (`connection.py`, `requests.py`), re-exported by `app/database.py`, and PDF parsing in `app/parsers/pdf_form/`. `app/worker.py` may import `services/sync`, `db`, and `queue`, **never** `fastapi` or `routers/`.
- **API Envelope & Errors**: Return `ApiResponse[T]` via `api_success()` (`app/schemas/common.py`); raise `AppError` subclasses (`app/core/exceptions.py`).
- **Python Style**: Ruff (`line-length = 88`, `py312`, rules `E, F, I, UP, B`; ignores `E501, B008, B904`).
- **Web Patterns**: App Router `(app)` / `(auth)` route groups with colocated `_components/`; shared UI in `apps/web/components/` and `@repo/ui`; API wrappers in `apps/web/lib/api/` using `apps/web/lib/api/client.ts` (`authFetch` + token refresh).
- **Commits**: Conventional Commits (`feat:`, `fix:`, `refactor:`, `test:`, `chore:`).

## Testing

- **API**: `pytest` (`apps/api/tests/unit/`, `integration/`, and top-level `test_*.py`). `tests/conftest.py` **strictly requires `TEST_DATABASE_URL`** pointing to a reachable PostgreSQL test DB (never falls back to `DATABASE_URL`) and resets/seeds per test.
- **Web**: No unit/e2e test script in `apps/web/package.json`; validate via `pnpm lint` and `pnpm check-types`.

## Do / Don't

- **Do** create a new branch and `.agents/plans/*_plan.md` before editing (see `Required workflow` above).
- **Do** run `pnpm generate:client` and `pnpm check-types` after modifying FastAPI routes or schemas.
- **Do** run the API worker (`python -m app.worker`) for background portal sync jobs.
- **Do** centralize all settings and secrets in `apps/api/app/core/config.py` (`Settings`); never use scattered `os.getenv` calls or insecure secret defaults.
- **Don't** edit any files inside `packages/ui/` (shadcn/ui); create wrapper components in `apps/web/components/` instead.
- **Don't** edit `docker-compose.yaml` or `.docker/*` unless explicitly instructed.
- **Don't** edit generated `packages/api-client/src/schema.d.ts` by hand.
- **Don't** bypass `apps/web/app/api/[...path]/route.ts` for browser requests; same-origin proxying is required for auth cookies.
- **Don't** run `pnpm seed:reset` on non-disposable databases (drops schema).

## Security & Secrets

- Required env vars (`apps/api/app/core/config.py`): `SECRET_KEY`, `DATABASE_PASSWORD` (or `DATABASE_URL`). `COOKIE_SECURE=true` in HTTPS production.
- `PORTAL_SECRET_KEY` and `CITIZEN_ID_KEY` (with fallback to `SECRET_KEY`) derive Fernet encryption and HMAC keys for portal credentials and PDPA `citizen_id` (`apps/api/app/db/security.py`); use `apps/api/scripts/rotate_encryption_keys.py` when rotating keys.
- Never commit `.env`, `.env.*`, `*.pem`, `*.key`, `*.crt`, or real Paolo portal credentials.

## Known Issues / Gotchas

- Client-side `apps/web/lib/api/client.ts` throttles data-table endpoints (`50` calls / `10s`) to match backend rate limiting.

## Workflow

1. Follow `Required workflow` (new Git branch + `.agents/plans/*_plan.md`).
2. Implement changes; if API routes/schemas changed, run `pnpm generate:client`.
3. Run `pnpm lint`, `pnpm check-types`, `pnpm format:check`, and `pnpm test` (with `TEST_DATABASE_URL`).
4. Update docs if commands, env vars, or architecture changed.
