# แผนดำเนินการ Refactor & Project Cleanup (`automate-monorepo`)

> **สถานะเอกสาร**: แผนดำเนินการเท่านั้น (ไม่มีการแก้ไขโค้ดจริงในขั้นตอนนี้)
> **Branch แผน**: `refactor/project-cleanup` (แตกจาก `main` ที่ commit `dad2f07`)
> **วันที่ตรวจสอบ**: 2026-12-09

---

## 1. สรุปสถานะปัจจุบัน (Current State & Prerequisites)

### 1.1 ผลคำสั่ง Git ดิบ (ก่อนแตก branch)

```text
$ git branch --show-current
feat/conditional-username-email-fields

$ git status -sb
## feat/conditional-username-email-fields...origin/feat/conditional-username-email-fields

$ git branch -a
  feat/adscript-ituppcl-hospital-routing
* feat/conditional-username-email-fields
  feat/dashboard-redesign
  feat/requests-history-page
  main
  remotes/origin/HEAD -> origin/main
  remotes/origin/chore/update-env-example
  remotes/origin/chore/update-web-node-version
  remotes/origin/feat/adscript-ituppcl-hospital-routing
  remotes/origin/feat/conditional-username-email-fields
  remotes/origin/feat/dashboard-redesign
  remotes/origin/feat/requests-history-page
  remotes/origin/main
  remotes/origin/refactor/replace-playwright-with-httpx

$ git log --oneline -10
103c917 feat(request-detail): implement conditional display of Username and Email fields
dad2f07 Merge pull request #3 from nollaris/fix/docker-build-and-compose
eca7219 Merge pull request #2 from nollaris/fix/rest-http-methods
c14a86d feat(docker): update Dockerfiles and docker-compose for improved local development
0a5f8cd feat(api): update HTTP methods for canceling sync jobs to DELETE and align OpenAPI specs
c059eed Merge pull request #1 from nollaris/chore/move-files
4eac056 chore: move files
1f9c053 feat(docs): add commit/branch type table to AGENTS.md
87bf3c6 Merge branch 'style/tailwind-css-unit-standards' into main
6cd4f42 Merge branch 'feature/postgres-sync-queue' into main
```

### 1.2 Prerequisite สำคัญ: สถานะ branch `refactor/replace-playwright-with-httpx`

```text
$ git merge-base --is-ancestor origin/refactor/replace-playwright-with-httpx main
merged_into_main=False

$ git merge-base --is-ancestor origin/refactor/replace-playwright-with-httpx HEAD
merged_into_head=False
```

- **ผลตรวจ**: `origin/refactor/replace-playwright-with-httpx` (`84e3212 feat: replace Playwright with httpx for portal synchronization`) **ยังไม่ได้ merge เข้า `main` หรือ `feat/conditional-username-email-fields`**
- **ผลกระทบ**:
  - บน `main`: `apps/api/pyproject.toml:19` ยังมี `"playwright>=1.49.0"`, `apps/api/app/main.py:7-11` และ `apps/api/app/worker.py:15-19` ยังมี `WindowsProactorEventLoopPolicy`, และ `apps/api/app/services/automate_sync_service.py` (1,835 บรรทัด) ยังใช้ `sync_playwright`.
  - บน `origin/refactor/replace-playwright-with-httpx`: ลบ `playwright` ออกจาก `pyproject.toml`, ลบ `WindowsProactorEventLoopPolicy` ออกจาก `main.py` และ `worker.py`, และเปลี่ยน `automate_sync_service.py` (1,796 บรรทัด) เป็น `httpx` + `BeautifulSoup` แล้ว — **แต่** ยังหลงเหลือ `playwright` ใน `apps/api/uv.lock` (บรรทัด `45, 70, 637-652`), `"playwright-report"` ใน `apps/api/package.json:20`, และมีฟังก์ชัน `_extract_card_rows` ถูกนิยามซ้ำ 2 ครั้ง (`975` และ `1155`) ใน `automate_sync_service.py`.
- **Prerequisite ของแผนนี้**: ต้อง merge `origin/refactor/replace-playwright-with-httpx` เข้า `main` (หรือ rebase `refactor/project-cleanup` ทับหลัง merge) **ก่อนเริ่ม Phase 1 และ Phase 2** เพื่อไม่ให้เกิด merge conflict กับ `automate_sync_service.py`, `pyproject.toml`, `uv.lock`, `test_sync.py`.

### 1.3 Hard Constraints ที่ยึดถือตลอดแผน

1. **ห้ามแก้ไขไฟล์ใดๆ ใน `packages/ui/`** (shadcn/ui) รวมถึงการ format หรือ rename — หากต้องปรับพฤติกรรมให้สร้าง wrapper ใน `apps/web/components/*.tsx`
2. **ห้ามแก้ไข `docker-compose.yaml` และไฟล์ทั้งหมดใน `.docker/`** ในงาน refactor ชุดนี้ — รายการที่ต้องแก้ถูกแยกไว้ในหัวข้อ **Deferred** (ส่วนที่ 7)
3. **พฤติกรรมระบบต้องไม่เปลี่ยนโดยไม่ตั้งใจ** — ทุก Phase มีคำสั่งทดสอบและเกณฑ์ผ่านกำกับ

---

## 2. ตารางสรุปงานทั้งหมด (Master Task Table)

