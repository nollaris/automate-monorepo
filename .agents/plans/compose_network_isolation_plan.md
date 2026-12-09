# Compose Network Isolation & Worker Egress Plan

## Goals
1. Restrict `api` so it has no outbound internet access and can only communicate with `web` (over `frontend`) and `postgres` (over `backend`).
2. Keep `web` reachable on `${WEB_PORT:-3000}:3000` by attaching it to a non-internal `public` network.
3. Fix `worker` DNS/network resolution failure (`httpx.ConnectError: [Errno -3] Temporary failure in name resolution`) by attaching a non-internal `egress` network alongside `backend`.

## Affected Files
- `docker-compose.yaml`

## Implementation Steps
1. Define four networks in `docker-compose.yaml`:
   - `public`: non-internal network for host/reverse-proxy ingress to `web`.
   - `frontend`: `internal: true` network for `web` ↔ `api` traffic only.
   - `backend`: `internal: true` network for `api`/`worker` ↔ `postgres` traffic only.
   - `egress`: non-internal network for `worker` outbound DNS and HTTPS access to `https://automate.paolohospital.com`.
2. Update service `networks`:
   - `postgres`: `[backend]`
   - `api`: `[backend, frontend]`
   - `worker`: `[backend, egress]`
   - `web`: `[public, frontend]`

## Verification
- Run `docker compose config -q` (with placeholder env vars if `.env` is absent) to validate Compose syntax.
- Inspect `git diff` on `docker-compose.yaml`.
