# AGENTS.md

# Agent Engineering Guidelines

## 1. Core Principles

These instructions define how AI agents must understand, modify, test, and maintain this project.

All agents must follow these principles:

1. **Understand Before Acting** — Inspect the existing implementation and architecture before making changes.
2. **Plan Before Implementing** — Establish a clear implementation plan before modifying project files.
3. **Respect Existing Architecture** — Follow established patterns and avoid unnecessary architectural changes.
4. **Control Scope** — Modify only files and components required by the task.
5. **Security First** — Preserve authentication, authorization, encryption, and audit requirements.
6. **Verify Everything** — Validate changes using appropriate tests and quality checks.
7. **Preserve Existing Work** — Never overwrite, discard, or silently modify unrelated user changes.

When instructions conflict, prioritize explicit user requirements, security constraints, and data integrity. Explain any conflict before proceeding.

---

## 2. Required Development Workflow

### 2.1 Task Assessment

Before implementation:

- Understand the requested requirement and expected outcome.
- Inspect the relevant source code, configuration, and dependencies.
- Identify affected components and potential side effects.
- Check whether existing utilities or implementations can be reused.
- Identify security, compatibility, and database implications.

Do not assume the existing implementation works as expected without inspecting it.

### 2.2 Git Branch Management

Create a dedicated branch before implementing changes.

Branch naming conventions:

| Prefix      | Purpose                                      |
| ----------- | -------------------------------------------- |
| `feat/`     | New functionality                            |
| `fix/`      | Bug fixes                                    |
| `refactor/` | Code restructuring without changing behavior |
| `perf/`     | Performance improvements                     |
| `test/`     | Test additions or corrections                |
| `docs/`     | Documentation changes                        |
| `style/`    | Formatting and style changes                 |
| `build/`    | Build system or dependency changes           |
| `ci/`       | CI/CD configuration changes                  |
| `chore/`    | Maintenance tasks                            |
| `revert/`   | Reverting previous changes                   |

Examples:

- `feat/request-approval`
- `fix/portal-sync-timeout`
- `refactor/request-service`
- `docs/api-documentation`

Rules:

- Inspect `git status` before creating a branch.
- Never switch branches in a way that risks losing existing uncommitted changes.
- Confirm the active branch before implementation.
- Do not implement changes on the current branch unless explicitly authorized.
- Do not amend, commit, push, merge, or force-push without explicit authorization.

### 2.3 Implementation Planning

For substantive implementation tasks, create a plan before modifying source code.

Plan location:

`.agents/plans/`

Naming convention:

`<task-name>_plan.md`

Each plan must include:

1. Objective and expected outcome.
2. Scope and requirements.
3. Affected files and components.
4. Implementation steps.
5. Dependencies and potential risks.
6. Verification and testing approach.
7. Acceptance criteria.

For minor documentation corrections, formatting, or trivial changes, a separate plan may be omitted when the scope is clear.

The plan must be updated if implementation reveals significant changes to the original scope.

### 2.4 Implementation

After completing the required preparation:

- Follow the approved implementation plan.
- Implement incrementally.
- Reuse existing project utilities and conventions.
- Keep changes focused and maintainable.
- Avoid unrelated modifications.
- Update the plan when necessary.

Do not silently expand the implementation scope.

### 2.5 Verification and Review

After implementation:

- Run relevant tests and quality checks.
- Review the complete Git diff.
- Check for unintended changes.
- Verify compatibility with existing functionality.
- Review security implications.
- Confirm that generated files are updated correctly.

Do not report completion until the applicable verification steps have been performed or their limitations clearly documented.

### 2.6 Completion Report

Every completed task must include:

- Summary of implemented changes.
- Important files modified or created.
- Verification commands executed.
- Test results.
- Skipped tests and reasons.
- Known issues or remaining limitations.

Do not claim successful verification when a command was not executed or failed.

---

## 3. Project Overview

**Automate** is a full-stack hospital IT request-management system for submitting, reviewing, and tracking access and account requests.

Supported request categories:

- `ad`
- `email`
- `internet`
- `webapp`
- `vpn`

Core capabilities:

