# Implementation Plan: Update README (setup, Docker build, production run)

## Goal

Rewrite the setup, Docker image build and production run sections of `README.md` in English. The current README is short on production steps and does not match the current Docker setup (env-var-only config, `compose.image.yml`, `.env.example`).

## Files

- `README.md` (edit): update "Quick Start", replace "Docker Workflow" with build and production sections, add an environment variables table.
- `implement_plan.md` (overwrite): this plan.

No other files are created, renamed or deleted. No code changes.

## Approach

1. Branch `docs/readme-setup-docker-production` (after approval).
2. **Setup:** list prerequisites (Node >= 20, pnpm >= 9, Python >= 3.12, uv, PostgreSQL, Docker for images). Steps: `pnpm setup`, `cp .env.example .env`, set `SECRET_KEY` (`openssl rand -hex 32`), `DATABASE_*` and `ADMIN_PASSWORD`, `pnpm seed`, `pnpm dev`. Add a note on local vs Compose hostnames (`localhost` vs `postgres` / `api`).
3. **Environment variables:** table of the variables in `.env.example` (required vs optional, default, purpose).
4. **Build Docker images:** `pnpm docker:build:api` and `pnpm docker:build:web`, with the underlying `docker build` commands and contexts. Include `IMAGE_TAG`, `docker save` / `docker load`, and a `docker push` example. Describe the images briefly: API on uv + Python 3.12 with Playwright Chromium, web on Next.js standalone, both non-root with healthchecks.
5. **Run in production:**
   - Option A: Compose from pre-built images (`pnpm docker:up:image`), with a `.env` file or exported variables.
   - Option B: `docker run -e ...` for the API and web containers.
   - Run `pnpm seed` against the production DB, using `docker compose exec api` if the host has no toolchain (command to be checked against `apps/api/package.json` before writing).
   - Production checklist: `COOKIE_SECURE=true` behind TLS, `NEXT_PUBLIC_URL` set to the public URL, Postgres not exposed, single API worker (in-memory job state), reverse proxy to `127.0.0.1:3000`, health endpoint `/health`, `docker compose logs`, `down`.
   - Dev/test: `pnpm docker:up` / `pnpm docker:down`.
6. Keep the Architecture, Monorepo Commands and Type Safety sections unchanged. Link to `docker/README.md` for details.
7. Commit as `docs: update README setup, Docker build and production guide`.

## Impact

Documentation only. No routes, components, props, API calls, tests or tokens are affected.

## Out of scope

- `docker/README.md`. It is currently Thai and has an encoding problem (mojibake). I will not touch it unless you say so.
- Dockerfiles, compose files, `.env` and `.env.example`, scripts, and `apps/`.
- Translating other docs.

## Verification

- Every command and script name is checked against `package.json`, `docker/compose/*.yml`, `docker/*/Dockerfile` and `.env.example`.
- Relative links resolve.
- Run `pnpm --filter web test`, `pnpm --filter web lint` and `pnpm --filter web typecheck` as required by AGENTS.md. Themes and breakpoints do not apply (no UI change).
- I will not run a real Docker build or production deploy unless you want that. Commands are checked against the files only.

## Risks and open questions

1. Should I also rewrite `docker/README.md` in English and fix its encoding? (Recommended, but it is a separate file and needs your approval.)
2. Does the seed command run from inside the API container in production, or from a dev machine pointing at the production DB? I will document the container route if `apps/api` supports it, and flag it if not.
3. Should the README mention a specific registry for `docker push`? I will use a placeholder `registry.example.com`.
