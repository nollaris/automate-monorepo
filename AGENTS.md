# AGENTS.md - Automate Monorepo Architecture & Development Guide

> **Target Audience:** AI Coding Agents, Software Architects, and Full-Stack Engineers.  
> **Repository:** `automate-monorepo`  
> **Last Updated:** November 2026  
> **Status:** Active / Production-Ready  

---

## 1. Project Overview

**Automate Monorepo** is an enterprise-grade full-stack automation platform developed for hospital network IT operations across Bangkok Dusit Medical Services (BDMS) affiliates—primarily **Phyathai Hospital Group** and **Paolo Hospital Group** (along with Prasit Pattana).

### Primary Business Objectives
1. **IT Service Request Ingestion & Normalization:** Ingest employee user access requests ("แบบฟอร์มขอใช้บริการระบบเทคโนโลยีสารสนเทศ") through PDF document parsing or automated web portal crawler synchronization.
2. **Directory Identity & Mailbox Provisioning Automation:** Automatically resolve clean employee identities, strip complex Thai/English medical and academic honorific titles, generate compliant Active Directory (`sAMAccountName`) username candidates, generate policy-compliant passwords, and produce production-ready PowerShell scripts for Active Directory (`New-ADUser`) and Microsoft Exchange / Office 365 Hybrid mailbox provisioning (`Enable-RemoteMailbox`).
3. **Auditability, Status Tracking, & RBAC:** Provide granular Role-Based Access Control (`admin`, `operator`, `audit`), session management, token rotation, and exportable audit records in Excel-compatible CSV format (UTF-8 with BOM).

---

## 2. Technology Stack

### Monorepo & Build Tooling
| Tool / Technology | Version / Specification | Purpose |
| :--- | :--- | :--- |
| **pnpm** | `11.5.2` (requires `>= 9.0.0`) | Fast, disk space efficient package manager |
| **Turborepo** | `^2.4.4` / `2.11.10` | High-performance monorepo build orchestration with caching |
| **Node.js** | `>= 20.0.0` (Node 22 LTS recommended) | JavaScript runtime |
| **Docker & Docker Compose** | Multi-stage Dockerfiles | Containerized dev/prod deployment |

### Frontend Application (`apps/web`)
| Tool / Technology | Version / Specification | Purpose |
| :--- | :--- | :--- |
| **Next.js** | `15.2.0` (App Router) | React server/client application framework |
| **React** | `19.0.0` | UI component library |
| **Tailwind CSS** | `^4.0.9` (`@tailwindcss/postcss`) | Utility-first styling engine (Tailwind v4) |
| **Lucide React** | `^0.475.0` | SVG UI icons |
| **next-themes** | `^0.4.6` | Dark / light / system theme provider |
| **Vitest** | `^3.0.6` (with `jsdom`, `@testing-library/react`) | Client-side unit and integration testing |
| **TypeScript** | `^5.7.3` | Strict static typing |

### Backend API Application (`apps/api`)
| Tool / Technology | Version / Specification | Purpose |
| :--- | :--- | :--- |
| **Python** | `>= 3.12` (Python 3.12+ / 3.13) | Backend language runtime |
| **uv** | Astral `uv` package manager | Fast Python dependency resolver and virtual environment manager |
| **FastAPI** | `>= 0.115.0` | Modern, asynchronous REST API framework |
| **Uvicorn** | `>= 0.34.0` | ASGI web server |
| **Pydantic** | `>= 2.10.0` (Pydantic v2) | Request/response schema validation |
| **PyPDF & Pillow** | `pypdf>=6.21.0`, `pillow>=11.0.0` | PDF spatial coordinate extraction & raster parsing |
| **Playwright** | `>= 1.49.0` | Headless browser automation for intranet portal scraping |
| **HTTPX & BeautifulSoup4** | `httpx>=0.28.0`, `beautifulsoup4>=4.12.0` | HTTP client and HTML scraping |
| **PyJWT & Cryptography** | `pyjwt>=2.10.0`, `cryptography>=43.0.0` | JWT token issuing and cryptographic hashing |
| **Werkzeug** | `>= 3.1.0` | Secure password hashing (`generate_password_hash`, `check_password_hash`) |
| **Ruff** | `>= 0.9.0` | Extremely fast Python linter and formatter |
| **Pytest** | `>= 8.3.0` | Automated backend testing framework |

### Shared Packages (`packages/*`)
| Package | Description |
| :--- | :--- |
| `@repo/api-client` | Auto-generated type-safe API client (`openapi-typescript` + `openapi-fetch`) consuming FastAPI's `openapi.json` |
| `@repo/typescript-config` | Shared TypeScript base (`base.json`) and Next.js (`nextjs.json`) compiler configurations |
| `@repo/eslint-config` | Shared ESLint 9 Flat Config (`base.js`, `next.js`) with Prettier integration |

### Database & Storage
| Component | Specification |
| :--- | :--- |
| **Engine** | SQLite 3 via Python `sqlite3` standard library |
| **File Location** | `data/automate.db` |
| **Concurrency Mode** | WAL (Write-Ahead Logging) mode (`PRAGMA journal_mode = WAL`) |
| **Integrity** | Foreign keys enforced (`PRAGMA foreign_keys = ON`) |

---

## 3. Project Architecture

The repository is organized as a unified full-stack monorepo with separation of concerns:

```
                                  +---------------------------------------+
                                  |         Browser / Client User         |
                                  +---------------------------------------+
                                                     |
                                                     | HTTP / HTTPS (Port 3000)
                                                     v
                                  +---------------------------------------+
                                  |           Next.js 15 (Web)            |
                                  |    - App Router, Tailwind v4, React 19|
                                  |    - Edge-compatible Auth Middleware  |
                                  |    - Next.js Rewrites: /api/* ------> |
                                  +---------------------------------------+
                                                     |
                          (Internal proxy rewrites / direct fetch: Port 8000)
                                                     v
                                  +---------------------------------------+
                                  |           FastAPI (API Engine)        |
                                  |    - Auth / JWT Session Management    |
                                  |    - PDF Spatial Form Parser Engine   |
                                  |    - Hospital SSO & Playwright Scraper|
                                  |    - AD Username & Password Gen       |
                                  +---------------------------------------+
                                           |                     |
                   Direct SQLite Read/Write|                     | External SSO / Intranet
                                           v                     v
                           +----------------------+   +-----------------------------+
                           |  data/automate.db    |   | Paolo / Phyathai Portals    |
                           |  (WAL SQLite DB)     |   | https://automate.*.com      |
                           +----------------------+   +-----------------------------+
```

### Key Architectural Characteristics
- **API Proxy Architecture:** Next.js uses URL rewrites (`next.config.ts`) mapping `/api/:path*` directly to `API_URL` (default `http://127.0.0.1:8000/api/:path*`), eliminating cross-origin browser issues while allowing httpOnly cookie sharing between frontend and backend.
- **End-to-End Type Safety:** When API routes or Pydantic schemas change in `apps/api`, running `pnpm generate:client` exports `openapi.json` and updates `packages/api-client/src/schema.d.ts`. Next.js consumes `@repo/api-client` with full IntelliSense and zero manual type synchronization.
- **Dual Authentication Token Architecture:** Employs an access token (short-lived, 5 minutes default) and refresh token (long-lived, 7 days default) stored in httpOnly, SameSite cookies as well as client local storage, backed by SQLite session and token-revocation tables.

---

## 4. Directory Structure