| ID | หมวด | งาน | ไฟล์ที่เกี่ยวข้อง | ความเสี่ยง | ความพยายาม | พึ่งพางานใด |
| --- | --- | --- | --- | --- | --- | --- |
| T-01 | Dead Code (API) | ลบ `playwright` lock entries ที่ค้างหลังย้ายไป `httpx` และลบ `"playwright-report"` | `apps/api/uv.lock:45,70,637-652`, `apps/api/package.json:19` | Low | S | Prereq (`httpx` merge) |
| T-02 | Dead Code (API) | ลบ duplicate `_extract_card_rows` ใน `automate_sync_service.py` (บน `httpx` branch) | `apps/api/app/services/automate_sync_service.py:975,1155` (บน `origin/refactor/replace-playwright-with-httpx`) | Low | S | Prereq (`httpx` merge) |
| T-03 | Dead Code (API) | แก้ duplicate import `log_retention` และ import sorting (`ruff F811/I001`) | `apps/api/app/database.py:10-126` (ซ้ำที่ `38-43` และ `65-70`) | Low | S | - |
| T-04 | Dead Code (API) | ลบ `export_forms_to_csv` และ CLI `__main__` block ที่ไม่มี caller | `apps/api/app/form_parser.py:1078-1105` | Low | S | - |
| T-05 | Dead Code (API) | ลบ legacy route `POST /api/v1/sync/paolo` ที่ข้าม `sync_queue` และรันใน API process | `apps/api/app/routers/sync.py:97-138`, `apps/web/app/api/[...path]/route.ts:34`, `apps/api/tests/test_sync.py:125` | Med | S | T-01 |
| T-06 | Dead Code (API) | ตัดสินใจคงไว้หรือลบ `GET /api/v1/requests/{ref_no}/candidates` และ `GET /api/v1/sync/queue` | `apps/api/app/routers/requests.py:171-178`, `apps/api/app/routers/sync.py:72-77` | Med | S | เจ้าของตัดสินใจ |
| T-07 | Dead Code (Web) | ลบ component/helper ที่ไม่มี import (`status-badge.tsx`, `user-form-modal.tsx`, `stats-graph.tsx`, `recent-logs-card.tsx`, `generateDefaultPassword`) | `apps/web/components/status-badge.tsx`, `apps/web/app/(app)/users/_components/user-form-modal.tsx`, `apps/web/app/(app)/(root)/_components/stats-graph.tsx`, `apps/web/app/(app)/(root)/_components/recent-logs-card.tsx`, `apps/web/lib/password.ts:128` | Low | S | - |
| T-08 | Split Bloat (API) | แยก `automate_sync_service.py` (1,796 บรรทัดบน `httpx` / 1,835 บน `main`) ตามหน้าที่ | `apps/api/app/services/automate_sync_service.py` -> `app/services/sync/` | Med | L | Prereq (`httpx` merge), T-02 |
| T-09 | Split Bloat (API) | แยก `form_parser.py` (1,105 บรรทัด) เป็น module ย่อยตามหน้าที่ | `apps/api/app/form_parser.py` -> `app/parsers/pdf_form/` | Med | M | T-04 |
| T-10 | Split Bloat (API) | แยก `db/migrations.py` (806 บรรทัด) และ `db/requests.py` (625 บรรทัด) + ดึง business/audit logic ออกจาก routers (`settings.py`, `upload.py`, `users.py`, `logs.py`) | `apps/api/app/db/migrations.py`, `apps/api/app/routers/{settings,upload,users,logs}.py` | Med | L | T-03 |
| T-11 | Split Bloat (API) | ยุบหรือแยกความรับผิดชอบ `app/config.py` (compatibility facade) และ `app/database.py` (re-export ชั่วคราว) | `apps/api/app/config.py`, `apps/api/app/database.py` | Med | M | T-10 |
| T-12 | Web Cleanup | ย้าย shared components ที่ถูก import >= 2 ที่ไป `apps/web/components/` | `change-password-form.tsx`, `status-confirm-modal.tsx` | Low | S | T-07 |
| T-13 | Web Cleanup | รวม logic ที่ซ้ำ (`useCopyToClipboard` / `copyText`, `sanitizeSyncLogLine`) เข้า `apps/web/lib/` | 7 ไฟล์ที่ใช้ `navigator.clipboard.writeText`, `sync-stage-stepper.tsx` | Low | S | T-12 |
| T-14 | Config & `.env` | ย้าย hardcoded URLs/defaults (`PAOLO_BASE_URL`, `PAOLO_AUTH_URL`, `PAOLO_SKIP_EXISTING`, `ADMIN_USERNAME`, scheduler poll intervals, `rate_limit.py` `os.getenv`) เข้า `core/config.py` + validate `DATABASE_HOST/PORT/USER/NAME` + สร้าง `.env.example` | `apps/api/app/core/config.py`, `apps/api/app/core/rate_limit.py`, `apps/api/app/services/*_scheduler.py`, `.env.example` | Med | M | T-11 |
| T-15 | Architecture Fix | แก้ cross-process `notify()` (`settings.py` -> `worker.py` ผ่าน PostgreSQL `LISTEN/NOTIFY`) และ guard `ENABLE_INPROCESS_SCHEDULERS` | `apps/api/app/routers/settings.py:184,281`, `apps/api/app/services/*_scheduler.py`, `apps/api/app/main.py:54-60` | Med | M | T-10, T-14 |
| T-16 | Security (High Impact) | แยก key จาก `SECRET_KEY` (JWT vs `PORTAL_SECRET_KEY` vs `CITIZEN_ID_KEY`) แบบ backward-compatible + migration | `apps/api/app/db/security.py`, `apps/api/app/core/config.py`, `apps/api/app/dependencies.py` | High | L | T-14, เจ้าของตัดสินใจ |
| T-17 | Security (High Impact) | ย้าย `db.init_db()` (DDL) ออกจาก `main.py` / `worker.py` หรือคุมผ่าน CLI/role แยก + แนวทาง DB role (`migrator`/`api`/`worker`) | `apps/api/app/main.py:52`, `apps/api/app/worker.py:323`, `apps/api/app/db/connection.py` | High | M | T-15, เจ้าของตัดสินใจ |
| T-18 | Auto-Sync Design | ปรับปรุงระบบเก็บ credential ของ Auto-Sync ตามทางเลือกที่เจ้าของอนุมัติ | `apps/api/app/db/auto_sync.py`, `apps/api/app/routers/settings.py`, `apps/web/app/(app)/sync/_components/auto-sync-card.tsx` | High | M | T-16, เจ้าของตัดสินใจ |
| T-19 | Docs | อัปเดต `README.md` และ `AGENTS.md` ให้ตรงกับสถาปัตยกรรม `httpx` + `worker` + `.env` | `README.md`, `AGENTS.md` | Low | S | T-01..T-18 |

---

## 3. ส่วนที่ 1: รายงาน Dead Code (API, Web, Packages, Dependencies)

### 3.1 เครื่องมือและคำสั่งที่ใช้ตรวจสอบ

1. **Ruff (Python)**:
   ```text
   $ apps/api/.venv/Scripts/ruff.exe check apps/api --select F401,F841,E,F,I,UP,B --ignore E501,B008,B904
   I001 [*] Import block is un-sorted or un-formatted --> apps\api\app\database.py:10:1
   F811 [*] Redefinition of unused `RETENTION_LIMITS` from line 39 --> apps\api\app\database.py:66:5
   F811 [*] Redefinition of unused `get_log_retention_settings` from line 40 --> apps\api\app\database.py:67:5
   F811 [*] Redefinition of unused `run_log_retention_cleanup` from line 41 --> apps\api\app\database.py:68:5
   F811 [*] Redefinition of unused `upsert_log_retention_settings` from line 42 --> apps\api\app\database.py:69:5
   Found 5 errors.
   ```
2. **ESLint (Web)**:
   ```text
   $ pnpm --filter @repo/web exec eslint --report-unused-disable-directives .
   (Exit code 0 — ไม่พบ unused eslint-disable directives หรือ lint errors)
   ```
3. **`vulture`, `knip`, `ts-prune`**: ไม่ได้ติดตั้งในสภาพแวดล้อมปัจจุบัน (`Get-Command` ไม่พบ) จึงพิสูจน์ caller ด้วย `git grep` ทั่วทั้ง monorepo

### 3.2 รายการ Dead Code & Unused Dependencies

| ไฟล์:บรรทัด | รายการ | หลักฐานว่าไม่ถูกใช้ | ความเสี่ยง | ข้อควรระวัง |
| --- | --- | --- | --- | --- |
| `apps/api/uv.lock:45,70,637-652` (บน `origin/refactor/replace-playwright-with-httpx`) | แพ็กเกจ `playwright==1.64.1` ใน lockfile | `pyproject.toml` บน `httpx` branch ลบ `playwright>=1.49.0` แล้ว แต่ `uv.lock` ยังค้างอยู่ (พิสูจน์ด้วย `git grep -n "playwright" origin/refactor/replace-playwright-with-httpx -- apps/api/uv.lock`) | Low | รัน `uv lock` ใหม่หลัง merge `httpx` branch และตรวจด้วย `uv lock --check` |
| `apps/api/package.json:19` | `"playwright-report"` ใน script `clean` | ไม่มีโค้ดหรือ test สร้าง `playwright-report` หลังเปลี่ยนเป็น `httpx` | Low | ลบ string ออกจาก `clean` script เท่านั้น |
| `apps/api/app/services/automate_sync_service.py:975` (บน `origin/refactor/replace-playwright-with-httpx`) | นิยาม `def _extract_card_rows` ซ้ำกับบรรทัด `1155` | ในไฟล์เดียวกันมี `def _extract_card_rows` 2 ครั้ง ทำให้ตัวแรกถูก shadow ทับทันทีตอน load module | Low | ตรวจสอบ diff ระหว่างบรรทัด 975-1004 กับ 1155-1184 ก่อนลบตัวที่ล้าสมัย |
| `apps/api/app/database.py:65-70` | import `app.db.log_retention` ซ้ำกับบรรทัด `38-43` | `ruff` รายงาน `F811` จำนวน 4 รายการ | Low | ใช้ `ruff check --fix` ได้ทันที |
| `apps/api/app/form_parser.py:1078-1105` | `export_forms_to_csv()` และ `if __name__ == "__main__":` | `git grep -n "export_forms_to_csv"` พบเฉพาะที่นิยาม `form_parser.py:1078` ไม่มี caller ใน `app/`, `tests/`, `scripts/` | Low | ตรวจว่าไม่มี script ภายนอกเรียก `python -m app.form_parser <pdf>` ก่อนลบ `__main__` |
| `apps/api/app/routers/sync.py:97-138` | Route `POST /api/v1/sync/paolo` (SSE direct sync) | `git grep -n "sync/paolo"` พบเฉพาะ `openapi.json:1782`, `tests/test_sync.py:125`, และ `apps/web/app/api/[...path]/route.ts:34` (timeout check) — ไม่มีหน้าเว็บหรือ `lib/api/sync.ts` เรียกใช้; และ route นี้สร้าง `AutomateSyncService` รันใน API process โดยข้าม `sync_queue` และ `worker` | Med | ต้องลบ case test ใน `tests/test_sync.py:125`, ลบเงื่อนไข `sync/paolo` ใน `apps/web/app/api/[...path]/route.ts:34`, และรัน `pnpm generate:client` ใหม่ |
| `apps/api/app/routers/requests.py:171-178` | Route `GET /api/v1/requests/{ref_no:path}/candidates` | `git grep -n "/candidates"` ใน `apps/web/` ไม่พบการเรียกใช้ — ฝั่ง web ใช้ `generateUsernameCandidates` ใน `apps/web/lib/username.ts` แทน | Med | มี unit test `tests/test_requests.py:68` ทดสอบอยู่ — ให้เจ้าของตัดสินใจว่าจะลบ route หรือให้ web เปลี่ยนมาเรียก backend |
| `apps/api/app/routers/sync.py:72-77` | Route `GET /api/v1/sync/queue` | `git grep -n "sync/queue"` พบเฉพาะ `openapi.json:1668` และ `tests/test_sync_queue.py:260` ไม่มี caller ใน `apps/web/` | Low | ใช้เป็น ops/debug endpoint สำหรับดูคิวและ `worker_alive` — แนะนำ **คงไว้** หรือย้ายไป ops/health ถ้าไม่ต้องการ expose ใน public client |
| `apps/web/components/status-badge.tsx:1-74` | `StatusBadge`, `StatusBadgeTone`, `StatusBadgeProps` | `git grep -n "status-badge\|StatusBadge"` ใน `apps/web/` ไม่พบ import จากไฟล์ใดเลย | Low | ไม่มีผลต่อ runtime; ลบได้ปลอดภัย |
| `apps/web/app/(app)/users/_components/user-form-modal.tsx:1-421` | `UserFormModal` | `git grep -n "user-form-modal"` ใน `apps/web/` ไม่พบ import (ถูกแทนที่ด้วย `create-user.tsx` และ `edit-user.tsx` ใน route `/users/new` และ `/users/[id]`) | Low | ยืนยันกับเจ้าของว่าไม่กลับไปใช้ modal แทนหน้าแยก |
| `apps/web/app/(app)/(root)/_components/stats-graph.tsx:1-414` | `StatsGraph` | `git grep -n "stats-graph"` ไม่พบ import (ถูกแทนที่ด้วย `provisioning-chart.tsx`) | Low | ลบได้ปลอดภัย |
| `apps/web/app/(app)/(root)/_components/recent-logs-card.tsx` | `RecentLogsCard` | `git grep -n "recent-logs-card"` ไม่พบ import ใน `dashboard.tsx` หรือไฟล์อื่น | Low | ลบได้ปลอดภัย |
| `apps/web/lib/password.ts:128-130` | `generateDefaultPassword()` | `git grep -n "generateDefaultPassword"` ไม่พบ caller ใดๆ | Low | ลบได้ปลอดภัย |