- Request submission and approval workflows.
- PDF form parsing and information extraction.
- Synchronization with Paolo and Phyathai portals.
- Portal integration using `httpx` and `BeautifulSoup`.
- Role-Based Access Control (RBAC).
- Audit logging and activity tracking.
- Centralized request and account management.

Supported roles:

- `admin`
- `operator`
- `audit`

### 3.1 Repository Architecture

This project is a monorepo containing:

- Next.js frontend.
- FastAPI backend.
- Shared workspace packages.
- PostgreSQL database.
- Docker-based development and deployment configuration.

---

## 4. Technology Stack

### 4.1 Monorepo

- pnpm: `11.5.2`
- pnpm requirement: `>=11.0.0`
- Turborepo: `^2.11.10`
- Node.js: `>=20.9.0`
- Docker Node image: `node:26-alpine`

### 4.2 Frontend

Location: `apps/web/`

- Next.js: `^16.4.6`
- React: `^19.0.0`
- TypeScript: `^5.7.3`
- Tailwind CSS: `^4.0.9`
- TanStack React Query
- React Hook Form
- Zod
- openapi-fetch

### 4.3 Backend

Location: `apps/api/`

- Python: `>=3.12`
- FastAPI: `>=0.115.0`
- Pydantic: `>=2.10.0`
- psycopg: `>=3.2.0`
- psycopg-pool
- httpx
- BeautifulSoup4
- pypdf
- PyJWT
- cryptography

Python environment is managed using `uv` (`apps/api/pyproject.toml` and `apps/api/uv.lock`).

### 4.4 Database

- PostgreSQL 16
- Docker image: `postgres:16-alpine`
- Database access through psycopg.

### 4.5 Development Tools

- ESLint 9
- Prettier `^3.5.3`
- Ruff `>=0.9.0`
- Pytest `>=8.3.0`

---

## 5. Project Structure

```text
.
├── apps/
│   ├── web/
│   │   ├── app/
│   │   │   ├── (app)/
│   │   │   ├── (auth)/
│   │   │   └── api/
│   │   │       └── [...path]/
│   │   │           └── route.ts
│   │   ├── components/
│   │   └── lib/
│   │       └── api/
│   │           └── client.ts
│   │
│   └── api/
│       ├── app/
│       │   ├── routers/
│       │   ├── services/
│       │   ├── db/
│       │   ├── schemas/
│       │   ├── core/
│       │   ├── parsers/
│       │   └── worker.py
│       ├── scripts/
│       └── tests/
│
├── packages/
│   ├── api-client/
│   ├── ui/
│   ├── eslint-config/
│   └── typescript-config/
│
├── .agents/
│   └── plans/
│
├── .docker/
├── docker-compose.yaml
└── AGENTS.md
```

### 5.1 Important Directories

| Directory                     | Responsibility                  |
| ----------------------------- | ------------------------------- |
| `apps/web/`                   | Next.js frontend                |
| `apps/api/`                   | FastAPI backend                 |
| `packages/api-client/`        | Generated API client types      |
| `packages/ui/`                | Shared UI components            |
| `packages/eslint-config/`     | Shared ESLint configuration     |
| `packages/typescript-config/` | Shared TypeScript configuration |
| `.agents/plans/`              | Implementation plans            |
| `.docker/`                    | Docker configuration            |

Always inspect the actual repository structure before assuming a file exists.

---

## 6. Architecture & Design Principles

### 6.1 General Principles

- Follow existing architectural patterns.
- Prefer simple and maintainable implementations.
- Avoid unnecessary abstractions and overengineering.
- Separate responsibilities between layers.
- Keep business logic independent of presentation and infrastructure concerns.
- Reuse existing utilities and dependencies where appropriate.
- Avoid duplicated business logic.
- Preserve backward compatibility unless explicitly required otherwise.

### 6.2 Backend Architecture

Follow this responsibility separation:

`Router → Service → Database`

**Routers**

- Handle HTTP requests and responses.
- Perform request validation through schemas.
- Delegate business logic to services.
- Avoid implementing complex business logic directly.

**Services**

- Contain domain and business logic.
- Coordinate database operations and external integrations.
- Remain independent of FastAPI routing concerns where practical.

**Database**

- Contain SQL queries and database operations.
- Use psycopg for PostgreSQL access.
- Keep SQL operations within the designated database layer.

**Schemas**

