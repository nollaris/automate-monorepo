# AGENTS.md

Guidelines for AI agents working on **Automate**, a hospital IT request-management system.

When instructions conflict, prioritize explicit user requirements, security, and data integrity. Explain the conflict before proceeding.

## 1. Project Overview

- **Request categories:** `ad`, `email`, `internet`, `webapp`, `vpn`
- **Roles:** `admin`, `operator`, `audit`
- **Features:** approval workflows, PDF form parsing, Paolo/Phyathai portal sync (`httpx`, BeautifulSoup), RBAC, audit logging

**Stack** (exact versions live in the manifests):

- Monorepo: pnpm 11 (`>=11.0.0`), Turborepo, Node.js `>=20.9.0` (Docker: `node:26-alpine`)
- Web: Next.js 16 (App Router), React 19, TypeScript, Tailwind CSS 4, TanStack Query, React Hook Form, Zod, openapi-fetch
- API: Python `>=3.12` (managed with `uv`), FastAPI, Pydantic, psycopg, PyJWT, cryptography, pypdf
- Database: PostgreSQL 16

```text
apps/web/          Next.js frontend (app/(app), app/(auth), components/{requests/}, hooks/, lib/{api/,adscript/})
apps/api/          FastAPI backend (app/{routers,services,db/{urgent/},schemas,core,parsers,queue}, worker.py, scripts/, tests/)
packages/          api-client, ui, eslint-config, typescript-config
.agents/plans/     Implementation plans
.docker/           Docker configuration
```

## 2. Workflow

### 2.1 Before implementing

1. Run `git branch --show-current`, `git status --short`, `git diff`, `git diff --cached`.
2. Identify existing user changes, including untracked files. Do not assume they belong to the current task.
3. Inspect the relevant code, configuration, and dependencies. Check side effects, reuse options, and security, compatibility, and database impact.
4. For substantive tasks, write `.agents/plans/<task-name>_plan.md` covering objective, scope, affected files, steps, risks, verification, and acceptance criteria. Trivial changes need no plan.

### 2.2 While implementing

- Implement only what the task requires. No opportunistic refactoring, unrelated formatting, or unjustified dependencies.
- Do not remove or replace existing code without understanding its dependencies.
- If extra changes are needed, explain why and update the plan. Proceed only within the authorized scope.

### 2.3 Verify, commit, report

1. Run the checks in section 6.
2. Review the full diff for unintended changes and secrets.
3. Stage only task-related files, review the staged diff, and commit immediately.
4. Verify with `git log -1 --oneline` and `git status --short`.
5. Report: summary, files changed, commands run with results, skipped checks and reasons, commit hash and message, known limitations.

If verification fails, fix it when in scope. If blocked, report it and get authorization before committing unverified work. If a commit fails, report the error and preserve all changes. Do not create empty commits.

## 3. Git Policy

- **Work directly on `main`. Never create branches of any kind.**
- If the active branch is not `main`, stop and ask before switching.
- **Every completed task that changes files gets its own commit**, using Conventional Commits: `<type>(<scope>): <description>` (`feat`, `fix`, `refactor`, `perf`, `test`, `docs`, `style`, `build`, `ci`, `chore`, `revert`).

**Require explicit authorization:** push (including force push), switching or merging branches, deleting branches, `reset`, `stash`, `clean -fd`, amending or rewriting history, and anything that discards or overwrites existing changes.

**Never:** use `--no-verify`, stage all files indiscriminately, or commit secrets.

## 4. Architecture and Code

### 4.1 Backend

- Layering: `Router → Service → Database`.
  - Routers handle HTTP and schema validation only.
  - Services hold business logic and integrations, independent of FastAPI routing where practical.
  - All SQL stays in `db/`.
- Schemas are Pydantic models.
- Return `ApiResponse[T]` via `api_success()` (`app/schemas/common.py`). Raise `AppError` subclasses (`app/core/exceptions.py`).
- `app/worker.py` may import `services/sync`, `db`, and `queue`. It must **never** import `fastapi` or `routers/`.

### 4.2 Frontend