---

## 4. ส่วนที่ 2: แผนแยกไฟล์ที่กระจุกตัว (File Splitting & Layering)

### 4.1 ไฟล์ขนาดใหญ่/ปนหลายหน้าที่ที่ตรวจพบ

1. **`apps/api/app/services/automate_sync_service.py`** (1,835 บรรทัดบน `main` / 1,796 บรรทัดบน `origin/refactor/replace-playwright-with-httpx`):
   - รวม 4 หน้าที่ไว้ในไฟล์เดียว:
     1. ค่าคงที่และ `HOSPITAL_SCOPES` / `SyncBlockedError`
     2. HTTP/OIDC session (`AutomateSession`: login, CSRF, form post, cookie/redirect handling — บรรทัด 81-333 บน `httpx` branch)
     3. HTML/DataTables/JSONForm parsers (`_clean_jsonform_text`, `_apply_infra_token`, `_extract_jsonform_fields`, `parse_printable_html`, `_extract_row_data_url`, `_extract_table_rows`, `_discover_datatables_ajax`, `_extract_rows_from_datatables_json`, `_extract_card_rows`, `parse_audit_trails_from_html` — บรรทัด 334-1318 บน `httpx` branch)
     4. Sync orchestrator (`AutomateSyncService` — บรรทัด 1319-1796 บน `httpx` branch)
2. **`apps/api/app/form_parser.py`** (1,105 บรรทัด):
   - รวม constants (`COLUMNS`, regexes), Thai text normalization (`normalize_thai_text`), PDF coordinate/token extraction, field/hospital/proxy parsers, และ CSV export (dead) ไว้ใน root ของ `app/` แทนที่จะอยู่ใน `app/parsers/`
3. **`apps/api/app/db/migrations.py`** (806 บรรทัด):
   - รวม DDL ของทุก domain (`users`, `sessions`, `requests`, `audit_logs`, `sync_history`, `auto_sync_settings`, `log_retention_settings`) + seed master data (`hospitals`) ไว้ในฟังก์ชันเดียว `_init_db_locked()`
4. **Routers ที่มี business logic / audit logging ปนกับ HTTP**:
   - `apps/api/app/routers/settings.py` (308 บรรทัด): เรียก `db.*`, `auto_sync_scheduler.notify()`, `log_cleanup_scheduler.notify()`, `job_manager.start()`, `db.record_audit_log()` โดยตรง ไม่มี `settings_service.py`
   - `apps/api/app/routers/upload.py` (166 บรรทัด): parse PDF, validate ref_no, บันทึก batch, และเขียน audit log ใน router
   - `apps/api/app/routers/users.py` (184 บรรทัด) และ `apps/api/app/routers/logs.py` (116 บรรทัด): เรียก `db.*` และเขียน audit log ใน router โดยตรง

### 4.2 โครงสร้างโฟลเดอร์เป้าหมาย & ทิศทาง Dependency

```text
routers/  ──► services/  ──► db/ , queue/ , parsers/
worker.py ──► services/sync/ , db/ , queue/   (ห้าม worker import FastAPI หรือ routers/)
```

- **กฎเหล็ก**: `worker.py` และ `services/sync/*` ห้าม import `fastapi` หรือ `app.routers.*`
- **กัน Circular Import**:
  - ชั้น `parsers/` และ `db/security.py` อ้างอิงเฉพาะ `core/config.py` และ standard/3rd-party libs
  - ชั้น `services/` ไม่ import กันเองเป็นวงกลม (เช่น `sync_service.py` เรียก `queue/` + `db/`, ส่วน `worker.py` เรียก `services/sync/`)
  - **Re-export ชั่วคราว**: คง `apps/api/app/services/automate_sync_service.py`, `apps/api/app/form_parser.py`, และ `apps/api/app/database.py` เป็น thin re-export wrapper ใน commit แรกของการย้าย เพื่อให้ test/script เดิมไม่พัง แล้วค่อยทยอยเปลี่ยน import ใน tests และลบ wrapper ภายหลัง (หรือคง `app/database.py` ไว้เป็น public db facade ถ้าทีมต้องการ)

### 4.3 ตารางการย้ายไฟล์

| ไฟล์เดิม | ไฟล์ใหม่ | ฟังก์ชัน / คลาสที่ย้าย | ลำดับ |
| --- | --- | --- | --- |
| `apps/api/app/services/automate_sync_service.py` (บน `httpx` branch) | `apps/api/app/services/sync/models.py` | `SyncBlockedError`, `HOSPITAL_SCOPES`, constants | 1 |
| `apps/api/app/services/automate_sync_service.py` | `apps/api/app/services/sync/session.py` | `AutomateSession` (OIDC login + `httpx.Client` session) | 2 |
| `apps/api/app/services/automate_sync_service.py` | `apps/api/app/services/sync/html_parser.py` | `_clean_jsonform_text`, `_extract_jsonform_fields`, `parse_printable_html`, `_extract_table_rows`, `_discover_datatables_ajax`, `_extract_rows_from_datatables_json`, `_extract_card_rows`, `parse_audit_trails_from_html` | 3 |
| `apps/api/app/services/automate_sync_service.py` | `apps/api/app/services/sync/runner.py` | `AutomateSyncService` | 4 |
| `apps/api/app/services/automate_sync_service.py` | `apps/api/app/services/automate_sync_service.py` (re-export) | Re-export `AutomateSyncService`, `AutomateSession`, `HOSPITAL_SCOPES`, `SyncBlockedError`, `parse_printable_html`, `parse_audit_trails_from_html` ชั่วคราว | 5 |
| `apps/api/app/form_parser.py` | `apps/api/app/parsers/pdf_form/text_utils.py` | `COLUMNS`, `CHECK_REGEX`, `is_empty_or_no_data`, `is_allowed_ref_no`, `normalize_thai_text`, `is_print_header_or_footer`, `is_check_symbol` | 6 |
| `apps/api/app/form_parser.py` | `apps/api/app/parsers/pdf_form/extractors.py` | `extract_person_fields_from_text`, `extract_page_tokens`, `detect_request_type`, `detect_infra_checkboxes`, `extract_additional_info`, `extract_selected_hospitals`, `split_requester_and_proxy_sections` | 7 |
| `apps/api/app/form_parser.py` | `apps/api/app/parsers/pdf_form/parser.py` | `parse_form_pdf` | 8 |
| `apps/api/app/routers/{settings,upload,users,logs}.py` | `apps/api/app/services/{settings,upload,user,audit}_service.py` | ย้าย business logic + audit logging ออกจาก routers ให้ routers เหลือแค่ HTTP validation + `api_success()` | 9 |
| `apps/api/app/db/migrations.py` | `apps/api/app/db/schema/{auth,requests,sync,settings}.py` | แยก DDL ตาม domain แล้วให้ `migrations.py` เรียกตามลำดับ foreign key | 10 |

