# Automate Monorepo

A high-performance full-stack monorepo integrating **Next.js** (frontend) and **FastAPI** (backend), coordinated by **Turborepo** with **pnpm** and **uv**.

---

## Architecture Overview

- **`apps/web`**: Next.js 15 (App Router, React 19, TypeScript, Tailwind CSS v4, Vitest)
  - Configured with Next.js rewrites to proxy `/api/*` to the FastAPI backend.
- **`apps/api`**: FastAPI service (Python 3.12+, `uv`, `ruff`, `pytest`)
  - Automatic OpenAPI schema generation (`openapi.json`).
- **`packages/api-client`**: Type-safe client library powered by `openapi-fetch` + `openapi-typescript`
  - Zero manual typing required: types auto-generate directly from FastAPI's OpenAPI specification.
- **`packages/typescript-config`**: Shared `tsconfig.json` configurations.
- **`packages/eslint-config`**: Shared ESLint configurations.

---

## Quick Start (Native Local Development)

### Prerequisites

- [Node.js](https://nodejs.org/) `>= 20` (Node 22 LTS recommended)
- [pnpm](https://pnpm.io/) `>= 9`
- [Python](https://www.python.org/) `>= 3.12`
- [uv](https://github.com/astral-sh/uv) (Astral's fast Python package manager)

```bash
# 1. Install Node.js dependencies, sync Python .venv, and generate TypeScript API client
pnpm setup

# 2. Configure .env from .env.example and seed PostgreSQL schema + default RBAC users
cp .env.example .env
pnpm seed

# 3. Start both Next.js and FastAPI concurrently in dev mode
pnpm dev
```

- **Frontend**: [http://localhost:3000](http://localhost:3000)
- **FastAPI Backend**: [http://localhost:8000](http://localhost:8000)
- **FastAPI Interactive Docs**: [http://localhost:8000/docs](http://localhost:8000/docs)

---

## Docker Workflow

Dockerfiles, ignore files, and Compose configurations are organized under [`docker/`](./docker/README.md) to support three workflows:

```bash
# 1. Build and start all services from source (via root docker-compose.yml or docker/compose/compose.build.yml)
docker compose up --build -d

# 2. Run from pre-built images
docker compose --env-file .env -f docker/compose/compose.image.yml up -d

# 3. Stop services
docker compose down
```

See [docker/README.md](./docker/README.md) for standalone `docker build`, image export/push, and deployment details.

---

## Monorepo Commands

| Command                | Description                                                     |
| :--------------------- | :-------------------------------------------------------------- |
| `pnpm setup`           | Install Node deps, sync Python `.venv`, and generate API client |
| `pnpm seed`            | Initialize database schema and seed default RBAC users          |
| `pnpm seed:sample`     | Seed schema, default RBAC users, and sample request records     |
| `pnpm seed:reset`      | Drop all tables and re-initialize database schema (destructive) |
| `pnpm dev`             | Start all apps in watch/development mode via Turborepo          |
| `pnpm dev:web`         | Start only the Next.js frontend (`@repo/web`) in dev mode       |
| `pnpm dev:api`         | Start only the FastAPI backend (`@repo/api`) in dev mode        |
| `pnpm build`           | Build all apps and packages                                     |
| `pnpm start`           | Start production servers across workspaces                      |
| `pnpm test`            | Run tests concurrently (`pytest` for API, `vitest` for Web)     |
| `pnpm lint`            | Run linters (`ruff` for Python, `eslint` for TypeScript)        |
| `pnpm check-types`     | Typecheck all TypeScript workspaces                             |
| `pnpm generate:client` | Export OpenAPI from FastAPI & regenerate TypeScript types       |
| `pnpm format`          | Format repository code using Prettier & Ruff                    |
| `pnpm format:check`    | Check formatting across repository using Prettier & Ruff        |

---

## End-to-End Type Safety

When you add or update an endpoint in FastAPI:

1. Update your endpoint / Pydantic model in `apps/api/app/api/routes.py`.
2. Run:
   ```bash
   pnpm generate:client
   ```
3. Your frontend in `apps/web` will immediately receive full autocomplete and type checks for routes, parameters, request bodies, and response types through `@repo/api-client`.