```
automate-monorepo/
├── .github/                     # (Optional CI/CD workflows directory)
├── .dockerignore                # Container build exclusions
├── .gitignore                   # Monorepo git ignore patterns
├── docker-compose.yml           # Multi-container orchestration (web + api)
├── package.json                 # Monorepo root package manifest
├── pnpm-lock.yaml               # Pnpm lockfile
├── pnpm-workspace.yaml          # Pnpm workspace definition (apps/*, packages/*)
├── README.md                    # Primary human-facing documentation
├── turbo.json                   # Turborepo task pipeline configuration
├── data/
│   ├── .gitignore               # Excludes SQLite database files from git
│   └── automate.db              # Active SQLite database (WAL mode)
├── apps/
│   ├── api/                     # FastAPI Backend Service
│   │   ├── Dockerfile           # Multi-stage Astral uv Dockerfile
│   │   ├── package.json         # Workspace package manifest for Turbo integration
│   │   ├── pyproject.toml       # Python dependencies, Ruff, & Pytest configs
│   │   ├── uv.lock              # Astral uv deterministic lockfile
│   │   ├── openapi.json         # Exported OpenAPI 3.1 specification
│   │   ├── app/
│   │   │   ├── __init__.py
│   │   │   ├── config.py        # Centralized configuration & environment loader
│   │   │   ├── database.py      # SQLite connection, DDL schema, & CRUD queries
│   │   │   ├── dependencies.py  # FastApi auth dependencies & RBAC guards
│   │   │   ├── form_parser.py   # Universal PDF coordinate & PUA Thai extractor
│   │   │   ├── main.py          # FastAPI application entrypoint, CORS, error handlers
│   │   │   ├── seed.py          # Database schema init & default RBAC account seeder
│   │   │   ├── routers/
│   │   │   │   ├── auth.py      # /api/v1/auth (login, refresh, logout, me, change-password)
│   │   │   │   ├── export.py    # /api/v1/exports (CSV export with UTF-8 BOM)
│   │   │   │   ├── requests.py  # /api/v1/requests (CRUD, status toggle, username candidates)
│   │   │   │   ├── sync.py      # /api/v1/sync (job dispatcher, status polling, SSE stream)
│   │   │   │   ├── upload.py    # /api/v1/uploads (multipart PDF upload & batch parsing)
│   │   │   │   └── users.py     # /api/v1/users (Admin-only RBAC user management)
│   │   │   ├── schemas/
│   │   │   │   ├── common.py    # Envelope models (ApiResponse[T], ApiErrorResponse, ApiMeta)
│   │   │   │   ├── auth.py      # LoginRequest, TokenData, UserInfo schemas
│   │   │   │   ├── request.py   # CandidatesData, StatusUpdateData, RequestRecord schemas
│   │   │   │   ├── sync.py      # SyncRequest, SyncScopeItem, SyncEventData schemas
│   │   │   │   ├── upload.py    # UploadResultData schemas
│   │   │   │   └── user.py      # UserResponse, UserCreateRequest, UserUpdateRequest
│   │   │   └── services/
│   │   │       ├── paolo_sync_service.py # Playwright & HTTPX hospital scraper
│   │   │       └── sync_jobs.py          # Single-threaded background job manager
│   │   ├── scripts/
│   │   │   ├── export_openapi.py         # Exports app.openapi() to openapi.json
│   │   │   └── test_paolo_sync.py        # CLI diagnostic runner for hospital scraper
│   │   └── tests/
│   │       ├── test_auth.py              # JWT, cookie, session revocation tests
│   │       ├── test_form_parser.py       # PDF spatial text & Thai PUA normalization tests
│   │       ├── test_main.py              # Health check & standard envelope tests
│   │       ├── test_requests.py          # Candidate generation & request CRUD tests
│   │       └── test_sync.py              # Scopes, HTML extraction, and job manager tests
│   └── web/                     # Next.js 15 Frontend
│       ├── Dockerfile           # Standalone Next.js multi-stage build
│       ├── package.json         # Workspace package manifest
│       ├── next.config.ts       # Standalone build settings and API rewrites
│       ├── middleware.ts        # Route guard: JWT cookie decoding & redirection
│       ├── postcss.config.mjs   # Tailwind CSS v4 PostCSS plugin setup
│       ├── tsconfig.json        # Next.js TypeScript config (extends @repo/typescript-config)
│       ├── vitest.config.ts     # Vitest configuration for React testing
│       ├── vitest.setup.ts      # Test setup: @testing-library/jest-dom matchers
│       ├── app/
│       │   ├── globals.css      # Tailwind v4 theme directives & root variables
│       │   ├── layout.tsx       # Root HTML shell, fonts, ThemeProvider
│       │   ├── not-found.tsx    # 404 handler
│       │   ├── (app)/           # Protected Application Layout Group
│       │   │   ├── layout.tsx   # Sidebar, Header, SidebarProvider wrapper
│       │   │   ├── (root)/page.tsx        # Dashboard (KPI cards + Recent requests)
│       │   │   ├── requests/page.tsx      # Paginated request table, search, modals
│       │   │   ├── requests/[ref_no]/page.tsx      # Request details & PowerShell generator
│       │   │   ├── requests/[ref_no]/view/page.tsx # Alias view route
│       │   │   ├── settings/page.tsx      # System settings configuration view
│       │   │   └── users/page.tsx         # Admin RBAC user management view
│       │   └── (auth)/          # Authentication Layout Group
│       │       ├── login/page.tsx         # User authentication form
│       │       └── change-password/page.tsx # Mandatory/voluntary password change form
│       ├── components/
│       │   ├── Header.tsx       # App bar with user details, theme switcher, logout
│       │   ├── Sidebar.tsx      # Navigation drawer with collapsible state
│       │   ├── KpiCards.tsx     # KPI metrics dashboard cards
│       │   ├── RecentRequestsTable.tsx    # Dashboard recent records table
│       │   ├── RequestsTable.tsx          # Full requests table with search and pagination
│       │   ├── ResetPasswordModal.tsx     # Admin temporary password reset modal
│       │   ├── SyncModal.tsx    # Portal synchronization runner & live log modal
│       │   ├── UploadModal.tsx  # Multi-PDF drag-and-drop upload modal
│       │   ├── UserFormModal.tsx# User create/edit modal
│       │   ├── ThemeToggle.tsx  # Dark / Light mode toggle
│       │   ├── Providers.tsx    # ThemeProvider and application context wrappers
│       │   └── ui/              # Atom components (Alert, Badge, Button, Card, Input, Modal, ToggleSwitch)
│       ├── context/
│       │   ├── AuthContext.tsx  # React auth state, silent refresh, login/logout handlers
│       │   └── SidebarContext.tsx # Sidebar collapsed/expanded state
│       ├── lib/
│       │   ├── adscript.ts      # Active Directory & Exchange PowerShell script generators
│       │   ├── api.ts           # Centralized HTTP client, error handler, silent refresh
│       │   ├── password.ts      # Policy-compliant password generator & validator
│       │   └── username.ts      # Client-side username candidate generation algorithms
│       ├── tests/
│       │   ├── adscript.test.ts # PowerShell generation & title-stripping tests
│       │   ├── middleware.test.ts # JWT expiration & route redirection tests
│       │   ├── page.test.tsx    # Dashboard rendering & KPI tests
│       │   ├── password.test.ts # Password rules & ambiguity tests
│       │   └── username.test.ts # Candidate ranking & fallback tests
│       └── types/
│           └── index.ts         # TypeScript data contracts & interfaces
└── packages/
    ├── api-client/              # Generated TypeScript API client
    │   ├── package.json
    │   ├── src/
    │   │   ├── index.ts         # Client factory (`createApiClient`)
    │   │   └── schema.d.ts      # Auto-generated OpenAPI typings
    ├── eslint-config/           # Shared ESLint configurations
    │   ├── package.json
    │   ├── base.js              # Base JavaScript/TypeScript flat config
    │   └── next.js              # Next.js flat config
    └── typescript-config/       # Shared TypeScript configurations
        ├── package.json
        ├── base.json            # Base strict ES2022 compiler options
        └── nextjs.json          # Specialized Next.js compiler options
```

---

## 5. Core Modules and Responsibilities

### 1. Form Parser Engine (`apps/api/app/form_parser.py`)
- **Purpose:** Extracts structured hospital request data from Thai PDF request forms ("แบบฟอร์มขอใช้บริการระบบเทคโนโลยีสารสนเทศ").
- **Key Mechanics:**
  - **Thai PUA Normalization:** Translates Private Use Area (PUA) Unicode glyphs (`0xF700`–`0xF71A`, commonly generated by Thai hospital PDF printers) into canonical Thai consonants and tone marks.
  - **Dynamic Spatial Analysis:** Evaluates bounding box coordinates to pair field labels with form values across arbitrary page counts without hardcoded indices.
  - **Checkbox Extraction:** Accurately recognizes check glyphs (`✓`, `✔`, `☑`, `\uf00c`, `[x]`) to determine access entitlements (`Domain Phyathai (AD)`, `Internet`, `External Web App`, `E-mail`, `VPN`).
  - **16 Standard Thai Columns:** Standardizes all parsed outputs to match exact Thai business keys.

