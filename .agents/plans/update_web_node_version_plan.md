# Update Web Dockerfile to Latest Node.js Version

## Implementation Goals

- Upgrade the `web` Docker image base in `.docker/web/Dockerfile` from `node:22-alpine` to `node:26-alpine` (latest Active LTS).
- Replace `corepack enable && corepack prepare pnpm@11.5.2 --activate` with `npm install -g pnpm@latest` because Corepack is no longer bundled in Node.js 25+.
- Update `AGENTS.md` to reflect the new `node:26-alpine` base image.

## Affected Files / Components

- `.docker/web/Dockerfile`
- `AGENTS.md`

## Implementation Steps

1. Create and switch to Git branch `chore/update-web-node-version`.
2. Write this plan file in `.agents/plans/update_web_node_version_plan.md`.
3. Update `.docker/web/Dockerfile`:
   - Change `FROM node:22-alpine AS base` to `FROM node:26-alpine AS base`.
   - Replace `RUN corepack enable && corepack prepare pnpm@11.5.2 --activate` with `RUN npm install -g pnpm@latest`.
4. Update `AGENTS.md`:
   - Update `(Docker uses node:22-alpine)` to `(Docker uses node:26-alpine)`.
5. Verify formatting and review `git diff`.

## Verification Approach

- Run `pnpm format:check` (if workspace tooling is bootstrapped) or inspect formatting and `git diff`.
- Manual Docker verification on a host with Docker installed:
  - `docker compose build web`
  - `docker run --rm automate-web:latest node -v` (expected `v26.x.x`).
