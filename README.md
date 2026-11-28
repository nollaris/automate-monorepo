# Automate Monorepo

A high-performance full-stack monorepo integrating **Next.js** (frontend) and **FastAPI** (backend), coordinated by **Turborepo** with **pnpm** and **uv**.

---

## Architecture Overview

- **`apps/web`**: Next.js 16 (App Router, React 19, TypeScript, Tailwind CSS v4)
  - Configured with Next.js Route Handler proxy (`/api/*`) forwarding same-origin requests to the FastAPI backend.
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

Edit `.env` and set:

- `SECRET_KEY`: generate one with `openssl rand -hex 32`.
- `DATABASE_PASSWORD` for your PostgreSQL server.
- `ADMIN_PASSWORD`: password for the initial admin account.
- `NEXT_PUBLIC_URL` and `FORWARDED_ALLOW_IPS` are only needed for production Compose; set them in a separate production env file as described below.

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

Services read configuration from environment variables. The checked-in `.env.example` contains secrets and deployment-specific values only; project defaults are defined in the application and Compose files. A `.env` file is a convenience for Compose and local development. The images do not need one.

| Variable                                | Required           | Default                                    | Description                                                                                                                                                                 |
| :-------------------------------------- | :----------------- | :----------------------------------------- | :-------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `SECRET_KEY`                            | Yes                | none                                       | Secret used to sign tokens. Use a long random value.                                                                                                                        |
| `DATABASE_PASSWORD`                     | Yes                | none                                       | PostgreSQL password.                                                                                                                                                        |
| `DATABASE_HOST` / `DATABASE_PORT`       | No                 | `localhost` / `5432`                       | PostgreSQL address for local development. Production Compose uses its internal `postgres:5432` service.                                                                     |
| `DATABASE_USER` / `DATABASE_NAME`       | No                 | `automate` / `automate`                    | PostgreSQL user and database.                                                                                                                                               |
| `ADMIN_USERNAME`                        | No                 | `admin`                                    | Initial admin username used by the seed script.                                                                                                                             |
| `ADMIN_PASSWORD`                        | Production Compose | none                                       | Initial admin password used by the seed script.                                                                                                                             |
| `NEXT_PUBLIC_URL`                       | Yes (production)   | none                                       | Public URL of the web app. The API uses it for its CORS allowlist.                                                                                                          |
| `COOKIE_SECURE`                         | No                 | `false` (`true` in production Compose)     | Send cookies over HTTPS only. Production Compose forces this on; local plain HTTP uses the default.                                                                         |
| `JWT_ALGORITHM`                         | No                 | `HS256`                                    | JWT signing algorithm.                                                                                                                                                      |
| `ACCESS_TOKEN_EXPIRE_MINUTES`           | No                 | `5`                                        | Access token lifetime.                                                                                                                                                      |
| `REFRESH_TOKEN_EXPIRE_DAYS`             | No                 | `1`                                        | Refresh token lifetime.                                                                                                                                                     |
| `API_URL`                               | No                 | `http://127.0.0.1:8000` in local dev       | Internal API address that the web server proxies `/api/*` to. Production Compose fixes this to `http://api:8000`.                                                           |
| `NEXT_PUBLIC_API_URL`                   | No                 | unset                                      | Optional API proxy override; do not set it in production Compose.                                                                                                           |
| `API_PORT`                              | No                 | `8000`                                     | API image listen port for direct container runs. Production Compose keeps the internal API port fixed at `8000`.                                                            |
| `WEB_PORT`                              | No                 | `3000`                                     | Host port mapped to the web container's fixed port `3000` by production Compose.                                                                                            |
| `WEB_BIND_IP`                           | No                 | `127.0.0.1`                                | Host IP that `docker-compose.yaml` binds `WEB_PORT` to. Keep `127.0.0.1` for a same-host reverse proxy; set `0.0.0.0` (or a specific interface IP) for external ingress.    |
| `POSTGRES_HOST_PORT`                    | No                 | `5432`                                     | Build-from-source Compose only: host-published PostgreSQL port (`127.0.0.1:<port>:5432`). Changing this does not affect the API's internal `postgres:5432` connection.      |
| `POSTGRES_VOLUME_NAME`                  | No                 | `automate-postgres-data`                   | Production Compose volume name. Keep the default to preserve existing data across upgrades; set a unique name per stack when running multiple independent Portainer Stacks. |
| `FORWARDED_ALLOW_IPS`                   | Production Compose | none                                       | Trusted proxy IPs/CIDRs for `X-Forwarded-*` headers. Required by production Compose; set narrowly.                                                                          |
| `IMAGE_REGISTRY`                        | No                 | unset                                      | Optional registry prefix (e.g. `ghcr.io/your-org`) prepended to `API_IMAGE` and `WEB_IMAGE` in `docker-compose.yaml`.                                                       |
| `API_IMAGE` / `WEB_IMAGE` / `IMAGE_TAG` | No                 | `automate-api` / `automate-web` / `latest` | Image names and tag used by `docker-compose.yaml`. Pin `IMAGE_TAG` to an immutable version (e.g. `1.0.0`) in production.                                                    |
| `TZ`                                    | No                 | `Asia/Bangkok`                             | Container time zone.                                                                                                                                                        |

Paolo portal credentials are entered when starting a sync (in the UI or CLI), not read from `.env`.

See [`.env.example`](./.env.example) for the secrets and deployment-specific settings. Defaults such as ports, database service host, token lifetimes, and timezone are configured by the project.