### 2. Paolo & Phyathai Intranet Sync Service (`apps/api/app/services/paolo_sync_service.py` & `sync_jobs.py`)
- **Purpose:** Automates scraping and ingestion of requests directly from hospital intranets.
- **Key Mechanics:**
  - Connects to `https://automate.paolohospital.com` and `https://automate.phyathai.com` via OIDC Single Sign-On.
  - Crawls `/th/Task/MyTask` endpoints for tasks in specific hospital scopes (`phyathai`, `paolo`, `prasit`, `all`).
  - Uses Playwright in a dedicated background worker thread with `WindowsProactorEventLoopPolicy` to eliminate Windows-specific async loop conflicts.
  - Enforces polite crawling delays (`PAOLO_MIN_DELAY`, `PAOLO_MAX_DELAY`, batch cooldowns) to prevent Cloudflare rate-limiting or anti-bot blocks.
  - Detects Cloudflare challenge markers and raises `SyncBlockedError` when rate-limited.
  - Executes as an asynchronous background job (`SyncJobManager`), allowing the client to poll state or stream progress without blocking web server threads.

### 3. Active Directory & Mailbox Script Generator (`apps/web/lib/adscript.ts`)
- **Purpose:** Generates PowerShell scripts for system administrators to provision AD user objects and Exchange mailboxes.
- **Key Mechanics:**
  - **Title Stripping Engine:** Recursively eliminates chained academic, military, and medical honorifics (e.g. `Adjunct Assoc.Prof.Dr.`, `Pol.Gen.`, `Clinical Prof. Dr.`) and suffixes (`M.D.`, `Ph.D.`) from Thai/English names without corrupting valid names like "Drew" or "Missy".
  - **Branch Registry (`BRANCH_REGISTRY`):** Contains exact Active Directory OUs, forest mappings, Exchange target OUs, and default Distribution Groups for all hospital branches (`PT1`, `PT2`, `PT3`, `PTS`, `PTN`, `PTW`, `PTP`, `PLC`, `PLS`, `PLR`, `PLK`).
  - **AD Script (`generateAdScript`):** Produces `New-ADUser` commands with sanitised strings, explicit target OU, proxy group assignment (`Proxy-General`), and account parameters.
  - **Exchange / Hybrid Script (`generateExchangeHybridScript` / `generateEmailScript`):** Generates `Enable-RemoteMailbox` or on-premise Exchange provisioning commands with remote routing address (`@pytpl.mail.onmicrosoft.com`).

### 4. Username & Password Utilities (`apps/web/lib/username.ts` & `password.ts`)
- **Candidate Generation Rules:**
  1. `Round 1`: `first_name` (up to 9 chars) + `_` + `last_name` (first 3 chars) e.g., `john_doe`.
  2. `Round 2 to N`: `first_name` + `_` + `last_name` (first 2 chars) + `4th`, `5th`, `6th`... character e.g., `john_doa`, `john_dos`.
  3. `Round N+1+`: `first_name` + `_` + `last_name[:len]` for lengths >= 4 e.g., `john_doea`.
  4. Fallback: Employee ID or `user.gen`.
- **Password Rules:** Minimum 8 characters, at least 1 uppercase, 1 lowercase, 1 digit (2-9), 1 special character (`@` or `#`), no ambiguous characters (`i`, `I`, `1`, `o`, `O`, `0`, `l`), no duplicate characters, and always begins with an alphabetic letter.

---

## 6. Application Workflow and Data Flow

### Request Ingestion & Life Cycle
```
[User Action: Upload PDF or Trigger Sync]
                   │
                   ├──> PDF Upload: Handled by `/api/v1/uploads`
                   │    │
                   │    └──> Parse PDF spatial layout & Thai PUA -> Extract 16 Thai columns
                   │
                   └──> Portal Sync: Handled by `/api/v1/sync/jobs`
                        │
                        └──> Playwright/HTTPX fetches HTML/PDF -> Extracts records
                   │
                   v
     [Save to SQLite `user_requests`]
     (Upsert keyed by `ref_no` with natural sort index)
                   │
                   v
     [Request Management in UI (`/requests`)]
     - View paginated requests
     - Toggle status (`pending` <-> `completed`)
     - Open detail page (`/requests/[ref_no]`)
                   │
                   v
     [Provisioning Automation (`/requests/[ref_no]`)]
     - System auto-generates username candidates
     - System generates compliant initial password
     - System maps hospital branch -> Generates PowerShell scripts
     - Admin copies script & executes in Active Directory / Exchange
                   │
                   v
     [Export Data (`/api/v1/exports`)]
     - Exports all records to UTF-8 BOM CSV for reporting
```

---

## 7. API and Database Architecture

### REST API Specifications
All API endpoints follow standardized REST envelopes adhering to Postman REST API Best Practices.

#### Standard Success Envelope
```json
{
  "success": true,
  "data": { ... },
  "meta": {
    "page": 1,
    "limit": 20,
    "total": 150,
    "total_pages": 8,
    "columns": ["Ref No", "ประเภทการขอ", "..."]
  }
}
```

#### Standard Error Envelope
```json
{
  "success": false,
  "error": {
    "code": "NOT_FOUND",
    "message": "Request record not found for Ref No: ITUPTP-26-00499",
    "details": null
  }
}
```

### Complete API Route Reference

