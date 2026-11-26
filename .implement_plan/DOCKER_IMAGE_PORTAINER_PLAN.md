# Docker Image and Portainer Deployment Plan

## Goal

Reduce the API and web container image footprint, control API runtime resource
use, and make the production stack straightforward to deploy and update through
Portainer.

This is an implementation plan only. Preserve current application behavior,
especially portal synchronization, and do not change production data or
credentials as part of the Docker work.

## Execution Environment

The current development host does not have the Docker CLI installed. Dockerfile
and Compose edits, documentation, and available static checks can still be done
here, but this host cannot build images, inspect image layers, measure
container CPU/memory, or validate a live Portainer Stack.

Before claiming image-size or runtime-resource improvements, run the relevant
builds and measurements on a Docker-enabled CI runner or another authorized
Docker host. If no such runner is available, complete only changes that can be
validated statically, leave resource limits untuned, and report Docker build,
image-size, sync, and Portainer validation as pending rather than inferred.

## Project Findings

- The API Dockerfile is multi-stage and runs as a non-root user. Its runtime
  image installs Playwright Chromium's headless shell and operating-system
  dependencies.
- Portal sync uses HTTPX/BeautifulSoup for authentication, then Playwright to
  sign in on the portal page, interact with task tables and modals, and extract
  records. There is no confirmed stable portal API that can replace these
  browser interactions. Keep Playwright in the standard API image.
- The API Dockerfile runs one Uvicorn worker because sync job state is held in
  memory. Keep this constraint unless sync state is moved out of process in a
  separate project.
- Chromium is launched with `--disable-dev-shm-usage`, while both Compose files
  set `shm_size` to `1gb`. Measure actual sync resource use before changing
  this setting.
- The web Dockerfile already builds Next.js standalone output and copies only
  standalone output, static assets, and public assets into its runner image.
- The root `docker-compose.yaml` is the prebuilt-image deployment configuration
  and is a suitable base for a Portainer Stack. It currently has fixed container
  names, a fixed default-network name, and a fixed PostgreSQL volume name.
- In the build-from-source Compose file, `DATABASE_PORT` is used both for the
  host-published PostgreSQL port and the API's internal database port. Changing
  the host port can therefore break the API connection.
- The `docker:up:image` package script explicitly requires `.env`, although
  deployment documentation also describes injected environment variables and
  other env-file names.

## Constraints

- Do not remove Playwright or Chromium from the standard API image.
- Preserve portal sync behavior, healthchecks, non-root execution, and the
  single-worker API model.
- Do not set restrictive CPU or memory limits until idle and sync resource use
  has been measured.
- Preserve the existing PostgreSQL data volume by default. Any volume naming
  change must include a tested migration path; never silently start with a new,
  empty database.
- Keep production deployment based on prebuilt images. Portainer should not
  need a local Node.js, pnpm, Python, or `uv` toolchain.
- Do not include secrets in image layers, Compose defaults, or committed files.

## Implementation Sequence

### 1. Capture the baseline

- On a Docker-enabled CI runner or authorized Docker host, build the API and web
  images using the current Dockerfiles.
- Record image sizes and layer sizes using Docker image inspection tools.
- Record API idle CPU/memory and representative peak CPU/memory during a portal
  sync. Include the current shared-memory setting in the measurements.
- Record the current production Compose configuration and confirm which volume
  is holding existing PostgreSQL data.
- Agree on image-size and resource targets after collecting these baselines;
  do not invent targets before measuring.
- If no Docker-enabled runner or host is available, mark image-size and runtime
  measurements as blocked. Do not claim a reduction based only on Dockerfile
  edits.

### 2. Reduce image footprint without removing features

- Audit API runtime layers and installed OS packages. Remove only packages or
  caches demonstrated to be unnecessary for FastAPI, database access, or
  Playwright Chromium.
- Keep browser installation limited to the required Chromium headless shell.
  Verify all system libraries required by Playwright remain available.
- Review the web runner output and build context to ensure no source tree,
  development dependencies, or build caches are copied into the final image.
- Make Docker build tooling deterministic and consistent with repository-pinned
  package-manager and Turbo versions; avoid an independently floating global
  Turbo version.