> **หมายเหตุเรื่อง `tests/test_form_parser.py`**: ใน `tests/test_form_parser.py:155-496` มีการ `patch("app.form_parser.PdfReader")` จึงต้องคง `PdfReader` / `parse_form_pdf` re-export ใน `app/form_parser.py` จนกว่าจะอัปเดต path ของ `patch(...)` ใน test

---

## 5. ส่วนที่ 3: แผนจัดระเบียบฝั่ง Web (`apps/web`)

### 5.1 ยืนยัน Hard Constraint
- **ไม่มีรายการใดในแผนนี้ที่แก้ไข ย้าย หรือ format ไฟล์ใน `packages/ui/`**
- หากต้องการปรับพฤติกรรมของ shadcn/ui component ให้สร้าง wrapper ใน `apps/web/components/*.tsx` (เช่นเดียวกับ `apps/web/components/app-dialog.tsx`)

### 5.2 Component ที่ถูก import >= 2 ที่ (ต้องย้ายไป `apps/web/components/`)

| ไฟล์ต้นทาง | ไฟล์ปลายทาง | ไฟล์ที่ต้องแก้ import |
| --- | --- | --- |
| `apps/web/app/(app)/_components/change-password-form.tsx` | `apps/web/components/change-password-form.tsx` | 1. `apps/web/app/(app)/_components/force-change-password-modal.tsx:11`<br>2. `apps/web/app/(app)/settings/_components/settings-content.tsx:30` |
| `apps/web/app/(app)/requests/_components/status-confirm-modal.tsx` | `apps/web/components/status-confirm-modal.tsx` | 1. `apps/web/app/(app)/requests/_components/request-detail.tsx:50`<br>2. `apps/web/app/(app)/requests/_components/requests-queue.tsx:23` |

- Component อื่นๆ ใน `_components/` ที่ถูก import เพียง 1 ที่ (เช่น `kpi-cards.tsx`, `provisioning-chart.tsx`, `recent-requests-table.tsx`, `audit-trail-card.tsx`, `upload-modal.tsx`, `auto-sync-card.tsx`, `log-retention-card.tsx`, `reset-password-modal.tsx`, `team-switcher.tsx`, `theme-toggle.tsx`) **ให้คงไว้ co-locate ที่เดิม**

### 5.3 รวม Logic ที่ซ้ำซ้อนเข้า `apps/web/lib/`

1. **Clipboard helper (`apps/web/lib/clipboard.ts`)**:
   - พบ `navigator.clipboard.writeText(...)` ซ้ำกันใน **7 ไฟล์ที่ใช้งานจริง**:
     - `apps/web/app/(app)/_components/change-password-form.tsx:110`
     - `apps/web/app/(app)/logs/_components/log-detail.tsx:84`
     - `apps/web/app/(app)/requests/_components/request-detail.tsx:333-334`
     - `apps/web/app/(app)/sync/_components/portal-sync.tsx:211`
     - `apps/web/app/(app)/sync/_components/sync-detail.tsx:80`
     - `apps/web/app/(app)/users/_components/create-user.tsx:130`
     - `apps/web/app/(app)/users/_components/reset-password-modal.tsx:97`
   - เสนอสร้าง `copyToClipboard(text: string): Promise<boolean>` (หรือ hook `useCopyFeedback()`) ใน `apps/web/lib/clipboard.ts`
2. **Sync log sanitizer (`apps/web/lib/sync.ts`)**:
   - ปัจจุบัน `apps/web/app/(app)/sync/_components/sync-detail.tsx:35` import `sanitizeSyncLogLine` จาก `./sync-stage-stepper` (ซึ่งเป็น UI component)
   - เสนอย้าย `sanitizeSyncLogLine` ไป `apps/web/lib/sync.ts`

---

## 6. ส่วนที่ 4: Security และการย้ายค่าไป `.env` (`apps/api`)

### 6.1 ผลการสแกน Hardcoded Values & Git History

1. **ตรวจ Git History หาไฟล์ความลับ**:
   ```text
   $ git log --all --full-history -- "**/.env" "**/.env.*" "*.pem" "*.key" "*.crt" --oneline
   (ไม่มีผลลัพธ์ — ไม่พบไฟล์ .env หรือ private key ถูก commit ในประวัติ git)
   ```
   > หมายเหตุ: `gitleaks` และ `bandit` ไม่ได้ติดตั้งในเครื่องนี้ จึงใช้ `git log` + `git grep` เป็นหลัก และแนะนำให้เจ้าของรัน `gitleaks detect` ใน CI/เครื่องตัวเองเพิ่มเติม
2. **ตรวจ `.gitignore` และ `.dockerignore`**:
   - `.gitignore:57-59` และ `106-108` มี `.env`, `.env.*`, `!.env.example`, `*.pem`, `*.key`, `*.crt` ครบถ้วน
   - `.dockerignore:18-20` มี `.env`, `.env.*`, `!.env.example` ครบถ้วน
3. **ค่าที่ Hardcode / อ่านตรงจาก `os.getenv` ที่พบในโค้ด**:
   - `apps/api/app/core/config.py:40-43`: `ADMIN_USERNAME = "admin"`, `PAOLO_BASE_URL = "https://automate.paolohospital.com"`, `PAOLO_AUTH_URL = "https://automate-auth.phyathai.com"`, `PAOLO_SKIP_EXISTING = True`
   - `apps/api/app/core/config.py:66-70`: `DATABASE_HOST`, `DATABASE_PORT`, `DATABASE_USER`, `DATABASE_NAME` มี default เป็น `""` (ถ้าตั้ง `DATABASE_PASSWORD` แต่ลืมตั้ง 4 ตัวนี้ จะได้ DSN พัง `postgresql://:@:/` แทนที่จะ fail-fast)
   - `apps/api/app/main.py:39-46`: `_DEFAULT_CORS_ORIGINS` (localhost/127.0.0.1) — ควรใช้เฉพาะเมื่อ `ENVIRONMENT=development` หรือไม่ตั้ง `CORS_ORIGINS` + `NEXT_PUBLIC_URL` ใน dev เท่านั้น และบังคับ fail-fast ใน production ถ้าไม่มี origin ที่กำหนด
   - `apps/api/app/core/rate_limit.py:22-29`: อ่าน `os.getenv("DATA_TABLE_RATE_LIMIT", ...)` และอีก 7 ตัวแปรตรงๆ แทนที่จะผ่าน `Settings`
   - `apps/api/app/services/auto_sync_scheduler.py:13`: `_POLL_INTERVAL_SECONDS = 30.0` (magic number)
   - `apps/api/app/services/log_cleanup_scheduler.py:11`: `_POLL_INTERVAL_SECONDS = 60.0` (magic number)
   - `apps/web/app/api/[...path]/route.ts:25`: fallback `"http://127.0.0.1:8000"` (ปลอดภัยสำหรับ local dev แต่ควรเตือนถ้า `NODE_ENV=production` และไม่ตั้ง `API_URL`)

### 6.2 รายการ `.env.example` ฉบับสมบูรณ์ (เสนอให้สร้างที่ root)