---

## Build Docker images

Two images are built from the repo root. Each image is multi-stage and runs as a non-root user with a built-in healthcheck.

| Image          | Dockerfile               | Build context | Notes                                                                           |
| :------------- | :----------------------- | :------------ | :------------------------------------------------------------------------------ |
| `automate-api` | `.docker/api/Dockerfile` | `./apps/api`  | FastAPI on Python 3.12 with `uv` and Playwright Chromium. Runs a single worker. |
| `automate-web` | `.docker/web/Dockerfile` | `.` (root)    | Next.js standalone build on Node 22 Alpine.                                     |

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

[`docker-compose.yaml`](./docker-compose.yaml) starts PostgreSQL, the API and the web app. PostgreSQL is not published to the host. The web app binds to `127.0.0.1:3000` so a reverse proxy (Nginx, HAProxy) can sit in front of it.

```bash
# 1. Use a separate production env file so local development settings cannot leak into deployment
cp .env.example .env.production
# Set SECRET_KEY, DATABASE_PASSWORD, ADMIN_PASSWORD, NEXT_PUBLIC_URL and FORWARDED_ALLOW_IPS in it.
# Alternatively inject the values through your platform and omit --env-file below;
# ensure no development .env file is loaded by Compose.
export SECRET_KEY="$(openssl rand -hex 32)"
export DATABASE_PASSWORD="a-strong-password"
export ADMIN_PASSWORD="a-strong-initial-password"
export NEXT_PUBLIC_URL="https://automate.example.com"
export FORWARDED_ALLOW_IPS="your-reverse-proxy-ip-or-cidr"

# 2. Optional: pin the image names and tag
export API_IMAGE=registry.example.com/automate-api
export WEB_IMAGE=registry.example.com/automate-web
export IMAGE_TAG=1.0.0

# 3. Start the stack
docker compose --env-file .env.production up -d

# 4. Create the schema and the default users (first deployment only)
docker compose --env-file .env.production exec api python -m app.seed

# 5. Check status and logs
docker compose --env-file .env.production ps
docker compose --env-file .env.production logs -f api web

# 6. Stop the stack
docker compose --env-file .env.production down
```

### Option B: Portainer Stack (prebuilt images)

Use [`docker-compose.yaml`](./docker-compose.yaml) directly in Portainer. The Portainer host does not need Node.js, pnpm, Python, or `uv`.

1. **Registry access:** If your images are in a private registry, add the registry credentials in Portainer (**Registries**) before deploying.
2. **Create Stack:** In Portainer (**Stacks → Add stack**), point to [`docker-compose.yaml`](./docker-compose.yaml) (from Git or upload/editor).
3. **Environment variables:** Configure these in Portainer's Stack **Environment variables** panel (never commit secrets to Git):
   - Required: `SECRET_KEY`, `DATABASE_PASSWORD`, `ADMIN_PASSWORD`, `NEXT_PUBLIC_URL`, `FORWARDED_ALLOW_IPS`
   - Image pinning: `IMAGE_REGISTRY` (optional, e.g. `ghcr.io/your-org`), `API_IMAGE` (default `automate-api`), `WEB_IMAGE` (default `automate-web`), and an immutable `IMAGE_TAG` (e.g. `1.0.0`).
   - Ingress & storage (optional): `WEB_BIND_IP` defaults to `127.0.0.1` for a same-host reverse proxy (change to `0.0.0.0` or a specific interface IP if your reverse proxy is on another host). `POSTGRES_VOLUME_NAME` defaults to `automate-postgres-data` to preserve existing data; set a unique name only when deploying a separate independent stack on the same host.
4. **Deploy & seed (first deployment only):** Deploy the stack, then open a console in the `api` container and run `python -m app.seed`.
5. **Verify health:** Confirm `postgres`, `api`, and `web` all report `healthy` in Portainer.
6. **Update & rollback:** Change `IMAGE_TAG` to a new immutable version (or revert to the previous tag to roll back) and redeploy the Stack with image pull enabled. PostgreSQL data persists in the `postgres-data` volume independently of container replacement.

> [!NOTE]
> **Image size vs. runtime CPU/memory:** Reducing image disk size shrinks pulled layers and storage on disk, whereas runtime CPU/memory limits bound container execution. Keep `shm_size: "1gb"` and a single Uvicorn worker (`--workers 1`), and only set restrictive CPU/memory limits after measuring idle and Playwright portal sync usage on your target host.

### Option C: `docker run`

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
pnpm docker:up        # same as: docker compose -f .docker/compose/compose.build.yaml up --build -d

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
| `pnpm test`            | Run tests (`pytest` for API)                                    |
| `pnpm lint`            | Run linters (`ruff` for Python, `eslint` for TypeScript)        |
| `pnpm check-types`     | Typecheck all TypeScript workspaces                             |
| `pnpm generate:client` | Export OpenAPI from FastAPI & regenerate TypeScript types       |
| `pnpm format`          | Format repository code using Prettier & Ruff                    |
| `pnpm format:check`    | Check formatting across repository using Prettier & Ruff        |

---

## End-to-End Type Safety

When you add or update an endpoint in FastAPI:

1. Update your endpoint / Pydantic model in `apps/api/app/routers/*.py` and `apps/api/app/schemas/*.py`.
2. Run:
   ```bash
   pnpm generate:client
   ```
3. Your frontend in `apps/web` will immediately receive full autocomplete and type checks for routes, parameters, request bodies, and response types through `@repo/api-client`.
