# Update `.env.example` to Match `docker-compose.yaml`

## Implementation Goals

- Align `.env.example` with all environment variables referenced in `docker-compose.yaml`.
- Clearly separate required variables (`:?` in `docker-compose.yaml`) from optional variables (`:-` in `docker-compose.yaml`) and match their default values.
- Ensure `TIMEZONE` is listed as required (since `docker-compose.yaml` enforces `${TIMEZONE:?Set TIMEZONE in .env}`) and include all optional database, API, and web variables (`DATABASE_HOST`, `DATABASE_PORT`, `DATABASE_USER`, `DATABASE_NAME`, `COOKIE_SECURE`, `FORWARDED_ALLOW_IPS`, `ADMIN_PASSWORD`, `CORS_ORIGINS`, `WEB_PORT`).

## Affected Files / Components

- `.env.example` (update template variables and comments)
- `docker-compose.yaml` (reference only; no changes)

## Concrete Implementation Steps

1. Create and switch to Git branch `chore/update-env-example`.
2. Write this plan file in `.agents/plans/update_env_example_plan.md`.
3. Update `.env.example` so every `${VAR...}` interpolation in `docker-compose.yaml` is represented with accurate required/optional grouping and defaults.
4. Verify `.env.example` against `docker-compose.yaml` (e.g., via `docker compose --env-file .env.example config` if available, or manual/scripted variable diff) and ensure clean formatting.

## Verification Approach

- Compare all `${...}` variable references in `docker-compose.yaml` against keys in `.env.example` to ensure 100% coverage and matching defaults.
- Run `docker compose --env-file .env.example config` (if Docker Compose is available) or validate syntax/formatting.