| ตัวแปร | คำอธิบาย | ตัวอย่างค่าที่ปลอดภัย (Placeholder) | Service ที่ใช้ | จำเป็นหรือไม่ |
| --- | --- | --- | --- | --- |
| `SECRET_KEY` | Secret หลักสำหรับเซ็น JWT (และ fallback derive key เดิม) | `replace-with-64-char-hex-secret` | `api`, `worker` | **จำเป็น** |
| `PORTAL_SECRET_KEY` | (Phase 5) Key แยกสำหรับเข้ารหัส portal credential | `replace-with-separate-64-char-hex-secret` | `api`, `worker` | แนะนำ (มี fallback ชั่วคราว) |
| `CITIZEN_ID_KEY` | (Phase 5) Key แยกสำหรับ PDPA `citizen_id` encryption & HMAC | `replace-with-separate-64-char-hex-secret` | `api`, `worker` | แนะนำ (มี fallback ชั่วคราว) |
| `DATABASE_HOST` | Host ของ PostgreSQL | `127.0.0.1` (Docker: `postgres`) | `api`, `worker` | **จำเป็น** (ถ้าไม่ใช้ `DATABASE_URL`) |
| `DATABASE_PORT` | Port ของ PostgreSQL | `5432` | `api`, `worker` | **จำเป็น** (ถ้าไม่ใช้ `DATABASE_URL`) |
| `DATABASE_USER` | Username ของ PostgreSQL | `automate` | `api`, `worker` | **จำเป็น** (ถ้าไม่ใช้ `DATABASE_URL`) |
| `DATABASE_PASSWORD` | Password ของ PostgreSQL | `replace-with-strong-db-password` | `api`, `worker` | **จำเป็น** (ถ้าไม่ใช้ `DATABASE_URL`) |
| `DATABASE_NAME` | ชื่อ database | `automate` | `api`, `worker` | **จำเป็น** (ถ้าไม่ใช้ `DATABASE_URL`) |
| `DATABASE_URL` | Full PostgreSQL DSN (override ค่าด้านบน) | `""` | `api`, `worker` | ไม่จำเป็น |
| `ADMIN_USERNAME` | ชื่อบัญชี admin เริ่มต้นตอน seed | `admin` | `api` (seed) | ไม่จำเป็น (default `admin`) |
| `ADMIN_PASSWORD` | รหัสผ่าน admin เริ่มต้นตอน seed | `""` (ระบบสุ่มให้ถ้าว่าง) | `api` (seed) | ไม่จำเป็น |
| `NEXT_PUBLIC_URL` | Public origin ของเว็บ (เพิ่มเข้า CORS allowlist) | `http://localhost:3000` | `api`, `web` | **จำเป็นใน prod** |
| `CORS_ORIGINS` | Origin เพิ่มเติมคั่นด้วย `,` | `""` | `api` | ไม่จำเป็น |
| `COOKIE_SECURE` | ตั้ง `true` เมื่อรันหลัง HTTPS | `false` | `api` | **จำเป็นใน prod (`true`)** |
| `JWT_ALGORITHM` | Algorithm เซ็น JWT | `HS256` | `api` | ไม่จำเป็น |
| `ACCESS_TOKEN_EXPIRE_MINUTES` | อายุ access token (นาที) | `5` | `api` | ไม่จำเป็น |
| `REFRESH_TOKEN_EXPIRE_DAYS` | อายุ refresh token (วัน) | `1` | `api` | ไม่จำเป็น |
| `PAOLO_BASE_URL` | Base URL ของ Paolo portal | `https://automate.paolohospital.com` | `api`, `worker` | ไม่จำเป็น (มี default) |
| `PAOLO_AUTH_URL` | Base URL ของระบบ OIDC SSO | `https://automate-auth.phyathai.com` | `api`, `worker` | ไม่จำเป็น (มี default) |
| `PAOLO_SKIP_EXISTING` | ข้ามรายการที่มีอยู่แล้วระหว่าง sync | `true` | `api`, `worker` | ไม่จำเป็น |
| `SYNC_MAX_QUEUED` | จำนวนงาน sync ที่รอในคิวได้สูงสุด | `5` | `api` | ไม่จำเป็น |
| `SYNC_HEARTBEAT_SECONDS` | ความถี่ heartbeat ของ worker (วินาที) | `10` | `worker` | ไม่จำเป็น |
| `SYNC_STALE_SECONDS` | เวลาก่อนถือว่า job ค้าง (วินาที) | `90` | `api`, `worker` | ไม่จำเป็น |
| `SYNC_POLL_SECONDS` | ช่วงเวลา fallback poll ของ worker (วินาที) | `3.0` | `worker` | ไม่จำเป็น |
| `SYNC_LOG_MAX_LINES` | จำนวนบรรทัด log สูงสุดต่อ job | `300` | `worker` | ไม่จำเป็น |
| `AUTO_SYNC_POLL_SECONDS` | รอบตรวจตาราง auto-sync (วินาที) | `30.0` | `worker` | ไม่จำเป็น |
| `LOG_CLEANUP_POLL_SECONDS` | รอบตรวจตาราง log cleanup (วินาที) | `60.0` | `worker` | ไม่จำเป็น |
| `ENABLE_INPROCESS_SCHEDULERS` | รัน scheduler ใน API process (เฉพาะ local dev ที่ไม่รัน worker) | `false` | `api` | ไม่จำเป็น (`false` ใน prod) |
| `DATA_TABLE_RATE_LIMIT` / `DATA_TABLE_RATE_WINDOW` | Rate limit ของตารางข้อมูล | `60` / `10` | `api` | ไม่จำเป็น |
| `AUTH_LOGIN_RATE_LIMIT` / `AUTH_LOGIN_RATE_WINDOW` | Rate limit ของการ login | `10` / `60` | `api` | ไม่จำเป็น |
| `AUTH_REFRESH_RATE_LIMIT` / `AUTH_REFRESH_RATE_WINDOW` | Rate limit ของ refresh token | `30` / `60` | `api` | ไม่จำเป็น |
| `UPLOAD_RATE_LIMIT` / `UPLOAD_RATE_WINDOW` | Rate limit ของการอัปโหลด PDF | `20` / `60` | `api` | ไม่จำเป็น |
| `API_URL` | URL ภายในของ API สำหรับ Next.js proxy | `http://127.0.0.1:8000` | `web` | **จำเป็น** |
| `FORWARDED_ALLOW_IPS` | IP ของ reverse proxy ที่เชื่อถือ | `127.0.0.1` | `api` | ใช้ใน Docker |
| `WEB_PORT` | Port ภายนอกของ web container | `3000` | compose | ใช้ใน Docker |

### 6.3 ตรวจประเด็นสถาปัตยกรรมและความปลอดภัย 4 ข้อ

1. **`SECRET_KEY` ตัวเดียวใช้ทั้ง JWT และ derive key เข้ารหัส (`db/security.py:16,24,55`)**:
   - **ยืนยัน: ยังเป็นจริง** — `SECRET_KEY` ถูกใช้เซ็น JWT ใน `dependencies.py` และ derive `citizen_id_pepper_v1`, `citizen_id_enc_v1`, `portal_secret_enc_v1` ใน `db/security.py` รวมถึงถูกส่งให้ `worker` ใน `docker-compose.yaml:73` ทั้งที่ `worker` ไม่ได้ใช้ JWT
   - **แนวทางแก้ (Phase 5 — Zero-Downtime Migration + Rollback)**:
     - เพิ่ม optional env `PORTAL_SECRET_KEY` และ `CITIZEN_ID_KEY` ใน `core/config.py`
     - **ขั้น 1 (Backward-compatible decrypt)**: ถ้าตั้ง `PORTAL_SECRET_KEY` ให้เข้ารหัสด้วย key ใหม่ แต่ตอน `decrypt_*` ให้ลอง key ใหม่ก่อน ถ้าได้ `InvalidToken` ให้ fallback ถอดรหัสด้วย `SECRET_KEY` เดิมอัตโนมัติ (ทำให้ไม่พังแม้ยังไม่ re-encrypt)
     - **ขั้น 2 (Migration script)**: รัน `python -m app.scripts.rotate_encryption_keys` (idempotent) เพื่อ re-encrypt `requests.citizen_id_enc`, `citizen_id_hash`, และ `auto_sync_settings.portal_password_enc` เป็น key ใหม่
     - **ขั้น 3 (Rollback)**: เก็บ `SECRET_KEY` เดิมไว้เป็น fallback ในช่วง transition; หากต้อง rollback ให้ถอด `PORTAL_SECRET_KEY`/`CITIZEN_ID_KEY` ออก (เฉพาะข้อมูลที่ยังไม่ re-encrypt) หรือรัน script rollback กลับเป็น `SECRET_KEY` เดิมก่อนถอด env