- Define request and response structures.
- Use Pydantic models.
- Maintain consistent API contracts.

### 6.3 Worker Architecture

`apps/api/app/worker.py` is responsible for background processing.

The worker may import:

- `services/sync`
- `db`
- `queue`

The worker must never import:

- `fastapi`
- `routers/`

Keep background processing independent of the HTTP application lifecycle.

### 6.4 Frontend Architecture

- Use Next.js App Router.
- Follow existing `(app)` and `(auth)` route groups.
- Use colocated `_components/` for route-specific components.
- Keep reusable components in `apps/web/components/` or `@repo/ui`.
- Keep API wrappers in `apps/web/lib/api/`.
- Use `authFetch` and the existing token-refresh mechanism.
- Use React Query for server-state management where appropriate.
- Use React Hook Form and Zod for form handling and validation where appropriate.

### 6.5 API Communication

All browser API requests must use the same-origin reverse proxy:

`apps/web/app/api/[...path]/route.ts`

Do not bypass this proxy for browser requests because authentication cookies and token handling depend on it.

### 6.6 API Response Convention

Return `ApiResponse[T]` using:

`api_success()` from `apps/api/app/schemas/common.py`

Handle application errors using `AppError` subclasses from:

`apps/api/app/core/exceptions.py`

Do not introduce inconsistent response envelopes or ad-hoc error formats.

---

## 7. Coding Conventions

### 7.1 Python

Use Ruff with the existing project configuration.

- Line length: 88
- Target: Python 3.12
- Rules: `E`, `F`, `I`, `UP`, `B`
- Existing ignores: `E501`, `B008`, `B904`

Requirements:

- Use type annotations where appropriate.
- Prefer clear function and variable names.
- Keep functions focused on a single responsibility.
- Avoid unnecessary exception handling.
- Never silently suppress unexpected errors.

### 7.2 TypeScript

- Use TypeScript strict typing according to the existing configuration.
- Avoid `any` unless technically justified.
- Prefer explicit interfaces and types for public contracts.
- Avoid unnecessary type assertions.
- Reuse shared types and generated API definitions.
- Follow existing React and Next.js conventions.

### 7.3 Naming

Follow the established naming conventions of the surrounding code.

Do not rename existing public interfaces, API fields, database columns, or shared types without considering compatibility.

### 7.4 Formatting

Use Prettier for frontend and shared JavaScript/TypeScript files.

Use Ruff for Python formatting and linting.

Do not introduce unrelated formatting changes.

---

## 8. Scope Control

Agents must implement only what is requested or necessary to satisfy the requirement.

Rules:

- Do not modify unrelated files.
- Do not perform opportunistic refactoring.
- Do not introduce new dependencies without justification.
- Do not change API contracts without evaluating their impact.
- Do not change existing business rules without explicit requirements.
- Do not remove existing functionality merely because it appears unused.
- Do not replace an existing implementation without understanding its dependencies.
- Do not modify generated files manually.
- Do not change infrastructure configuration unless required or explicitly authorized.

If a requested implementation requires additional changes outside the original scope:

1. Identify the dependency.
2. Explain why the additional change is necessary.
3. Update the implementation plan.
4. Proceed only when the change is within the authorized scope.

---

## 9. Database & Migration Policy

Database schema creation and migrations are managed by:

`apps/api/app/db/migrations.py`

The project does not use Alembic.

Database initialization runs through `db.init_db()` and PostgreSQL advisory locks.

Rules:

- All schema changes must use the existing migration mechanism.
- Do not modify the database schema directly outside the migration system.
- Preserve existing records during schema changes.
- Make migrations idempotent where applicable.
- Consider backward compatibility and deployment order.
- Evaluate rollback and recovery strategies.
- Avoid unnecessary table or column renaming.
- Never execute destructive database operations without explicit authorization.
- Do not modify historical migration behavior without a clear technical justification.

For database-related changes, verify:

- Existing database compatibility.
- Fresh database initialization.
- Existing data preservation.
- Migration execution behavior.
- Related integration tests.

---

## 10. API Client Generation

The shared API client is generated from the FastAPI OpenAPI specification.

Location:

`packages/api-client/src/schema.d.ts`

When modifying FastAPI routes, request schemas, or response schemas:

