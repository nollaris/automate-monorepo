# Implementation Plan: Replace Playwright Chromium with `httpx` + `BeautifulSoup`

## Goal Description

Triggering portal synchronization currently launches a headless **Playwright Chromium** browser inside `AutomateSyncService._run_sync_worker`, consuming ~300 MB–1 GB+ RAM per sync job, spiking CPU, and adding ~400 MB of Chromium headless-shell binaries and OS dependencies to the `automate-api` Docker image.

Notably, `AutomateSession.login()` **already** performs the entire OpenID Connect (OIDC) SSO authentication flow using `httpx.Client` and extracts authenticated session cookies. Playwright is only used afterward to load `/th/Task/MyTask`, read `#table-primary` rows, and open/fetch each row's `data-url` JsonForm HTML.

This change replaces Playwright Chromium completely with **pure HTTP requests (`httpx`) + HTML parsing (`BeautifulSoup`)**, cutting sync memory usage to ~20–30 MB, eliminating Chromium from `pyproject.toml` and `.docker/api/Dockerfile`, and removing Windows-specific `WindowsProactorEventLoopPolicy` workarounds.

## Affected Files / Components

- `apps/api/pyproject.toml`, `apps/api/uv.lock` — remove `playwright>=1.49.0`
- `.docker/api/Dockerfile` — remove `PLAYWRIGHT_BROWSERS_PATH` and `playwright install chromium` layer
- `apps/api/app/services/automate_sync_service.py` — replace Playwright browser automation with `httpx` + `BeautifulSoup`
- `apps/api/app/main.py`, `apps/api/app/worker.py` — remove `WindowsProactorEventLoopPolicy` and unused `asyncio`/`sys` imports
- `apps/api/scripts/test_paolo_sync.py` — remove `--headed`, add `--probe` read-only diagnostic mode
- `apps/api/tests/test_sync.py` — update Playwright mocks to `httpx`/`AutomateSession` mocks and add AJAX, OIDC `form_post`, Cloudflare block, and cancellation tests
- `AGENTS.md`, `README.md` — update documentation

## Concrete Implementation Steps

1. Remove `playwright` from `apps/api/pyproject.toml` and `.docker/api/Dockerfile`, and update `uv.lock`.
2. Refactor `AutomateSession` and `AutomateSyncService` in `apps/api/app/services/automate_sync_service.py`:
   - Configure `httpx.Client` with explicit `Timeout(30.0, connect=10.0)` and `Limits(max_connections=5, max_keepalive_connections=2)`.
   - Extract `_submit_oidc_form_if_present()` and `login_at()` to handle cross-domain OIDC `form_post` auto-submit and mid-sync session re-authentication.
   - Add `fetch_html()` with `X-Requested-With: XMLHttpRequest` support and automatic OIDC/re-login handling.
   - Replace Playwright DOM scraping with `_extract_table_rows()` and `_discover_datatables_ajax()` (`GET`/`POST` DataTables AJAX fallback) + direct `data-url` fetching.
   - Add cancellation safety (`_cancel_event.is_set()` checks before requests and inside `except Exception`) and HTTP-based Cloudflare block detection.
3. Remove `WindowsProactorEventLoopPolicy` and unused imports from `apps/api/app/main.py` and `apps/api/app/worker.py`.
4. Update `apps/api/scripts/test_paolo_sync.py` (remove `--headed`, add `--probe`).
5. Update `apps/api/tests/test_sync.py`, `AGENTS.md`, and `README.md`.

## Verification Approach

- `uv lock --check`
- `ruff check .` and `ruff format --check .`
- `pytest tests/test_sync.py tests/test_sync_queue.py tests/unit/test_sync_job_manager.py -v`
- `pnpm lint`, `pnpm check-types`, `pnpm format:check`, `pnpm test`
- Manual live `--probe` verification via `python apps/api/scripts/test_paolo_sync.py --scope paolo --probe`