| Method | Endpoint | Access Level | Description |
| :--- | :--- | :--- | :--- |
| `GET` | `/health` | Public | Root Docker container healthcheck |
| `GET` | `/api/health`, `/api/v1/health` | Public | API healthcheck with version payload |
| `POST` | `/api/v1/auth/login` | Public | Authenticates user; returns tokens & sets cookies |
| `POST` | `/api/v1/auth/refresh` | Public / Cookie | Rotates refresh token and issues new access token |
| `POST` | `/api/v1/auth/logout` | Authenticated | Revokes session & clears cookies |
| `GET` | `/api/v1/auth/me` | Authenticated | Returns current authenticated user profile |
| `POST` | `/api/v1/auth/change-password` | Authenticated | Updates current user password |
| `GET` | `/api/v1/requests` | Authenticated | Lists requests with pagination, sorting, and search |
| `GET` | `/api/v1/requests/{ref_no}` | Authenticated | Retrieves single request detail |
| `PATCH`| `/api/v1/requests/{ref_no}/status` | Admin, Operator | Toggles status (`pending` / `completed`) |
| `GET` | `/api/v1/requests/{ref_no}/candidates` | Authenticated | Generates username candidates for request |
| `DELETE`| `/api/v1/requests/{ref_no}` | Admin only | Deletes single request by Ref No |
| `DELETE`| `/api/v1/requests` | Admin only | Clears all user request records |
| `POST` | `/api/v1/uploads` | Admin, Operator | Uploads and parses one or more PDF request forms |
| `GET` | `/api/v1/sync/scopes` | Admin, Operator | Returns available hospital sync scopes |
| `POST` | `/api/v1/sync/jobs` | Admin, Operator | Starts an async portal synchronization job |
| `GET` | `/api/v1/sync/jobs/current` | Admin, Operator | Polls current/latest running sync job status |
| `GET` | `/api/v1/sync/jobs/{job_id}` | Admin, Operator | Polls specific sync job status |
| `POST` | `/api/v1/sync/paolo` | Admin, Operator | Server-Sent Events (SSE) stream for sync progress |
| `GET` | `/api/v1/exports` | Authenticated | Downloads CSV report (UTF-8 BOM) |
| `GET` | `/api/v1/users` | Admin only | Lists all registered system users |
| `POST` | `/api/v1/users` | Admin only | Creates a new system user |
| `PUT` | `/api/v1/users/{user_id}` | Admin only | Updates user profile and active status |
| `POST` | `/api/v1/users/{user_id}/reset-password` | Admin only | Sets temporary password for a user |
| `DELETE`| `/api/v1/users/{user_id}` | Admin only | Deletes user (prevents deleting last Admin) |

### Database Schema (SQLite)

```sql
-- 1. User Requests
CREATE TABLE IF NOT EXISTS user_requests (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    ref_no TEXT UNIQUE,
    req_type TEXT DEFAULT '',
    name_th TEXT DEFAULT '',
    name_en TEXT DEFAULT '',
    employee_id TEXT DEFAULT '',
    citizen_id TEXT DEFAULT '',
    position TEXT DEFAULT '',
    department_affil TEXT DEFAULT '',
    division TEXT DEFAULT '',
    department TEXT DEFAULT '',
    ad_account TEXT DEFAULT '',
    email_account TEXT DEFAULT '',
    ext_web_app TEXT DEFAULT '',
    internet_account TEXT DEFAULT '',
    vpn_account TEXT DEFAULT '',
    additional_info TEXT DEFAULT '',
    hospital TEXT DEFAULT '',
    status TEXT DEFAULT 'pending',
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS idx_ref_no ON user_requests(ref_no);

-- 2. System Users (RBAC)
CREATE TABLE IF NOT EXISTS system_users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    username TEXT UNIQUE NOT NULL,
    password_hash TEXT NOT NULL,
    full_name TEXT DEFAULT '',
    role TEXT NOT NULL CHECK(role IN ('admin', 'operator', 'audit')),
    must_change_password INTEGER DEFAULT 1,
    is_active INTEGER DEFAULT 1,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS idx_users_username ON system_users(username);

-- 3. User Sessions
CREATE TABLE IF NOT EXISTS user_sessions (
    id TEXT PRIMARY KEY,
    user_id INTEGER NOT NULL REFERENCES system_users(id),
    device_info TEXT DEFAULT '',
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    expires_at TIMESTAMP NOT NULL,
    revoked_at TIMESTAMP,
    status TEXT NOT NULL DEFAULT 'active'
);
CREATE INDEX IF NOT EXISTS idx_user_sessions_user_id ON user_sessions(user_id);
CREATE INDEX IF NOT EXISTS idx_user_sessions_status ON user_sessions(status);

-- 4. Refresh Tokens (Rotation & Revocation)
CREATE TABLE IF NOT EXISTS refresh_tokens (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    session_id TEXT NOT NULL REFERENCES user_sessions(id),
    token_hash TEXT NOT NULL UNIQUE,
    expires_at TIMESTAMP NOT NULL,
    revoked_at TIMESTAMP,
    replaced_by_token_id INTEGER REFERENCES refresh_tokens(id)
);
CREATE INDEX IF NOT EXISTS idx_refresh_tokens_hash ON refresh_tokens(token_hash);
CREATE INDEX IF NOT EXISTS idx_refresh_tokens_session_id ON refresh_tokens(session_id);
```

---

## 8. Authentication and Authorization

### Role-Based Access Control (RBAC)
The system enforces 3 discrete roles:
1. **`admin`**: Full administrative privileges. Can create/delete/modify system users, reset passwords, clear all requests, toggle statuses, and trigger sync/uploads. (Guard prevents deleting or deactivating the last remaining administrator).
2. **`operator`**: Day-to-day operations. Can upload PDFs, trigger intranet synchronization, toggle request statuses, generate scripts, and view records. Cannot manage system users.
3. **`audit`**: Read-only auditor role. Can view dashboards, inspect request records, and export reports. Cannot modify data or trigger write operations.

