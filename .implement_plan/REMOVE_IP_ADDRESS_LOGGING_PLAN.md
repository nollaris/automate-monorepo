# Remove IP Address Logging Plan

## Goal

Stop collecting and persisting client IP addresses in audit logs, erase IP
addresses already stored, and remove the field from the audit API and UI. Keep
the rest of audit logging and event history unchanged.

## Scope

- Remove client-IP extraction and `client_ip`/`ip_address` plumbing from auth,
  request, settings, and audit-log clearing flows.
- Remove the `audit_logs.ip_address` column, including from existing databases.
- Remove the field from API schemas, generated API contracts, and the audit log
  list and detail views.
- Preserve audit event metadata unrelated to IP addresses.

## Implementation Phases

### 1. Remove IP capture and audit-write plumbing

- Update `apps/api/app/routers/auth.py`, `requests.py`, `settings.py`, and
  `logs.py` to stop reading `request.client.host`.
- Remove `client_ip` parameters from `apps/api/app/services/auth_service.py`
  and `request_service.py`, and update their callers.
- Update `apps/api/app/db/audit.py` so `record_audit_log` no longer accepts or
  inserts an IP address. Remove IP address selection from both audit-log
  queries.
- Remove `_safe_inet` from `apps/api/app/db/common.py` if it is no longer used.
  Leave unrelated IP-address conversion logic in `db/connection.py` unchanged
  unless call-site inspection shows it is exclusively for audit logging.

### 2. Erase historical IP data

- Remove `ip_address` from the `CREATE TABLE` definition in
  `apps/api/app/db/migrations.py`.
- Add an idempotent migration step, such as
  `ALTER TABLE public.audit_logs DROP COLUMN IF EXISTS ip_address`, so existing
  installations also erase the stored values.
- Verify the migration works both on a newly created database and on a
  database whose existing audit log rows contain IP addresses.

### 3. Remove API and client contract fields

- Remove `ip_address` from `apps/api/app/schemas/audit.py`.
- Regenerate `apps/api/openapi.json` using the API's existing OpenAPI export
  script, then regenerate `packages/api-client/src/schema.d.ts` using its
  existing `generate:client` script.
- Remove `ip_address` from the `AuditLog` interface in `apps/web/lib/api.ts`.

### 4. Remove audit-log UI display

- Remove the IP-address column and its label from
  `apps/web/app/(app)/logs/_components/columns.tsx`.
- Remove the IP-address field from
  `apps/web/app/(app)/logs/[id]/page.tsx`.

### 5. Update and run focused tests

- Update `apps/api/tests/unit/test_auth_service.py` and any other callers or
  mocks that pass `client_ip`.
- Extend `apps/api/tests/test_audit_logs.py` to verify list and detail API
  responses do not contain an IP-address field.
- Add migration coverage for dropping the column and removing previously stored
  values, following the existing database test patterns.
- Run the focused audit, auth, request, and settings tests, then the relevant
  API lint/type checks and frontend checks.

## Acceptance Criteria

- No application route or service extracts or forwards a client IP for audit
  logging.
- Audit writes and reads no longer use an IP-address column.
- The migration removes the column and its historical data on existing
  installations.
- Audit API responses, generated schemas, and web types contain no
  `ip_address` field.
- The audit log list and detail pages no longer display IP addresses.
- Other audit fields, event recording, authorization, and log filtering remain
  unchanged.

## Rollout Note

Dropping the column is intentionally destructive and cannot be reversed to
recover prior IP values. Confirm backup and retention expectations before
deployment; restoring a backup taken before the migration could restore those
values.

## Worktree Note

Several affected API, UI, and plan files already have uncommitted changes.
Implement this plan by integrating with those changes; do not overwrite or
revert unrelated work.