1. Update the backend implementation.
2. Regenerate the OpenAPI specification.
3. Run `pnpm generate:client`.
4. Verify generated TypeScript definitions.
5. Run `pnpm check-types`.

Never manually edit generated `schema.d.ts`.

Generated changes must reflect the actual backend API contract.

---

## 11. Security & Secrets

Security is a mandatory requirement for all implementation tasks.

### 11.1 Configuration

Centralize application settings in:

`apps/api/app/core/config.py`

Use the existing `Settings` implementation.

Never:

- Scatter `os.getenv()` calls throughout the application.
- Hardcode credentials or secrets.
- Introduce insecure default secrets.
- Expose secrets in logs or API responses.
- Commit environment files containing real credentials.

### 11.2 Required Environment Variables

- `SECRET_KEY`
- `DATABASE_PASSWORD` or `DATABASE_URL`

Production HTTPS:

- `COOKIE_SECURE=true`

### 11.3 Encryption

The following keys are used for encryption and data protection:

- `PORTAL_SECRET_KEY`
- `CITIZEN_ID_KEY`

Fallback behavior uses `SECRET_KEY`.

Encryption and HMAC implementation:

`apps/api/app/db/security.py`

Key rotation:

`apps/api/scripts/rotate_encryption_keys.py`

Do not modify encryption formats, key derivation, or encrypted data handling without evaluating existing data compatibility and recovery requirements.

### 11.4 Sensitive Data

Treat the following as sensitive:

- Portal credentials.
- Citizen ID.
- Authentication tokens.
- Passwords.
- Encryption keys.
- Session information.
- Personally identifiable information.

Requirements:

- Apply least-privilege access.
- Validate authorization on the backend.
- Never trust frontend authorization checks alone.
- Avoid logging sensitive information.
- Preserve audit trails.
- Do not expose sensitive fields unnecessarily.

### 11.5 Files That Must Never Be Committed

- `.env`
- `.env.*`
- `*.pem`
- `*.key`
- `*.crt`
- Real Paolo portal credentials.

---

## 12. Frontend & Shared UI Restrictions

- Do not modify files inside `packages/ui/` unless explicitly authorized.
- Prefer creating application-specific wrapper components in `apps/web/components/`.
- Reuse existing shared UI components.
- Avoid duplicating common UI patterns.
- Maintain existing accessibility and responsive behavior.
- Do not introduce a second component library without justification.

---

## 13. Infrastructure & Configuration Restrictions

The following files and directories must not be modified unless explicitly instructed or required by an approved task:

- `docker-compose.yaml`
- `.docker/*`

When changes to infrastructure are necessary:

- Explain the reason.
- Identify deployment implications.
- Consider environment compatibility.
- Update relevant documentation.

Do not change Docker images, ports, volumes, networking, or deployment behavior as an unrelated improvement.

---

## 14. Testing & Quality Assurance

Verification must be based on the scope and risk of the implementation.

### 14.1 Available Commands

```bash
# Setup
pnpm setup

# Database initialization and seed
pnpm seed

# Development
pnpm dev
pnpm dev:web
pnpm dev:api

# Build
pnpm build
pnpm build:web
pnpm build:api

# Code quality
pnpm lint
pnpm check-types
pnpm format
pnpm format:check

# Tests
pnpm test

# API client generation
pnpm generate:client
```

### 14.2 API Testing

Tests are located in:

`apps/api/tests/`

Supported test categories:

- Unit tests.
- Integration tests.
- Top-level `test_*.py` tests.

The test configuration in `tests/conftest.py` requires:

`TEST_DATABASE_URL`

Requirements:

- Must point to a reachable PostgreSQL test database.
- Must never fall back to `DATABASE_URL`.
- Tests reset and seed test data as configured.

Never run tests against a production database.

### 14.3 Frontend Testing

There are currently no dedicated frontend unit or E2E test scripts in `apps/web/package.json`.

Use:

- `pnpm lint`
- `pnpm check-types`
- `pnpm build:web` when build verification is appropriate.

Do not claim frontend runtime behavior has been verified solely from successful type checking.

### 14.4 Risk-Based Verification Matrix