2. **`api` และ `worker` รัน `db.init_db()` (DDL) ทั้งคู่และใช้ DB user เดียวกัน**:
   - **ยืนยัน: ยังเป็นจริง** — `main.py:52` และ `worker.py:323` เรียก `db.init_db()` ทั้งคู่ และใช้ `DATABASE_USER` เดียวกัน (`automate`)
   - **แนวทางแก้**:
     - แยกคำสั่ง migration ออกเป็น CLI command `python -m app.db.migrate` (หรือ `RUN_DB_MIGRATIONS=true` เฉพาะตอน deploy / `api` startup) และให้ `worker` ตรวจสอบ schema version แทนการรัน DDL
     - ระยะยาว: แยก PostgreSQL role เป็น `automate_migrator` (DDL owner), `automate_api` (DML เฉพาะตารางที่ API ใช้), `automate_worker` (DML เฉพาะ `sync_history`, `requests`, `audit_logs`, `auto_sync_settings`, `log_retention_settings` — ไม่ต้องเข้าถึง `sessions`/`refresh_tokens`)
3. **`api` เรียก `notify()` ปลุก scheduler ที่อยู่คนละ process กับ `worker`**:
   - **ยืนยัน: ยังเป็นจริง** — `routers/settings.py:184` เรียก `auto_sync_scheduler.notify()` และ `routers/settings.py:281` เรียก `log_cleanup_scheduler.notify()` ในขณะที่ scheduler จริงรันอยู่ใน `worker.py:339-340` ทำให้ `_wake_event.set()` ใน API process ไม่มีผลต่อ worker
   - **แนวทางแก้**: เปลี่ยน `notify()` ให้ยิง `NOTIFY settings_updated, 'auto_sync'` / `'log_cleanup'` ผ่าน PostgreSQL และให้ `worker.py` `LISTEN settings_updated` เพื่อปลุก scheduler ข้าม process จริง
4. **`ENABLE_INPROCESS_SCHEDULERS` ที่เปิดแล้วรันซ้ำกับ `worker`**:
   - **ยืนยัน: ยังเป็นจริง** — `main.py:54-56` เช็คเพียง `if settings.ENABLE_INPROCESS_SCHEDULERS:` โดยไม่ตรวจว่ามี `worker` ทำงานอยู่หรือไม่ (`sync_queue.metrics()["worker_alive"]`)
   - **แนวทางแก้**: ใช้ `ENABLE_INPROCESS_SCHEDULERS=false` เสมอใน production และเพิ่ม startup warning ถ้า `ENABLE_INPROCESS_SCHEDULERS=true` ขณะตรวจพบ active worker heartbeat

---

## 7. ส่วนที่ 5: วิเคราะห์ฟีเจอร์ Auto-Sync ที่เก็บ Username/Password จากหน้าเว็บ

### 7.1 การทำงานจริงในโค้ดปัจจุบัน

1. **UI (`apps/web/app/(app)/sync/_components/auto-sync-card.tsx:85-135, 350`)**: Admin กรอก `portal_username`, `interval_minutes`, และตั้ง `portal_password` ผ่าน modal -> ส่ง `PUT /api/v1/settings/auto-sync` (`scope: "all"`).
2. **API (`apps/api/app/routers/settings.py:155-202`)**: บังคับ `require_role("admin")` -> เรียก `db.upsert_auto_sync_settings(...)` -> บันทึก audit log (log เฉพาะ `"password_updated": bool(payload.portal_password)` ไม่บันทึก plaintext).
3. **Database (`apps/api/app/db/auto_sync.py:79-142`)**:
   - เข้ารหัสด้วย `encrypt_portal_password()` (Fernet key จาก `SECRET_KEY` + `b"portal_secret_enc_v1"` ใน `db/security.py:52-68`)
   - เก็บถาวรในตาราง `public.auto_sync_settings (id=1)` คอลัมน์ `portal_password_enc`
   - **จุดสังเกต**: ถ้าส่ง `portal_password=null` หรือ `""` จะใช้ `COALESCE(EXCLUDED.portal_password_enc, public.auto_sync_settings.portal_password_enc)` (`db/auto_sync.py:113-116`) — **ไม่มี endpoint หรือปุ่มสำหรับล้างรหัสผ่านเก่าออกจาก DB**
4. **Queue & Worker (`auto_sync_scheduler.py:60-87` -> `sync_queue.py:499` -> `worker.py:82,101`)**:
   - `auto_sync_scheduler` อ่านและถอดรหัส password จาก `auto_sync_settings`, แล้วเข้ารหัสซ้ำลง `sync_history.encrypted_password` เพื่อส่งเข้าคิว
   - เมื่อ `worker` claim job (`sync_queue.py:499`) ระบบล้าง `sync_history.encrypted_password = NULL` ทันที และล้างซ้ำใน `finish`/`cancel`/`recover_stale` (`sync_queue.py:375,645,689`)
   - ฝั่ง UI (`sync-stage-stepper.tsx:115`) มี regex mask `password|secret|token` ก่อนแสดง/คัดลอก log

### 7.2 เปรียบเทียบ 3 ทางเลือก

| เกณฑ์เปรียบเทียบ | (ก) คงไว้ใน DB แบบเข้ารหัส + แก้ผ่านหน้าเว็บ | (ข) ย้ายไป `.env` / Env Var (เลิกรับจากหน้าเว็บ) | (ค) Docker Secrets / Secret File + แยก key (`PORTAL_SECRET_KEY`) |
| --- | --- | --- | --- |
| **Security & Blast Radius** | ต่ำกว่าถ้ายังใช้ `SECRET_KEY` ตัวเดียว (DB dump + `SECRET_KEY` หลุด = ถอดรหัสได้ทั้ง JWT, PDPA, และ portal) | ดีขึ้นเพราะไม่เก็บ credential ใน DB แต่ยังอยู่ใน process env ของ container | ดีที่สุด: secret ไม่อยู่ใน DB และไม่อยู่ใน `env` output ของ container (mount เฉพาะ `worker`) |
| **ความง่ายในการ Maintenance** | ง่ายสำหรับทีม ops/admin ที่คุ้นเคยกับการตั้งค่าผ่าน UI | ง่ายมากในโค้ด (ลด table column + UI modal) | ปานกลาง (ต้องจัดการ secret file บน host/compose) |
| **รองรับหลาย Portal / หลาย Account** | รองรับได้ง่าย (ขยาย schema เป็น 1 row ต่อ portal) | ยุ่งยาก (ต้องเพิ่ม env หลายคู่ เช่น `PAOLO_USER`, `PHYATHAI_USER`) | รองรับได้ผ่าน JSON/YAML secret file |
| **เปลี่ยนรหัสผ่านโดยไม่ต้อง Redeploy** | **ทำได้ทันทีผ่าน UI** (สำคัญมากหาก hospital AD/SSO มีนโยบายหมดอายุรหัสผ่านทุก 90 วัน) | **ทำไม่ได้** ต้องแก้ `.env` และ restart `worker` | **ทำไม่ได้โดยไม่ reload/restart** `worker` |

### 7.3 ข้อเสนอแนะและผลกระทบ

- **ข้อเสนอแนะ**: แนะนำ **ทางเลือก (ก) แบบปรับปรุงความปลอดภัย** (คง UI แก้รหัสผ่านไว้ + แยก `PORTAL_SECRET_KEY` ออกจาก `SECRET_KEY` + เพิ่มปุ่ม/API "Clear saved credentials" เมื่อปิด auto-sync) — **เว้นแต่** รหัสผ่าน portal เป็น service account ที่ไม่ค่อยเปลี่ยนและองค์กรห้ามเก็บ credential ใน DB โดยเด็ดขาด จึงเลือก **(ข)**
- **Trade-offs**: ยอมรับว่า credential ยังอยู่ใน DB แต่ลด blast radius โดยแยก key (`PORTAL_SECRET_KEY`) และล้างค่าออกจาก DB ได้เมื่อไม่ใช้งาน
- **แผน Migrate & ล้างค่าเก่า**:
  - หากเลือก **(ก) ปรับปรุง**: รัน key rotation script ย้าย `portal_password_enc` จาก `SECRET_KEY` ไป `PORTAL_SECRET_KEY`
  - หากเลือก **(ข) ย้ายไป `.env`**: สร้าง migration SQL `UPDATE public.auto_sync_settings SET portal_username = '', portal_password_enc = NULL;` (หรือ `DROP COLUMN portal_password_enc`), เปลี่ยน `auto-sync-card.tsx` ให้เหลือเฉพาะ toggle เปิด/ปิด + `interval_minutes` + แสดงสถานะว่า credential มาจาก env
