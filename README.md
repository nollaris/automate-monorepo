# Automate Monorepo

A high-performance full-stack monorepo integrating **Next.js** (frontend) and **FastAPI** (backend), coordinated by **Turborepo** with **pnpm** and **uv**.

---

## 🏗️ Architecture Overview

- **`apps/web`**: Next.js 15 (App Router, React 19, TypeScript, Tailwind CSS v4, Vitest)
  - Configured with Next.js rewrites to proxy `/api/*` to the FastAPI backend.
- **`apps/api`**: FastAPI service (Python 3.12+, `uv`, `ruff`, `pytest`)
  - Automatic OpenAPI schema generation (`openapi.json`).
- **`packages/api-client`**: Type-safe client library powered by `openapi-fetch` + `openapi-typescript`
  - Zero manual typing required: types auto-generate directly from FastAPI's OpenAPI specification.
- **`packages/typescript-config`**: Shared `tsconfig.json` configurations.
- **`packages/eslint-config`**: Shared ESLint configurations.

---

## 🚀 Quick Start (Native Local Development)

### Prerequisites

- [Node.js](https://nodejs.org/) `>= 20` (Node 22 LTS recommended)
- [pnpm](https://pnpm.io/) `>= 9`
- [Python](https://www.python.org/) `>= 3.12`
- [uv](https://github.com/astral-sh/uv) (Astral's fast Python package manager)

```bash
# 1. Install Node.js dependencies across all workspaces
pnpm install

# 2. Sync Python virtualenv for FastAPI
pnpm --filter @repo/api build

# 3. Export OpenAPI schema and generate TypeScript client types
pnpm generate:client

# 4. Start both Next.js and FastAPI concurrently in dev mode
pnpm dev
```

- **Frontend**: [http://localhost:3000](http://localhost:3000)
- **FastAPI Backend**: [http://localhost:8000](http://localhost:8000)
- **FastAPI Interactive Docs**: [http://localhost:8000/docs](http://localhost:8000/docs)

---

## 🐳 Docker Workflow

Run the entire stack in isolated multi-stage containers:

```bash
# Build and start all services
docker compose up --build

# Run in background
docker compose up -d

# Stop services
docker compose down
```

---

## 🛠️ Monorepo Commands

| Command                | Description                                                 |
| :--------------------- | :---------------------------------------------------------- |
| `pnpm dev`             | Start all apps in watch/development mode via Turborepo      |
| `pnpm build`           | Build all apps and packages                                 |
| `pnpm test`            | Run tests concurrently (`pytest` for API, `vitest` for Web) |
| `pnpm lint`            | Run linters (`ruff` for Python, `eslint` for TypeScript)    |
| `pnpm check-types`     | Typecheck all TypeScript workspaces                         |
| `pnpm generate:client` | Export OpenAPI from FastAPI & regenerate TypeScript types   |
| `pnpm format`          | Format repository code using Prettier & Ruff                |

---

## 🔄 End-to-End Type Safety

When you add or update an endpoint in FastAPI:

1. Update your endpoint / Pydantic model in `apps/api/app/api/routes.py`.
2. Run:
   ```bash
   pnpm generate:client
   ```
3. Your frontend in `apps/web` will immediately receive full autocomplete and type checks for routes, parameters, request bodies, and response types through `@repo/api-client`.