### JWT Session Lifecycle & Silent Refresh
1. **Login:** Server verifies credentials, initializes a session in `user_sessions`, generates an `access_token` (expires in 5 minutes) and a `refresh_token` (expires in 7 days), stores the SHA-256 hash of the refresh token in `refresh_tokens`, and sets both tokens as `httpOnly`, `SameSite=Lax` cookies.
2. **Middleware Guard (`apps/web/middleware.ts`):** Edge-compatible check decodes JWT payload timestamp without external cryptographic libraries. If both access and refresh tokens are missing or expired, redirects to `/login?from=<pathname>`. If valid, permits route entry.
3. **Client Silent Refresh (`apps/web/lib/api.ts` & `AuthContext.tsx`):**
   - The wrapper `authFetch` intercepts `401 Unauthorized` responses.
   - Triggers `requestRefreshToken()` with deduplication promise lock (`refreshPromise`) so parallel requests share a single refresh call.
   - Refreshes token via `/api/v1/auth/refresh` using cookie or stored token.
   - Rotates the refresh token (previous token is marked revoked and linked to the new token ID).
   - Retries original request with new token.

---

## 9. Configuration and Environment Variables

The backend dynamically checks for `.env` at the monorepo root or `apps/api/.env` via `app/config.py:load_env()`.

### Backend Environment Variables (`apps/api`)
| Variable | Default Value | Description |
| :--- | :--- | :--- |
| `SECRET_KEY` | `automate-secure-session-key-2026` | Secret key for signing JWT tokens |
| `ACCESS_TOKEN_EXPIRE_MINUTES` | `5` | Lifespan of JWT access tokens in minutes |
| `REFRESH_TOKEN_EXPIRE_DAYS` | `7` | Lifespan of refresh tokens in days |
| `AUTOMATE_DB_PATH` | `<root>/data/automate.db` | Absolute or relative path to SQLite database |
| `ADMIN_USERNAME` | `admin` | Initial default admin username |
| `ADMIN_PASSWORD` | `Admin@Automate2026` | Initial default admin password |
| `PAOLO_BASE_URL` | `https://automate.paolohospital.com` | Base URL of Paolo hospital intranet |
| `PAOLO_AUTH_URL` | `https://automate-auth.phyathai.com` | Authentication URL for Phyathai/Paolo SSO |
| `PAOLO_USERNAME` | `""` | Service employee ID for auto-sync |
| `PAOLO_PASSWORD` | `""` | Service password for auto-sync |
| `PAOLO_MIN_DELAY` | `2.0` | Minimum delay in seconds between crawled rows |
| `PAOLO_MAX_DELAY` | `5.0` | Maximum delay in seconds between crawled rows |
| `PAOLO_BATCH_SIZE` | `10` | Rows to crawl before executing cooldown |
| `PAOLO_BATCH_COOLDOWN` | `20.0` | Cooldown period in seconds between batches |
| `PAOLO_MAX_ITEMS` | `50` | Maximum items crawled per sync run (0 = unlimited) |
| `PAOLO_SKIP_EXISTING` | `true` | Skip downloading PDFs for records already in DB |
| `PAOLO_AUTO_SYNC_MINUTES` | `0` | Scheduled background sync frequency (0 = disabled) |
| `PAOLO_AUTO_SYNC_SCOPE` | `all` | Target hospital scope for background sync |

### Frontend Environment Variables (`apps/web`)
| Variable | Default Value | Description |
| :--- | :--- | :--- |
| `API_URL` | `http://127.0.0.1:8000` | Backend API target for Next.js proxy rewrites |
| `PORT` | `3000` | HTTP listening port for Next.js web service |
| `BUILD_STANDALONE` | `undefined` (`true` in Docker) | Triggers Next.js standalone container output |
| `NODE_ENV` | `development` / `production` | Application execution environment |

---

## 10. Development Setup

