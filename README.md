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

## Setup (local development)

### Prerequisites

- [Node.js](https://nodejs.org/) `>= 20` (Node 22 LTS recommended)
- [pnpm](https://pnpm.io/) `>= 9`
- [Python](https://www.python.org/) `>= 3.12`
- [uv](https://github.com/astral-sh/uv) (Python package manager)
- A running PostgreSQL 16 server (or use Docker, see below)
- [Docker](https://docs.docker.com/get-docker/) with Compose v2 (only for building images and running containers)

### Steps

```bash
# 1. Install Node.js dependencies, sync the Python .venv, and generate the TypeScript API client
pnpm setup

# 2. Create your environment file
cp .env.example .env
```

Edit `.env` and set at least:

- `SECRET_KEY`: generate one with `openssl rand -hex 32`.
- `DATABASE_PASSWORD` and the other `DATABASE_*` values for your PostgreSQL server.
- `ADMIN_PASSWORD`: password for the initial admin account.
- `COOKIE_SECURE=false` when you use plain `http://localhost` (set it to `true` only over HTTPS).

```bash
# 3. Create the database schema and the default RBAC users
pnpm seed

# 4. Start Next.js and FastAPI in dev mode
pnpm dev
```

- **Frontend:** http://localhost:3000
- **FastAPI backend:** http://localhost:8000
- **FastAPI interactive docs:** http://localhost:8000/docs

> [!NOTE]
> Hostnames depend on where the app runs. With `pnpm dev`, use `DATABASE_HOST=localhost` and `API_URL=http://localhost:8000`. With Docker Compose, the stack uses `postgres` and `http://api:8000` by default.

### Environment variables

All services read configuration from environment variables. A `.env` file is only a convenience for Compose and local development. The images do not need one.

| Variable                                           | Required | Default                 | Description                                                    |
| :------------------------------------------------- | :------- | :---------------------- | :------------------------------------------------------------- |
| `SECRET_KEY`                                       | Yes      | none                    | Secret used to sign tokens. Use a long random value.           |
| `DATABASE_PASSWORD`                                | Yes      | none                    | PostgreSQL password.                                           |
| `DATABASE_HOST` / `DATABASE_PORT`                  | No       | `localhost` / `5432`    | PostgreSQL address. Compose overrides the host with `postgres`. |
| `DATABASE_USER` / `DATABASE_NAME`                  | No       | `automate` / `automate` | PostgreSQL user and database.                                  |
| `ADMIN_USERNAME` / `ADMIN_PASSWORD`                | No       | `admin` / empty         | Initial admin account used by the seed script.                 |
| `NEXT_PUBLIC_URL`                                  | Yes (production) | none            | Public URL of the web app. The API uses it for its CORS allowlist. |
| `COOKIE_SECURE`                                    | No       | `false` (`true` in `.env.example`) | Send cookies over HTTPS only. Keep `false` for plain HTTP. |
| `JWT_ALGORITHM`                                    | No       | `HS256`                 | JWT signing algorithm.                                         |
| `ACCESS_TOKEN_EXPIRE_MINUTES`                      | No       | `5`                     | Access token lifetime.                                         |
| `REFRESH_TOKEN_EXPIRE_DAYS`                        | No       | `1`                     | Refresh token lifetime.                                        |
| `API_URL`                                          | No       | `http://api:8000`       | Internal API address that the web server proxies `/api/*` to.  |
| `NEXT_PUBLIC_API_URL`                              | No       | `http://localhost:8000` | API address for local development.                             |
| `API_PORT` / `WEB_PORT`                            | No       | `8000` / `3000`         | Ports the services listen on.                                  |
| `FORWARDED_ALLOW_IPS`                              | No       | `*`                     | Proxy IPs the API trusts for `X-Forwarded-*` headers.          |
| `API_IMAGE` / `WEB_IMAGE` / `IMAGE_TAG`            | No       | `automate-api` / `automate-web` / `latest` | Image names and tag used by `compose.image.yml`. |
| `TZ`                                               | No       | `Asia/Bangkok`          | Container time zone.                                           |

See [`.env.example`](./.env.example) for the full template.

---

## Build Docker images

Two images are built from the repo root. Each image is multi-stage and runs as a non-root user with a built-in healthcheck.

| Image          | Dockerfile               | Build context | Notes                                                                         |
| :------------- | :----------------------- | :------------ | :---------------------------------------------------------------------------- |
| `automate-api` | `.docker/api/Dockerfile` | `./apps/api`  | FastAPI on Python 3.12 with `uv` and Playwright Chromium. Runs a single worker. |
| `automate-web` | `.docker/web/Dockerfile` | `.` (root)    | Next.js standalone build on Node 22 Alpine.                                   |

```bash
# Build with the pnpm shortcuts (tag: latest)
pnpm docker:build:api
pnpm docker:build:web

# Or run docker build directly and choose your own tag
docker build -f .docker/api/Dockerfile -t automate-api:1.0.0 ./apps/api
docker build -f .docker/web/Dockerfile -t automate-web:1.0.0 .
```

Publish or move the images to your server:

```bash
# Push to a registry
docker tag automate-api:1.0.0 registry.example.com/automate-api:1.0.0
docker tag automate-web:1.0.0 registry.example.com/automate-web:1.0.0
docker push registry.example.com/automate-api:1.0.0
docker push registry.example.com/automate-web:1.0.0

# Or export to a file and load it on the server
docker save automate-api:1.0.0 automate-web:1.0.0 -o automate-images.tar
docker load -i automate-images.tar
```

> [!NOTE]
> The images contain no secrets. Pass all configuration at runtime as environment variables.

---

## Run in production

### Option A: Docker Compose from pre-built images (recommended)

[`.docker/compose/compose.image.yml`](./.docker/compose/compose.image.yml) starts PostgreSQL, the API and the web app. PostgreSQL is not published to the host. The web app binds to `127.0.0.1:3000` so a reverse proxy (Nginx, HAProxy) can sit in front of it.

```bash
# 1. Provide the configuration, either with a .env file...
cp .env.example .env   # then edit SECRET_KEY, DATABASE_PASSWORD, ADMIN_PASSWORD, NEXT_PUBLIC_URL
# ...or by exporting variables in your shell, CI or platform (for example Portainer)
export SECRET_KEY="$(openssl rand -hex 32)"
export DATABASE_PASSWORD="a-strong-password"
export NEXT_PUBLIC_URL="https://automate.example.com"

# 2. Optional: pin the image names and tag
export API_IMAGE=registry.example.com/automate-api
export WEB_IMAGE=registry.example.com/automate-web
export IMAGE_TAG=1.0.0

# 3. Start the stack
docker compose -f .docker/compose/compose.image.yml up -d
# With a .env file: pnpm docker:up:image

# 4. Create the schema and the default users (first deployment only)
docker compose -f .docker/compose/compose.image.yml exec api python -m app.seed

# 5. Check status and logs
docker compose -f .docker/compose/compose.image.yml ps
docker compose -f .docker/compose/compose.image.yml logs -f api web

# 6. Stop the stack
docker compose -f .docker/compose/compose.image.yml down
```

### Option B: `docker run`

Use this for Kubernetes, ECS or a single host with an existing PostgreSQL server. Both containers must share a Docker network so the web app can reach the API.

```bash
docker network create automate-network

docker run -d --name automate-api --network automate-network \
  -e SECRET_KEY="$(openssl rand -hex 32)" \
  -e DATABASE_HOST="your-db-host" \
  -e DATABASE_PORT="5432" \
  -e DATABASE_USER="automate" \
  -e DATABASE_PASSWORD="a-strong-password" \
  -e DATABASE_NAME="automate" \
  -e COOKIE_SECURE="true" \
  -e NEXT_PUBLIC_URL="https://automate.example.com" \
  --shm-size=1g \
  automate-api:1.0.0

docker run -d --name automate-web --network automate-network \
  -p 127.0.0.1:3000:3000 \
  -e API_URL="http://automate-api:8000" \
  -e NEXT_PUBLIC_URL="https://automate.example.com" \
  automate-web:1.0.0

# Create the schema and the default users (first deployment only)
docker exec automate-api python -m app.seed
```

### Production checklist

- Serve the app over HTTPS and keep `COOKIE_SECURE=true`.
- Set `NEXT_PUBLIC_URL` to the exact public URL, or the API will reject cross-origin requests.
- Use a unique `SECRET_KEY`, `DATABASE_PASSWORD` and `ADMIN_PASSWORD`. Never commit them.
- Point your reverse proxy at `127.0.0.1:3000` and narrow `FORWARDED_ALLOW_IPS` to the proxy address.
- Do not publish PostgreSQL's port (`5432`) to the internet.
- Run one API container only. Sync job state is kept in memory, so extra replicas or workers would not share it.
- Health endpoints: the API answers on `GET /health`, and the web app on `/`. Docker uses both for container health.
- `app.seed --reset` drops all tables. Do not run it on a production database.

### Build and run from source with Compose (testing)

```bash
# Build the images and start the full stack (PostgreSQL is bound to 127.0.0.1:5432)
pnpm docker:up        # same as: docker compose up --build -d

# Stop it
pnpm docker:down
```

See [.docker/README.md](./.docker/README.md) for more Docker details.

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