# Automate

A full-stack request-management system for hospital IT operations. Automate lets teams submit, review, and track access and account requests, import data from uploaded forms, synchronize requests from the Paolo portal, and keep a complete audit trail, all behind role-based access control.

The project is a monorepo containing a **Next.js** web application and a **FastAPI** backend, with a generated, fully typed API client shared between them.

## Table of Contents

- [Features](#features)
- [Tech Stack](#tech-stack)
- [Architecture](#architecture)
- [Project Structure](#project-structure)
- [Getting Started](#getting-started)
- [Configuration](#configuration)
- [Usage](#usage)
- [Development Workflow](#development-workflow)
- [Deployment](#deployment)
- [Security Notes](#security-notes)
- [License](#license)

## Features

- **Authentication:** cookie-based sessions with short-lived access tokens and refresh tokens
- **Role-based access:** `admin`, `operator`, and `audit` roles, plus user and role management
- **Request management:** list, filter, view, and update the status of requests
- **Uploads and exports:** parse uploaded PDF forms and export request data
- **Paolo portal synchronization:** manual and scheduled sync, configurable from the UI
- **Audit and application logs:** searchable log views for traceability
- **End-to-end type safety:** TypeScript types generated from the FastAPI OpenAPI schema

## Tech Stack

| Layer            | Technology                                       |
| ---------------- | ------------------------------------------------ |
| Web              | Next.js 16, React 19, TypeScript, Tailwind CSS 4 |
| API              | FastAPI, Pydantic, PostgreSQL, httpx             |
| Monorepo tooling | pnpm 11 workspaces, Turborepo                    |
| Python tooling   | Python 3.12, `uv`                                |
| Deployment       | Docker, Docker Compose (multi-stage images)      |

## Architecture

```text
Browser ──► Next.js (apps/web) ──/api/*──► FastAPI (apps/api) ──► PostgreSQL (LISTEN/NOTIFY queue)
                                                                        ▲
                                                                        │
                                               Worker (app.worker) ─────┘
                                                    │
                                                    └──► httpx + BS4 ──► Paolo & Phyathai portals
```

- The web app serves the UI and proxies every `/api/*` request to the API (same-origin), so cookies work without extra CORS handling in production.
- The proxy uses longer timeouts for uploads and exports.
- Synchronization jobs are queued in PostgreSQL (`sync_history`) and executed by the dedicated `python -m app.worker` process using `httpx` and `BeautifulSoup`, allowing the API to scale across multiple workers.

## Project Structure

```text
.
├── apps/
│   ├── web/                 # Next.js frontend and /api proxy
│   └── api/                 # FastAPI backend, database access, seed tools, tests
├── packages/
│   ├── api-client/          # Generated OpenAPI TypeScript types
│   ├── ui/                  # Shared React components
│   ├── eslint-config/       # Shared ESLint configuration
│   └── typescript-config/   # Shared tsconfig presets
├── docker/
│   ├── api/                 # API Dockerfile
│   └── web/                 # Web Dockerfile
└── docker-compose.yaml
```

## Getting Started

### Prerequisites

- Node.js 20.9 or newer
- pnpm 11 or newer
- Python 3.12 and [`uv`](https://docs.astral.sh/uv/)
- PostgreSQL 16, or Docker to run it in a container

### 1. Start PostgreSQL

If you do not have a local PostgreSQL instance, run one with Docker:

```bash
docker run --name automate-postgres \
  -e POSTGRES_USER=automate \
  -e POSTGRES_PASSWORD=replace-with-a-strong-password \
  -e POSTGRES_DB=automate \
  -p 127.0.0.1:5432:5432 \
  -v automate-postgres-data:/var/lib/postgresql/data \
  -d postgres:16-alpine
```

### 2. Create the per-app `.env` files

Copy the example file inside each app:

```bash
cp apps/api/.env.example apps/api/.env
cp apps/web/.env.example apps/web/.env
```

Minimal values for `apps/api/.env`:

```dotenv
SECRET_KEY=replace-with-a-long-random-secret
DATABASE_PASSWORD=replace-with-a-strong-database-password
DATABASE_HOST=127.0.0.1
DATABASE_PORT=5432
DATABASE_USER=automate
DATABASE_NAME=automate
ADMIN_PASSWORD=replace-with-an-admin-password
NEXT_PUBLIC_URL=http://localhost:3000
COOKIE_SECURE=false
```

Minimal values for `apps/web/.env`:

```dotenv
API_URL=http://127.0.0.1:8000
```

Generate a strong secret with:

```bash
openssl rand -hex 32
```

### 3. Install dependencies and seed the database

```bash
pnpm setup
pnpm seed
```

- `pnpm setup` installs workspace dependencies, creates the API virtual environment, and generates `packages/api-client/src/schema.d.ts` from the OpenAPI schema.
- `pnpm seed` creates the database schema and the default accounts: `admin` (or `ADMIN_USERNAME`), `operator`, and `audit`. If `ADMIN_PASSWORD` is not set, a temporary password is generated and printed.

### 4. Run the development servers

```bash
pnpm dev
```

| Service      | URL                                |
| ------------ | ---------------------------------- |
| Web          | http://localhost:3000              |
| API          | http://localhost:8000              |
| Swagger UI   | http://localhost:8000/docs         |
| OpenAPI JSON | http://localhost:8000/openapi.json |

To run only one application or the background worker:

```bash
pnpm dev:web
pnpm dev:api
pnpm --filter @repo/api worker
```

## Configuration

| Variable                      | Default                              | Description                                                                      |
| ----------------------------- | ------------------------------------ | -------------------------------------------------------------------------------- |
| `SECRET_KEY`                  | required                             | Secret used for JWT signing                                                      |
| `DATABASE_PASSWORD`           | required                             | PostgreSQL password                                                              |
| `DATABASE_HOST`               | `localhost`                          | PostgreSQL host                                                                  |
| `DATABASE_PORT`               | `5432`                               | PostgreSQL port                                                                  |
| `DATABASE_USER`               | `automate`                           | PostgreSQL user                                                                  |
| `DATABASE_NAME`               | `automate`                           | PostgreSQL database name                                                         |
| `DATABASE_URL`                | derived                              | Optional full PostgreSQL DSN, overrides the parts above                          |
| `PORTAL_SECRET_KEY`           | fallback `SECRET_KEY`                | Dedicated key for portal sync credentials                                        |
| `CITIZEN_ID_KEY`              | fallback `SECRET_KEY`                | Dedicated key for PDPA `citizen_id` encryption & HMAC                            |
| `URGENT_PASSWORD_KEY`         | none (required for urgent passwords) | Dedicated 32-byte AES-256-GCM key (hex64 or base64); no fallback to `SECRET_KEY` |
| `RUN_DB_MIGRATIONS`           | `true`                               | Run schema DDL on startup (`false` to use `app.db.migrate`)                      |
| `PAOLO_BASE_URL`              | required for worker                  | Paolo portal base URL                                                            |
| `PHYATHAI_BASE_URL`           | required for worker                  | Phyathai portal base URL                                                         |
| `SYNC_AUTH_URL`               | required for worker                  | OIDC SSO base URL                                                                |
| `PAOLO_SKIP_EXISTING`         | `true`                               | Skip already-synced records during portal sync                                   |
| `ADMIN_USERNAME`              | `admin`                              | Username of the initial admin                                                    |
| `ADMIN_PASSWORD`              | generated                            | Password of the initial admin                                                    |
| `NEXT_PUBLIC_URL`             | empty                                | Public web origin, added to the API CORS allowlist                               |
| `CORS_ORIGINS`                | empty                                | Extra comma-separated CORS origins                                               |
| `COOKIE_SECURE`               | `false`                              | Set `true` when serving over HTTPS                                               |
| `JWT_ALGORITHM`               | `HS256`                              | JWT signing algorithm                                                            |
| `ACCESS_TOKEN_EXPIRE_MINUTES` | `5`                                  | Access-token lifetime                                                            |
| `REFRESH_TOKEN_EXPIRE_DAYS`   | `1`                                  | Refresh-token lifetime                                                           |
| `API_URL`                     | `http://127.0.0.1:8000`              | API address used by the Next.js proxy                                            |
| `NEXT_PUBLIC_API_URL`         | unset                                | Alternative proxy target override                                                |
| `FORWARDED_ALLOW_IPS`         | `127.0.0.1`                          | Trusted reverse-proxy addresses (Docker deployment)                              |
| `WEB_PORT`                    | `3000`                               | Published web port (Docker Compose)                                              |

Paolo portal credentials are entered in the sync UI or passed to the sync API; they are not stored in environment variables.

## Usage

1. Open http://localhost:3000 and sign in with a seeded account (for example `admin` and your `ADMIN_PASSWORD`).
2. Use **Requests** to browse, filter, and update requests, or upload forms for parsing.
3. Use the **Paolo sync** settings to run a synchronization or configure a schedule.
4. Use the **Logs** views to review audit and application activity.
5. Manage users and roles from the admin pages.

For API access, see the interactive documentation at `/docs`.

## Development Workflow

Protect `main` with the [recommended GitHub branch ruleset](./docs/git-branch-protection.md).

### Commands

| Command                | Description                                            |
| ---------------------- | ------------------------------------------------------ |
| `pnpm setup`           | Install dependencies and generate the API client       |
| `pnpm seed`            | Create the schema and seed default users               |
| `pnpm seed:sample`     | Seed default users plus sample requests                |
| `pnpm seed:reset`      | **Destructive:** drop and recreate the database schema |
| `pnpm dev`             | Run web and API in development mode                    |
| `pnpm build`           | Build all workspaces                                   |
| `pnpm start`           | Start the built workspaces                             |
| `pnpm test`            | Run tests                                              |
| `pnpm lint`            | Run TypeScript and Python linters                      |
| `pnpm check-types`     | Type-check all TypeScript workspaces                   |
| `pnpm format`          | Format the codebase                                    |
| `pnpm format:check`    | Check formatting without changing files                |
| `pnpm generate:client` | Export OpenAPI and regenerate the TypeScript types     |

### Changing the API

1. Edit routes or schemas under `apps/api/app/routers/` or `apps/api/app/schemas/`.
2. Run `pnpm generate:client`.
3. Run `pnpm check-types` to confirm the web app still matches the API.

The web app consumes the generated types through `@repo/api-client`.

## Deployment

### Build the images

```bash
docker build -f docker/api/Dockerfile -t automate-api:latest ./apps/api
docker build -f docker/web/Dockerfile -t automate-web:latest .
```

- **API image:** Python 3.12 with `uv`, a non-root user, two Uvicorn workers, and a `/health` endpoint.
- **Web image:** Node.js 26, Next.js standalone build, a non-root user, port `3000`.

### Run with Docker Compose

Create `apps/api/.env` and `apps/web/.env` from their `.env.example` templates.

In `apps/api/.env`:

```dotenv
SECRET_KEY=replace-with-a-long-random-secret
PORTAL_SECRET_KEY=
CITIZEN_ID_KEY=
URGENT_PASSWORD_KEY=
DATABASE_PASSWORD=replace-with-a-strong-password
DATABASE_HOST=postgres
DATABASE_PORT=5432
DATABASE_USER=automate
DATABASE_NAME=automate
NEXT_PUBLIC_URL=https://automate.example.com
ADMIN_USERNAME=admin
ADMIN_PASSWORD=replace-with-an-admin-password
COOKIE_SECURE=true
FORWARDED_ALLOW_IPS=127.0.0.1
TIMEZONE=Asia/Bangkok
```

In `apps/web/.env`:

```dotenv
API_URL=http://api:8000
WEB_PORT=3000
TIMEZONE=Asia/Bangkok
```

Then build/start the stack (passing both env files for Compose interpolation) and seed the database:

```bash
docker compose --env-file apps/api/.env --env-file apps/web/.env up -d --build
docker compose --env-file apps/api/.env --env-file apps/web/.env exec api python -m app.seed
docker compose --env-file apps/api/.env --env-file apps/web/.env ps
```

Useful commands:

```bash
docker compose logs -f api web
docker compose down
docker compose down --volumes   # destructive: deletes all database data
```

PostgreSQL data is stored in the named `automate_data` volume, and uploaded urgent request PDFs are stored in the named `automate_urgent_pdfs` volume. The database port is not published outside the Compose network.

### Production checklist

- [ ] Serve the web app over HTTPS and set `COOKIE_SECURE=true`
- [ ] Set `NEXT_PUBLIC_URL` to the exact public web origin
- [ ] Use unique, strong values for `SECRET_KEY`, `DATABASE_PASSWORD`, and `ADMIN_PASSWORD` (and configure `PORTAL_SECRET_KEY`, `CITIZEN_ID_KEY`, and `URGENT_PASSWORD_KEY` as needed)
- [ ] Restrict `FORWARDED_ALLOW_IPS` to your trusted reverse proxy
- [ ] Put the web app behind a reverse proxy and keep PostgreSQL off the public network
- [ ] Run the API (2 Uvicorn workers) alongside the dedicated `worker` container
- [ ] Pin image tags and scan images before deploying
- [ ] Back up both the `automate_data` and `automate_urgent_pdfs` volumes before upgrades or resets

## Security Notes

- Never commit `.env` files or real credentials.
- Change all default and sample passwords before exposing the system.
- Keep access tokens short-lived and `COOKIE_SECURE=true` in production.
- Review audit logs regularly.

## License

Add your license here (for example, MIT or "Proprietary, internal use only").