- **คำถามให้เจ้าของตัดสินใจ**: เลือกทางเลือก **(ก) ปรับปรุง**, **(ข) ย้ายไป `.env`**, หรือ **(ค) Secret File**?

---

## 8. ส่วนที่ 6: แผนปรับปรุงเอกสาร (`README.md` และ `AGENTS.md`)

### 8.1 `README.md` — จุดที่ล้าสมัยและโครงร่างใหม่

- **จุดที่ล้าสมัย**:
  - `README.md:36, 46, 51, 221`: อ้างถึง **Playwright / Chromium** (ถูกแทนที่ด้วย `httpx` + `BeautifulSoup` ใน `origin/refactor/replace-playwright-with-httpx`)
  - `README.md:43-52`: แผนภาพ Architecture ยังไม่มี `worker` และ PostgreSQL `sync_history` queue/LISTEN-NOTIFY และระบุว่า *"Synchronization job state is held in the API process, so the API must run as a single worker/instance"* (ไม่เป็นความจริงแล้ว)
  - `README.md:148-172`: ตาราง Configuration ขาดตัวแปร `worker` / `SYNC_*` / `PAOLO_*` / `PORTAL_SECRET_KEY` และ `rate_limit`
  - `README.md:74-146`: ขาดคำแนะนำรัน `worker` ใน local dev (`python -m app.worker`) แบบไม่ต้องใช้ Docker
- **โครงร่าง `README.md` ใหม่**:
  1. Overview & Features
  2. Architecture (`Browser -> Next.js /api/* -> FastAPI -> PostgreSQL (LISTEN/NOTIFY queue) <- Worker -> httpx/BeautifulSoup -> Paolo/Phyathai`)
  3. Project Structure (สะท้อน `app/services/sync/`, `app/parsers/pdf_form/`, `apps/web/components/`)
  4. Getting Started (ทั้งแบบ Local ไม่ใช้ Docker และแบบ Docker Compose + คำสั่งรัน `worker`)
  5. Configuration (ตาราง `.env` ครบทุกตัวแปรจากส่วนที่ 4)
  6. Development & Testing (`uv`, `pnpm`, `pytest`, `ruff`, `eslint`, `tsc`)
  7. Security Notes

### 8.2 `AGENTS.md` — รายการ คงไว้ / แก้ / ลบ

| หัวข้อ / บรรทัดใน `AGENTS.md` | สถานะ | เหตุผล |
| --- | --- | --- |
| `Required workflow` (`1-26`) | **คงไว้** (แก้ `103` `.plan/*_plan.md` -> `.agents/plans/*_plan.md`) | บรรทัด `82, 103` เขียน `.plan/*_plan.md` ไม่ตรงกับบรรทัด `9` ที่เขียน `.agents\plans\` |
| `Project Overview` (`29`) | **แก้** | เปลี่ยน `via Playwright` เป็น `via httpx/BeautifulSoup (executed by dedicated PostgreSQL-backed worker)` |
| `Tech Stack` (`36`) | **แก้** | ลบ `Playwright >=1.49.0 (Chromium)` เพิ่ม `httpx >=0.28.0`, `beautifulsoup4 >=4.12.0` |
| `Setup & Commands` (`51`) | **ลบ TODO / แก้** | ตรวจสอบและอัปเดตให้สะท้อนคำสั่งจริง รวมถึงคำสั่งรัน `worker` |
| `Do / Don't` (`84`: `--workers 1` เพราะ `job_manager` อยู่ใน memory) | **ลบ / แทนที่** | ล้าสมัยแล้ว เพราะ queue อยู่ใน PostgreSQL (`sync_history`) และรันใน `app.worker` |
| `Known Issues / Gotchas` (`98`: `WindowsProactorEventLoopPolicy`) | **ลบ** | ถูกลบออกไปแล้วใน `origin/refactor/replace-playwright-with-httpx` |
| **กฎใหม่ที่ต้องเพิ่ม** | **เพิ่ม** | 1. **ห้ามแก้ไข `packages/ui/*`** (ให้สร้าง wrapper ใน `apps/web/components/` แทน)<br>2. **ห้ามแก้ `docker-compose.yaml` / `.docker/*`** โดยพลการหากไม่ได้รับคำสั่ง<br>3. **กฎ Secret/`.env`**: ทุก config ผ่าน `app/core/config.py` ห้ามใช้ `os.getenv` กระจัดกระจาย และห้ามมี default ที่ไม่ปลอดภัยสำหรับ secret<br>4. **กฎโครงสร้างโฟลเดอร์**: `routers -> services -> db/queue/parsers`, `worker -> services/sync` (ห้าม `worker` import FastAPI), shared web components (>= 2 callers) ไว้ที่ `apps/web/components/` |

---

## 9. ส่วนที่ 7: แผนดำเนินการแบ่งเป็น Phase (Merge ได้อิสระ)

> **Prerequisite ก่อนเริ่ม Phase 1**: Merge `origin/refactor/replace-playwright-with-httpx` เข้า `main` และ rebase/merge เข้า `refactor/project-cleanup` ให้เรียบร้อย

### Phase 1: Low-Risk Dead Code & Lint Cleanup
- **เป้าหมาย**: ลบ dead code ที่ความเสี่ยงต่ำและแก้ lint error โดยไม่เปลี่ยนพฤติกรรม
- **รายการงาน**: `T-01`, `T-02`, `T-03`, `T-04`, `T-07`
- **วิธีทดสอบ**:
  ```bash
  cd apps/api
  uv lock --check
  uv run ruff check .
  uv run ruff format --check .
  uv run pytest
  cd ../..
  pnpm --filter @repo/web lint
  pnpm --filter @repo/web check-types
  ```
- **เกณฑ์ผ่าน**: ทุกคำสั่ง exit code 0, ไม่มี regression ใน `pytest`
- **Rollback**: `git revert <commit>` (แต่ละงานแยก commit ได้ทันที)

### Phase 2: ลบ Legacy `/api/v1/sync/paolo` & จัดการ Unused Routes
- **เป้าหมาย**: ปิดช่องทาง sync เก่าที่รันใน API process ข้าม `sync_queue`
- **รายการงาน**: `T-05`, `T-06` (ตามการตัดสินใจของเจ้าของ)
- **วิธีทดสอบ**:
  ```bash
  pnpm generate:client
  pnpm --filter @repo/web check-types
  pnpm --filter @repo/web lint
  cd apps/api && uv run pytest tests/test_sync.py tests/test_sync_queue.py tests/test_requests.py
  ```
- **เกณฑ์ผ่าน**: OpenAPI schema และ `packages/api-client/src/schema.d.ts` อัปเดตตรงกัน, `tsc` และ `pytest` ผ่าน 100%
- **Rollback**: `git revert <commit>` แล้วรัน `pnpm generate:client`

### Phase 3: แยกไฟล์ขนาดใหญ่และจัด Layering ฝั่ง API
- **เป้าหมาย**: ลดขนาด `automate_sync_service.py`, `form_parser.py`, `db/migrations.py`, และย้าย business logic ออกจาก routers โดยรักษา re-export ชั่วคราว
- **รายการงาน**: `T-08`, `T-09`, `T-10`, `T-11`
- **วิธีทดสอบ**:
  ```bash
  cd apps/api
  uv run ruff check .
  uv run pytest
  uv run python -c "from app.main import app; from app import worker; print('OK')"
  ```
- **เกณฑ์ผ่าน**: Import boundary ถูกต้อง (`worker` ไม่ import `fastapi`), tests ทั้งหมดผ่าน
- **Rollback**: `git revert <commit>` (re-export wrapper ช่วยให้ rollback ทีละไฟล์ได้ง่าย)

### Phase 4: Web Shared Components & Helper Consolidation
- **เป้าหมาย**: ย้าย shared components (>= 2 callers) ไป `apps/web/components/` และรวม duplicated logic (`clipboard`, `sync log sanitizer`) โดยไม่แตะ `packages/ui/`
- **รายการงาน**: `T-12`, `T-13`
- **วิธีทดสอบ**:
  ```bash
  git diff --name-only packages/ui/   # ต้องว่างเปล่า
  pnpm --filter @repo/web lint
  pnpm --filter @repo/web check-types
  pnpm --filter @repo/web build
  ```
