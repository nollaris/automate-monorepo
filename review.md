# Project Dependency and File Review

Reviewed the tracked source, package manifests, lockfiles, Docker configuration, tests, and import usage.

## Confirmed removals

These items have no observed source usage and can be removed after normal regression testing.

### Python dependencies

- `apps/api/pyproject.toml`: remove `reportlab`
  - No import or API usage exists for `reportlab` in `apps/api`.
- `apps/api/pyproject.toml`: remove `pillow`
  - No import or API usage exists for `Pillow`/`PIL` in `apps/api`.
- Regenerate `apps/api/uv.lock` after removing both dependencies.

### Generated tracked file

- `apps/web/tsconfig.tsbuildinfo`
  - It is a TypeScript incremental-build cache, not application source.
  - It is ignored? It is not covered by the current root `.gitignore`, so it should be removed and an ignore rule for `*.tsbuildinfo` should be added.

### Redundant web wrapper

- `apps/web/app/(auth)/change-password/_components/change-password-form.tsx`
  - It only re-exports `ChangePasswordForm` from `@/components/change-password-form`.
  - The page can import the shared component directly.
  - This is optional cleanup; it is not runtime debt.

## UI package cleanup

### Unused component implementation

- `packages/ui/src/components/collapsible.tsx`
  - No application or package usage was found outside the component's own implementation.
  - Remove it and remove `export * from "./components/collapsible";` from `packages/ui/src/index.ts`.

The following UI components are used and should be kept:

- `alert`, `alert-dialog`, `avatar`, `badge`, `breadcrumb`, `button`, `card`, `dialog`
- `dropdown-menu`, `empty`, `input`, `input-group`, `label`, `progress`, `select`
- `separator`, `sheet`, `sidebar`, `skeleton`, `spinner`, `switch`, `table`
- `tabs`, `textarea`, `tooltip`

`sheet` is used internally by `packages/ui/src/components/sidebar.tsx`, even though it is not imported directly everywhere else.

## Dependency audit

### Root Node dependencies

Keep:

- `prettier`: used by root and workspace formatting scripts.
- `rimraf`: used by workspace clean scripts.
- `turbo`: required for monorepo tasks.

### Web dependencies

Keep:

- `@hookform/resolvers`, `react-hook-form`, `zod`: used for form validation.
- `@repo/api-client`, `@repo/ui`: used across the web application.
- `@tanstack/react-query`: used for API mutations and cached server state.
- `cn`: used by UI components and explicitly aliased in `apps/web/next.config.ts`.
- `lucide-react`: used extensively for icons.
- `next`, `react`, `react-dom`: required framework/runtime dependencies.
- `next-themes`: used by the theme provider and theme toggle.

`postcss`, `tailwindcss`, `@tailwindcss/postcss`, TypeScript, ESLint, and their type packages are build or lint dependencies and should remain.

### API client dependencies

Keep:

- `openapi-fetch`: used by `packages/api-client/src/index.ts`.
- `openapi-typescript`: used by the generated-client script.
- TypeScript, ESLint, and shared workspace configs: required by package scripts.

### UI package dependencies

Keep:

- `@base-ui/react`: required by the UI primitives.
- `@tanstack/react-table`: required by `packages/ui/src/components/data-table.tsx`.
- `class-variance-authority`, `clsx`, `tailwind-merge`: used by UI variants and class merging.
- `lucide-react`: used by UI components.
- React peer/dev dependencies: required for this package.

One dependency declaration issue should be fixed even though it is not a confirmed removal:

- `packages/ui/package.json` imports `cn`, but it does not declare `cn` as a direct dependency.
- Prefer either:
  1. Declare `"cn": "^0.5.2"` in `@repo/ui` dependencies, or
  2. Replace the UI package's `from "cn"` imports with the existing local `./lib/utils`/`../lib/utils` implementation.

Option 2 would reduce dependency and resolution coupling; option 1 is the smaller fix.

### Python dependencies

Keep:

- `fastapi`, `uvicorn`: API framework and server.
- `pydantic`, `pydantic-settings`: schemas and settings.
- `pypdf`: used to parse uploaded PDF forms.
- `werkzeug`: used for password hashing and verification.
- `python-multipart`: required by FastAPI/Starlette upload handling.
- `pyjwt`: used for JWT creation and validation.
- `cryptography`: used for Fernet encryption/decryption.
- `httpx`: used for portal HTTP calls.
- `beautifulsoup4`: used to parse portal HTML.
- `playwright`: used for portal browser synchronization.
- `psycopg[binary]`: PostgreSQL database driver.

Keep the test dependencies:

- `pytest`
- `httpx` dev copy (the project uses it at runtime and also tests with it)
- `ruff`

## Files or documentation that should not be removed

- `apps/api/openapi.json` and `packages/api-client/src/schema.d.ts`: generated artifacts that provide the deployed/checked-in API contract.
- `apps/api/scripts/test_paolo_sync.py`: an explicit manual synchronization diagnostic; it is not referenced by npm scripts but may be intentionally operated directly.
- `apps/api/README.md`, root `README.md`, and `.docker/README.md`: deployment and setup documentation.
- Both Docker Compose files:
  - `docker-compose.yaml`: prebuilt-image production-style deployment.
  - `.docker/compose/compose.build.yaml`: source build and local/full-stack testing.
- `.agents/skills/*`: repository-local agent instructions and tooling, not application runtime dependencies.
- `.env.example`: an environment configuration template.
- Dockerfiles and Docker ignore files: required by the repository's documented build workflows.

## Stale documentation

- Root `README.md` says `apps/web` uses Vitest.
- There is no Vitest dependency or web test script in the current manifests.
- This claim should be corrected or removed unless Vitest tests are added. It is a documentation mismatch, not evidence to remove runtime code.

## Items needing before-removal verification

- Run `uv lock` after `apps/api/pyproject.toml` changes.
- Run the smallest relevant API suite:
  - `pnpm --filter @repo/api test`
- Run web build/type/lint checks:
  - `pnpm --filter @repo/web check-types`
  - `pnpm --filter @repo/web lint`
  - `pnpm --filter @repo/web build`
- If the Docker API image is used, rebuild it after dependency cleanup.