- Put route-specific components in colocated `_components/`; shared ones in `apps/web/components/` (e.g., `components/requests/` shared by `/requests` and `/history`) or `@repo/ui`.
- Put reusable client hooks in `apps/web/hooks/`; keep shared pure helpers in `apps/web/lib/` (e.g., `lib/adscript/`, `lib/username.ts`, `lib/request-filters.ts`, `lib/validation-patterns.ts`).
- Keep API wrappers in `apps/web/lib/api/` using `@repo/api-client` (`authFetch` + existing token refresh; multipart/binary uploads use `authFetch` directly).
- All browser API requests go through `apps/web/app/api/[...path]/route.ts`; authentication cookies depend on it.
- Client throttling in `lib/api/client.ts` (50 calls / 10 s) matches backend limits. Check both sides before changing it.
- Preserve accessibility and responsive behavior. Do not add a second component library without justification.

### 4.3 Style

- Python: Ruff with the project config (line length 88; rules `E,F,I,UP,B`; ignores `E501,B008,B904`). Use type hints. Never silently swallow errors.
- TypeScript: strict typing; avoid `any` and unnecessary assertions.
- Format with Prettier (JS/TS) and Ruff (Python).
- Do not rename public APIs, API fields, database columns, or shared types without considering compatibility.

## 5. Restricted Areas

### 5.1 Files

- `packages/ui/`: do not modify without authorization; wrap in `apps/web/components/` instead.
- `docker-compose.yaml`, `.docker/*`: change only if instructed or required by an approved task; explain the deployment impact.
- `packages/api-client/src/schema.d.ts`: generated, never edit by hand. After changing routes or schemas, run `pnpm generate:client` then `pnpm check-types`.

### 5.2 Database

- All schema changes go through `app/db/migrations.py` (no Alembic), run by `db.init_db()` under advisory locks.
- Migrations must be idempotent where applicable, preserve data, work on both fresh and existing databases, and consider deployment order and rollback.
- Never run destructive operations without authorization.

### 5.3 Security

- All settings go through `Settings` in `app/core/config.py`. No scattered `os.getenv()`, hardcoded secrets, or insecure defaults.
- Required: `SECRET_KEY`, and `DATABASE_PASSWORD` or `DATABASE_URL`. Production HTTPS: `COOKIE_SECURE=true`.
- `PORTAL_SECRET_KEY` and `CITIZEN_ID_KEY` fall back to `SECRET_KEY`. Encryption/HMAC is in `app/db/security.py`; rotation in `scripts/rotate_encryption_keys.py`. Do not change formats or key derivation without a compatibility and recovery plan.
- Sensitive data: passwords, portal credentials, citizen IDs, tokens, keys, sessions, PII. Never log or unnecessarily expose it.
- Enforce authorization on the backend, apply least privilege, and preserve audit trails.
- Never commit `.env`, `.env.*`, `*.pem`, `*.key`, `*.crt`, or real portal credentials.

## 6. Verification

Commands: `pnpm setup | seed | dev | dev:web | dev:api | build | build:web | build:api | lint | check-types | format | format:check | test | generate:client`

| Change                   | Required checks                            |
| ------------------------ | ------------------------------------------ |
| Frontend UI              | lint, check-types                          |
| Frontend API integration | lint, check-types, relevant API tests      |
| Backend service          | Ruff, relevant Pytest                      |
| API routes / schemas     | Ruff, Pytest, generate:client, check-types |
| Database migrations      | Migration verification, integration tests  |
| Auth                     | Security and integration tests             |
| Portal sync              | Relevant unit / integration tests          |
| Build / dependencies     | Relevant build, check-types                |
| Documentation only       | Review content and references              |
| Release                  | Full quality and test suite                |

- API tests (`apps/api/tests/`) require `TEST_DATABASE_URL` and reset data. **Never point it at production** or fall back to `DATABASE_URL`. Pure unit tests without DB can run with `uv run --frozen pytest --noconftest`.
- Frontend unit tests run via `pnpm --filter @repo/web test` (`node --test lib/adscript.test.mjs`). There are no frontend E2E tests; type checking does not prove runtime behavior.
- Report each check as **PASS**, **FAIL**, **SKIPPED**, or **BLOCKED**. Never claim a check that was not run.
- If prerequisites are missing (`node_modules`, `apps/api/.venv`, env config, PostgreSQL), report it; do not alter the environment outside the task.

Update documentation when a change affects architecture, API contracts, environment variables, setup, schema, deployment, security, or operations.