- **เกณฑ์ผ่าน**: `packages/ui/` ไม่ถูกแก้ไข, Next.js build และ typecheck ผ่าน
- **Rollback**: `git revert <commit>`

### Phase 5: Centralize Config, `.env.example`, และ Cross-Process Scheduler Fix
- **เป้าหมาย**: ย้าย config ทั้งหมดเข้า `core/config.py`, สร้าง `.env.example`, และแก้ `notify()` ข้าม process ผ่าน PostgreSQL `LISTEN/NOTIFY`
- **รายการงาน**: `T-14`, `T-15`
- **วิธีทดสอบ**:
  ```bash
  cd apps/api && uv run pytest tests/unit/test_app_startup.py tests/test_settings.py tests/test_rate_limit.py
  ```
- **เกณฑ์ผ่าน**: App fail-fast เมื่อขาด `SECRET_KEY` หรือ `DATABASE_PASSWORD`/`DATABASE_HOST`, `rate_limit` อ่านจาก `Settings`
- **Rollback**: `git revert <commit>`

### Phase 6: High-Impact Security & Auto-Sync Credential Refactor
- **เป้าหมาย**: แยก encryption keys ออกจาก `SECRET_KEY`, แยก DDL ออกจาก runtime processes, และปรับปรุงการเก็บ credential ของ Auto-Sync ตามการตัดสินใจของเจ้าของ
- **รายการงาน**: `T-16`, `T-17`, `T-18`
- **วิธีทดสอบ**:
  ```bash
  cd apps/api && uv run pytest
  # ทดสอบ key rotation script บน staging/test DB โดยจำลองข้อมูลเก่าที่เข้ารหัสด้วย SECRET_KEY
  ```
- **เกณฑ์ผ่าน**: ข้อมูลเก่าที่เข้ารหัสด้วย `SECRET_KEY` ยังถอดรหัสได้ในช่วง transition และ re-encrypt สำเร็จ
- **Rollback**: ใช้ fallback decrypt ด้วย `SECRET_KEY` หรือรัน reverse migration script กลับเป็น `SECRET_KEY`

### Phase 7: Documentation Sync
- **เป้าหมาย**: อัปเดต `README.md` และ `AGENTS.md` ให้ตรงกับโค้ดจริงหลัง refactor
- **รายการงาน**: `T-19`
- **วิธีทดสอบ**: ตรวจคำสั่งทั้งหมดใน `README.md` และ `git grep -n "playwright" README.md AGENTS.md` (ต้องเป็น 0 matches)

---

## 10. Commit Plan (Conventional Commits)

1. `chore(api): remove residual playwright lock entries and unused clean target` (`T-01`)
2. `fix(sync): remove duplicate _extract_card_rows definition` (`T-02`)
3. `chore(api): remove dead code and duplicate imports in database and form_parser` (`T-03`, `T-04`)
4. `refactor(api): remove legacy /api/v1/sync/paolo route and regenerate client` (`T-05`)
5. `refactor(web): remove unused components and dead password helper` (`T-07`)
6. `refactor(api): split automate_sync_service into sync package` (`T-08`)
7. `refactor(api): split form_parser into parsers/pdf_form package` (`T-09`)
8. `refactor(api): extract service layer from routers and split db migrations` (`T-10`, `T-11`)
9. `refactor(web): move shared components and consolidate clipboard/sync helpers` (`T-12`, `T-13`)
10. `refactor(config): centralize settings in core/config and add .env.example` (`T-14`)
11. `fix(worker): bridge settings notify via postgres LISTEN/NOTIFY` (`T-15`)
12. `security(api): separate encryption keys and db init lifecycle` (`T-16`, `T-17`, `T-18`)
13. `docs: update README.md and AGENTS.md for httpx worker architecture` (`T-19`)

---

## 11. Deferred: การเปลี่ยนแปลงที่ต้องทำใน `docker-compose.yaml` และ `.docker/*` ภายหลัง

> **ข้อห้าม**: ห้ามแก้ไขไฟล์เหล่านี้จนกว่าเจ้าของโปรเจคจะสั่งแยก

1. **`.docker/api/Dockerfile`**:
   - (ควรตรวจหลัง merge `httpx`) ลบ `PLAYWRIGHT_BROWSERS_PATH`, `playwright install chromium`, `playwright install-deps` (บรรทัด `24, 34-38`)
2. **`docker-compose.yaml`**:
   - ส่ง env ใหม่ให้ `api` และ `worker` เมื่อเปิดใช้ Phase 5 & 6:
     - `PAOLO_BASE_URL`, `PAOLO_AUTH_URL`, `PAOLO_SKIP_EXISTING`
     - `PORTAL_SECRET_KEY`, `CITIZEN_ID_KEY` (สำหรับ Phase 6)
     - `AUTO_SYNC_POLL_SECONDS`, `LOG_CLEANUP_POLL_SECONDS`
   - **ข้อควรระวังช่วง Deploy**: ห้ามตั้ง `PORTAL_SECRET_KEY:?...` หรือ `CITIZEN_ID_KEY:?...` แบบ required (`:?`) ใน `docker-compose.yaml` ก่อน deploy โค้ดที่มี fallback หรืออัปเดต `.env` บน server แล้ว มิฉะนั้น container จะไม่ขึ้น; ต้อง deploy โค้ดแบบ **optional env + fallback `SECRET_KEY`** ก่อน แล้วค่อยเพิ่มค่าใน `.env` และ compose ทีหลัง
   - พิจารณาเพิ่ม `migrate` one-off service (รัน `python -m app.db.migrate` แล้ว exit) ก่อน `api` และ `worker` เริ่มทำงานเมื่อแยก DDL ออกจาก startup

---

## 12. ความเสี่ยงที่เหลือ & สิ่งที่ตรวจจากโค้ดอย่างเดียวไม่ได้

1. **Portal จริง (`automate.paolohospital.com` / `automate-auth.phyathai.com`)**: การทดสอบ `httpx` + `BeautifulSoup` login flow, OIDC redirect, และ DataTables AJAX หลังแยก `automate_sync_service.py` ต้องทดสอบกับ portal จริง (ไม่สามารถยืนยันจาก unit test ที่ mock อย่างเดียว)
   - คำสั่งที่เจ้าของควรรันเอง: `cd apps/api; uv run python scripts/test_paolo_sync.py`
2. **Test Suite เต็มรูปแบบ**: ต้องใช้ PostgreSQL จริงผ่าน `TEST_DATABASE_URL` (ในเครื่องนี้ยังไม่ได้รัน `pytest` ต่อ DB จริง):
   - `TEST_DATABASE_URL="postgresql://..." uv run pytest`
3. **Secret Scan เชิงลึก**: แนะนำรัน `gitleaks detect --source . --verbose` และ `uv run bandit -r apps/api/app` เพื่อยืนยันเพิ่มเติม

---

## 13. คำถามที่ต้องให้เจ้าของโปรเจคตัดสินใจก่อนเริ่มลงมือ

1. **Auto-Sync Credentials (ส่วนที่ 5)**: ต้องการเลือกแนวทางใด?
   - **(ก)** คงไว้ใน DB + แก้ผ่านหน้าเว็บ แต่แยก `PORTAL_SECRET_KEY` และเพิ่มปุ่มล้างค่าเก่า
   - **(ข)** ย้ายไป `.env` / environment variable และถอดฟอร์มรหัสผ่านออกจากหน้าเว็บ
   - **(ค)** ใช้ Docker Secrets / Secret File
2. **Unused Routes (ส่วนที่ 1)**:
   - `GET /api/v1/requests/{ref_no}/candidates`: ต้องการ **ลบออก** (ใช้ client-side `lib/username.ts` ต่อไป) หรือ **ให้ฝั่ง web เปลี่ยนมาเรียก backend**?
   - `GET /api/v1/sync/queue`: ต้องการ **คงไว้** เป็น endpoint สำหรับ ops/monitoring หรือ **ลบออก**?
3. **Dead Web Components (`user-form-modal.tsx`)**: ยืนยันว่าลบได้ถาวร (ใช้หน้าแยก `/users/new` และ `/users/[id]` แทน modal)?
4. **ลำดับ Merge**: ยืนยันให้ merge `origin/refactor/replace-playwright-with-httpx` เข้า `main` ก่อนเริ่มลงมือ Phase 1 ใช่หรือไม่?