### System Prerequisites
- **Node.js:** `>= 20.0.0` (Node 22 LTS recommended)
- **pnpm:** `>= 9.0.0` (Repository configured with `pnpm@11.5.2`)
- **Python:** `>= 3.12`
- **uv:** Latest version from [Astral](https://github.com/astral-sh/uv)

### Initial Setup Steps
```bash
# 1. Clone repository and navigate to root
cd automate-monorepo

# 2. Install monorepo Node dependencies
pnpm install

# 3. Synchronize Python virtual environment and dependencies
pnpm --filter @repo/api build

# 4. Generate TypeScript client from FastAPI OpenAPI specification
pnpm generate:client

# 5. Seed default admin, operator, and audit users (and initial DB schema)
pnpm --filter @repo/api seed

# 6. Start both frontend and backend concurrently in development mode
pnpm dev
```

- **Frontend Application:** `http://localhost:3000`
- **FastAPI Documentation (Swagger UI):** `http://localhost:8000/docs`
- **FastAPI Alternative Docs (ReDoc):** `http://localhost:8000/redoc`

### Default Seeded Accounts
| Username | Default Password | Role |
| :--- | :--- | :--- |
| `admin` | `Admin@Automate2026` | Administrator (must change password on first login) |
| `operator` | `Operator@Automate2026` | Operations Staff |
| `audit` | `Audit@Automate2026` | Audit Staff |

---

## 11. Common Development Commands

### Monorepo-Wide Commands (Turborepo)
| Command | Action |
| :--- | :--- |
| `pnpm dev` | Start all applications concurrently in watch mode |
| `pnpm build` | Build all packages and applications |
| `pnpm test` | Execute test suites across all workspaces (`pytest` + `vitest`) |
| `pnpm lint` | Run linter across all workspaces (`ruff` + `eslint`) |
| `pnpm check-types` | Typecheck all TypeScript codebases |
| `pnpm format` | Reformat all code using Prettier and Ruff |
| `pnpm format:check` | Check code formatting without applying changes |
| `pnpm generate:client` | Export OpenAPI from FastAPI and regenerate client typings |

### Backend Specific Commands (`apps/api`)
```bash
# Run backend development server directly
pnpm --filter @repo/api dev

# Run pytest unit and integration tests
pnpm --filter @repo/api test

# Run ruff check and format check
pnpm --filter @repo/api lint

# Auto-format python code with ruff
pnpm --filter @repo/api format

# Seed default database accounts
pnpm --filter @repo/api seed

# Export OpenAPI schema directly
pnpm --filter @repo/api export:openapi
```

### Frontend Specific Commands (`apps/web`)
```bash
# Run web development server directly
pnpm --filter @repo/web dev

# Run vitest unit test suite
pnpm --filter @repo/web test

# Run ESLint check
pnpm --filter @repo/web lint

# Run TypeScript compiler check
pnpm --filter @repo/web check-types
```

### Docker Commands
```bash
# Build and launch all containers
docker compose up --build

# Run in detached mode
docker compose up -d

# View container logs
docker compose logs -f

# Terminate containers
docker compose down
```

---

## 12. Coding Standards and Conventions

### 1. TypeScript & React
- **App Router Paradigm:** Keep client boundaries clear. Only mark components with `"use client"` when state, hooks (`useEffect`, `useState`), or browser APIs are required.
- **Styling with Tailwind CSS v4:** Never import arbitrary CSS modules. Use standard Tailwind utility classes.
- **Icons:** Use `lucide-react` icons. Maintain visual consistency (sizes `w-4 h-4`, `w-5 h-5`).
- **Naming Conventions:**
  - Components: `PascalCase.tsx` (e.g. `RequestsTable.tsx`, `UserFormModal.tsx`).
  - Utilities / Libs: `camelCase.ts` (e.g. `adscript.ts`, `username.ts`, `password.ts`).
  - Contexts: `PascalCase.tsx` (e.g. `AuthContext.tsx`, `SidebarContext.tsx`).
- **Shared Packages:** Never duplicate TypeScript configurations. Always extend `@repo/typescript-config`.

### 2. Python & FastAPI
- **Formatting & Style:** Adhere strictly to Ruff standards (line length 88, py312 target). Rules selected: `E`, `F`, `I` (isort), `UP` (pyupgrade), `B` (bugbear).
- **Naming Conventions:**
  - Modules & Scripts: `snake_case.py`.
  - Pydantic Models: `PascalCase`.
  - Database Columns / Dictionary Keys: The database uses the exact 16 Thai keys for business logic consistency (e.g. `ชื่อผู้ขอ (ภาษาไทย)`).
- **Generic Schemas:** Leverage Python 3.12 generic typing syntax `class ApiResponse[T](BaseModel):`.
- **Response Consistency:** Always return `api_success(data=...)` or raise `HTTPException` mapped through custom exception handlers. Never return raw un-enveloped dicts.

### 3. Monorepo Dependency Rules
- Always use `workspace:*` when referencing internal packages (`@repo/api-client`, `@repo/eslint-config`, `@repo/typescript-config`).
- Manage root dev dependencies via `pnpm add -D <pkg> -w`.

---

## 13. Testing Guidelines

### Testing Infrastructure
- **Backend Testing:** `pytest` + FastAPI `TestClient` (via `httpx`).
  - Location: `apps/api/tests/`
  - Tests verify health endpoints, standard response envelope compliance, JWT authentication, cookie attributes, session rotation, Thai PUA text normalization, title stripping, and candidate generation.
  - When writing database tests, always use isolated temporary databases (`tmp_path`) to prevent mutating `data/automate.db`.
- **Frontend Testing:** `vitest` + `@testing-library/react` + `jsdom`.
  - Location: `apps/web/tests/`
  - Tests verify title stripping, candidate ordering, password policy compliance, and Next.js middleware JWT redirects.
  - Wrap any asynchronous React updates in `act(...)` or `waitFor(...)` to avoid test warnings.

---

## 14. Error Handling and Logging

### FastAPI Error Handling Philosophy
- FastAPI global exception handlers in `app/main.py` intercept both `HTTPException` and `RequestValidationError`.
- Errors are normalized into the standard `ApiErrorResponse` schema:
  - `400`: `BAD_REQUEST`
  - `401`: `UNAUTHORIZED`
  - `403`: `FORBIDDEN`
  - `404`: `NOT_FOUND`
  - `409`: `CONFLICT`
  - `422`: `VALIDATION_ERROR` (includes Pydantic error details list)
  - `500`: `INTERNAL_SERVER_ERROR`
- Duplicate top-level keys like `detail` or `status` are strictly omitted from response envelopes.

### Logging Guidelines
- Backend services use standard `logging.getLogger("service_name")`.
- Sync jobs capture buffered string logs (up to 300 lines per job) in memory (`SyncJob.logs`) so the frontend modal can render real-time execution progress.
- Never log passwords, tokens, or plaintext medical request identities.

---

## 15. Security Guidelines

1. **Credentials & Secrets:**
   - Never commit `.env` files. Ensure `.env*` remains ignored by git.
   - Do not hardcode production credentials or hospital portal passwords in source code.
2. **Password Security:**
   - Password hashes are computed using Werkzeug's secure PBKDF2/scrypt implementation (`generate_password_hash`). Plaintext passwords must never be stored.
   - Initial passwords generated for Active Directory scripts must be treated as transient secrets and rotated upon first login.
3. **Cookie Attributes:**
   - Authentication cookies (`access_token`, `refresh_token`) must always be set with `HttpOnly=True`, `Path=/`, and appropriate `SameSite` policies (`Lax` for development/internal).
4. **Token Security:**
   - Refresh tokens are hashed using SHA-256 before persisting in the database.
   - Revoking a session immediately revokes all associated refresh tokens.
5. **Polite Intranet Scraping:**
   - Respect hospital network security. Abide by rate limits (`PAOLO_MIN_DELAY`, `PAOLO_BATCH_COOLDOWN`).
   - If Cloudflare challenge markers appear, the service must abort gracefully with `SyncBlockedError` and never attempt to brute force.

---

## 16. AI Agent Development Instructions

Future AI coding agents working on this codebase must adhere strictly to these operational instructions:

1. **Always Inspect Existing Implementations:** Before adding new utilities, endpoints, or components, inspect existing files in `apps/api/app/` and `apps/web/lib/`.
2. **Preserve End-to-End Type Safety:** Whenever you add or modify an endpoint or Pydantic model in `apps/api`, you **must** execute:
   ```bash
   pnpm generate:client
   pnpm check-types
   ```
   Do not manually duplicate API schema types in `apps/web/types`.
3. **Do Not Break Response Envelopes:** Every API endpoint must return `ApiResponse[T]` using `api_success()` or raise `HTTPException`. Tests specifically assert that duplicate top-level keys (`status`, `detail`) do not exist.
4. **Maintain Monorepo Boundaries:** Do not add external dependencies to individual workspaces when a shared package should own them. Shared TypeScript or ESLint configurations must remain in `packages/*`.
5. **Reuse Shared Components:** Use atom components from `apps/web/components/ui/` (`Button`, `Modal`, `Alert`, `Input`, `Badge`, `ToggleSwitch`, `Card`) rather than inventing raw unstyled elements.
6. **Preserve Thai 16-Column Compatibility:** The database and PDF parser rely on the exact 16 standard Thai column names. Do not arbitrarily rename or translate these database fields into English, as it will break CSV exports and PowerShell generator mappings.
7. **Verify Backward Compatibility:** Do not delete or rename existing endpoints or database columns without verifying consumers across both `apps/web` and automated scripts.
8. **Run Verification Commands:** Always run relevant verification commands after making code changes:
   ```bash
   pnpm check-types
   pnpm test
   pnpm lint
   ```
9. **Never Invent Environment Variables:** Check `app/config.py` and `next.config.ts` before assuming an environment variable exists. Document any newly added configuration variables.

---

## 17. Known Limitations and Technical Debt

1. **In-Memory Pagination & Sorting:**
   - In `apps/api/app/database.py:get_paginated_records()`, the function calls `get_all_records()`, loads all rows into Python memory, sorts them in Python, and slices them.
   - *Limitation:* For large datasets (>10,000 records), this causes unnecessary memory consumption and query overhead. It should eventually be transitioned to native SQL `LIMIT`, `OFFSET`, and `ORDER BY` with SQLite collation.
2. **Formatting Discrepancy in `sync_jobs.py`:**
   - `apps/api/app/services/sync_jobs.py` currently triggers a minor formatting flag under `uv run ruff format --check .` (line 154).
3. **Placeholder Settings View:**
   - `apps/web/app/(app)/settings/page.tsx` is currently a placeholder ("System settings and configurations will appear here."). Configuration settings are currently driven solely by `.env` variables without UI modification capabilities.
4. **Single-Node In-Memory Job Tracking:**
   - `SyncJobManager` stores running jobs in an in-memory dictionary.
   - *Limitation:* If the FastAPI server is restarted or scaled to multiple workers, active sync job state is not shared or persisted.
5. **No Migration Tooling (Alembic):**
   - Database schema migrations are performed via raw `CREATE TABLE IF NOT EXISTS` and `PRAGMA table_info` checks in `database.py:init_db()`.
   - *Limitation:* Adding complex constraints or column alterations in the future would benefit from standard migration tooling like Alembic.

---

## 18. Future Development Recommendations

### High Priority
- [ ] **SQL-Level Pagination:** Refactor `get_paginated_records()` in `apps/api/app/database.py` to use SQL `ORDER BY ... LIMIT ? OFFSET ?` rather than in-memory Python slicing.
- [ ] **Alembic Database Migrations:** Introduce Alembic for declarative, version-controlled SQLite schema migrations.
- [ ] **Ruff Format Alignment:** Run `uv run ruff format .` inside `apps/api` to resolve lint formatting warnings.

### Medium Priority
- [ ] **Persistent Job Queue:** Move `SyncJobManager` job states into SQLite (or Redis) so that long-running sync jobs survive backend restarts.
- [ ] **Implement System Settings Page:** Build out `/settings` UI to allow administrators to adjust crawler delays, batch sizes, and timeout settings dynamically.
- [ ] **Audit Trail Log Table:** Create an `audit_logs` table in SQLite to track which operator generated scripts, downloaded CSVs, or modified requests.

### Low Priority / Enhancements
- [ ] **Automated GitHub Actions CI:** Add a `.github/workflows/ci.yml` pipeline executing `pnpm check-types`, `pnpm test`, and `pnpm lint` on pull requests.
- [ ] **Direct Active Directory Integration:** Optionally integrate LDAP / Active Directory Web Services (ADWS) to test username collisions directly against the live domain controllers rather than relying solely on generated candidates.
