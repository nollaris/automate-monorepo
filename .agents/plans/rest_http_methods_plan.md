# REST HTTP method audit plan

## Implementation goals

- Align API route methods with HTTP semantics documented by MDN:
  - `GET` is for retrieval only.
  - `POST` creates or initiates actions that are not safely represented by idempotent methods.
  - `PUT` replaces the complete representation of a resource.
  - `PATCH` applies partial modifications.
  - `DELETE` removes a resource or collection.
- Correct mismatched route declarations and update all in-repository callers/OpenAPI artifacts where needed.

## Affected files or components

- FastAPI routers and route handlers under `apps/api/app/routers/`.
- API client wrappers under `apps/web/lib/api/`.
- Generated OpenAPI/client artifacts under `apps/api/openapi.json` and `packages/api-client/src/schema.d.ts`.
- Focused API characterization/tests if method mismatches are changed.

## Implementation steps

1. Inventory mutating routes and their request/response schemas.
2. Distinguish resource replacement (`PUT`) from partial updates (`PATCH`) and action endpoints (`POST`).
3. Update the router methods and matching web/API call sites.
4. Regenerate the OpenAPI document and TypeScript API client.
5. Add or update focused tests for changed route methods.

## Verification approach

- Run the smallest relevant pytest coverage for affected routers.
- Run `pnpm generate:client` after route changes.
- Run `pnpm check-types` and targeted lint/type validation.