| Change Type                     | Required Verification                          |
| ------------------------------- | ---------------------------------------------- |
| Frontend UI                     | ESLint + TypeScript                            |
| Frontend API integration        | ESLint + TypeScript + Relevant API tests       |
| Backend service                 | Ruff + Relevant Pytest                         |
| API routes / schemas            | Ruff + Pytest + Client generation + TypeScript |
| Database migrations             | Migration verification + Integration tests     |
| Authentication / Authorization  | Relevant security tests + Integration tests    |
| External portal synchronization | Relevant unit / integration tests              |
| Build / Dependency changes      | Relevant build + Type checking                 |
| Documentation only              | Review content and references                  |
| Full release                    | Full quality and test suite                    |

Run broader verification when the impact or risk of a change warrants it.

### 14.5 Verification Reporting

For every verification command, report one of:

- **PASS** — Executed successfully.
- **FAIL** — Executed but failed.
- **SKIPPED** — Not executed, with reason.
- **BLOCKED** — Could not execute because of environment or dependency limitations.

Never misrepresent test results.

---

## 15. Git Safety

Preserving existing user work is mandatory.

Before and after implementation:

- Inspect `git status`.
- Review staged and unstaged changes.
- Review newly created files.
- Review the complete diff.

Never execute the following without explicit authorization:

- `git reset --hard`
- `git clean -fd`
- Destructive branch deletion.
- Force push.
- Commands that overwrite existing user changes.

Additional requirements:

- Do not discard unrelated modifications.
- Do not automatically stage all files.
- Do not amend previous commits.
- Do not commit or push unless requested.
- Do not merge branches without authorization.

The final diff must contain only changes related to the task, except for explicitly authorized supporting changes.

---

## 16. Documentation Policy

Update relevant documentation when changes affect:

- Architecture.
- API contracts.
- Environment variables.
- Setup and installation.
- Development commands.
- Database schema.
- Deployment.
- Security requirements.
- Operational procedures.

Do not update unrelated documentation or duplicate information unnecessarily.

Keep documentation consistent with the actual implementation.

---

## 17. Known Issues & Operational Notes

### 17.1 API Rate Limiting

Client-side API throttling is implemented in:

`apps/web/lib/api/client.ts`

Current configuration:

- 50 calls per 10 seconds.

This is aligned with backend rate-limiting behavior.

Do not change throttling behavior without evaluating backend limits and frontend request patterns.

### 17.2 Development Environment

The following dependencies are required for a fully bootstrapped environment:

- Node.js and pnpm.
- Installed `node_modules`.
- Python virtual environment at `apps/api/.venv`.
- Required environment configuration.
- PostgreSQL database.

If these dependencies are unavailable:

- Do not assume commands will work.
- Identify the missing prerequisites.
- Do not introduce environment changes unrelated to the task.
- Report blocked verification explicitly.

---

## 18. Final Execution Checklist

Before reporting a task as complete, verify the following:

### Preparation

- [ ] Requirement understood.
- [ ] Existing implementation inspected.
- [ ] Git status inspected.
- [ ] Correct branch created and confirmed.
- [ ] Implementation plan created when required.

### Implementation

- [ ] Changes follow the approved scope.
- [ ] Existing architecture preserved.
- [ ] No unrelated modifications introduced.
- [ ] Security requirements preserved.
- [ ] Database compatibility considered.
- [ ] Documentation updated when necessary.

### Verification

- [ ] Relevant lint checks executed.
- [ ] Relevant type checks executed.
- [ ] Relevant tests executed.
- [ ] Generated API client updated when required.
- [ ] Build verified when appropriate.
- [ ] Git diff reviewed.

### Completion

- [ ] Results summarized.
- [ ] Modified files identified.
- [ ] Verification status reported accurately.
- [ ] Skipped checks explained.
- [ ] Known limitations documented.

---

## 19. Agent Operating Rules

1. Do not rush into implementation without understanding the requirement.
2. Do not guess when the existing source code can be inspected.
3. Do not invent project architecture, dependencies, or API behavior.
4. Do not silently change business requirements.
5. Do not bypass security controls for implementation convenience.
6. Do not hide errors or failed verification.
7. Do not overwrite existing user work.
8. Prefer minimal, focused, maintainable changes.
9. Keep the implementation consistent with the existing codebase.
10. Always provide an accurate completion report.