- Keep each runtime stage minimal while preserving its existing base-image
  compatibility, healthcheck, and non-root user.
- Rebuild and compare image/layer sizes against the baseline after each
  coherent change. Reject size reductions that break startup or sync.

### 3. Bound API resource use based on measurements

- Confirm the sync job manager prevents concurrent browser sync jobs; preserve
  or add an explicit single-active-sync guard if the current behavior does not
  guarantee it.
- Retain one Uvicorn worker while job state remains in memory.
- Measure memory and CPU during an actual sync before selecting Compose limits.
- Right-size `shm_size` only after verifying Chromium behavior with
  `--disable-dev-shm-usage` under the target configuration.
- If appropriate, add documented, configurable API CPU and memory limits that
  work in both Docker Compose and Portainer. Choose defaults from measured
  requirements, with enough headroom for portal sync; avoid limits that cause
  browser crashes or OOM termination.
- Keep these resource controls configurable rather than tying them to
  application-level behavior.

### 4. Make the production Compose stack Portainer-friendly

- Keep the production Compose file image-based, with configurable registry,
  image names, and an explicitly versioned image tag. Document registry
  authentication and the image-pull/update workflow.
- Remove fixed `container_name` values so Portainer Stack names can scope
  containers and allow independent deployments.
- Use a Compose-managed, stack-scoped default network rather than a fixed
  global network name; preserve service DNS names (`api`, `web`, `postgres`).
- Preserve the current PostgreSQL volume name by default for upgrade
  compatibility. Make it configurable if needed for multiple independent
  Portainer Stacks, and document how to select a unique volume name without
  affecting existing data.
- Document required environment values in Portainer's Stack environment
  settings, including `SECRET_KEY`, `DATABASE_PASSWORD`, `ADMIN_PASSWORD`,
  `NEXT_PUBLIC_URL`, and `FORWARDED_ALLOW_IPS`. Keep secret values out of the
  Compose file and source control.
- Retain the production web loopback binding for a same-host reverse proxy;
  document the setting to change when Portainer is deployed behind a different
  ingress arrangement.
- Fix the build-from-source Compose port-variable collision by separating the
  host-published PostgreSQL port from the API's internal `5432` port.
- Remove the image startup script's unconditional `.env` requirement or make
  the env-file selection explicit. Keep the docs consistent with both shell
  injection and Portainer workflows.

### 5. Update deployment documentation

- Add a concise Portainer Stack deployment procedure: select the Compose file,
  configure environment variables and registry access, deploy, seed the
  database on first deployment, and check service health.
- Document image update/rollback using immutable tags and explain that
  PostgreSQL data persists independently of container replacement.
- Document the distinction between reducing image disk size and limiting
  container CPU/memory use.
- Keep local build-from-source instructions separate from the prebuilt-image
  production Stack instructions.

## Validation and Acceptance Criteria

- `docker compose config` succeeds for both production/prebuilt-image and
  build-from-source Compose configurations with representative environment
  values.
- API and web images build successfully and are smaller than their recorded
  baselines, with the size changes explained by the resulting layer review.
- Both containers start, run as non-root, and pass their healthchecks.
- Portal sync completes with Chromium installed and remains stable under the
  chosen API CPU, memory, and shared-memory settings.
- API memory and CPU stay within the agreed measured limits during representative
  sync work, without OOM events, browser crashes, or sync regressions.
- Changing the host PostgreSQL published port does not change the API's
  internal PostgreSQL connection port.
- The production Compose file deploys as a Portainer Stack using injected
  environment variables and prebuilt images, without requiring `.env` or
  building images on the Portainer host.
- Recreating/updating the Stack preserves the existing PostgreSQL data volume.
- Image tags can be changed to roll forward or back without changing Compose
  service behavior.
- Docker-dependent acceptance checks run on a Docker-enabled CI runner or
  authorized host. When no such environment is available, report those checks
  as pending and do not treat Docker-dependent goals as verified.

## Out of Scope

- Replacing Playwright with an undocumented portal API or rewriting the sync
  workflow.
- Moving sync state to an external queue or scaling the API horizontally.
- Changing application features, authentication policy, database schema, or
  production proxy architecture.
- Removing the existing PostgreSQL data volume or automatically migrating its
  contents.
