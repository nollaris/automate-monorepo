# Next.js Upgrade Implementation Plan

## Goal

Upgrade `@repo/web` from Next.js 15.5.29 to the current stable Next.js 16 release,
16.4.6 as checked on 2026-11-24. Keep the existing React 19 setup and preserve
the app's authentication, API proxy, standalone Docker deployment, and Turbopack
alias behavior.

Before starting the implementation, confirm the desired target is still the
latest stable release. Next releases frequently; do not use a canary release for
this upgrade.

## Project findings

- `apps/web/package.json` declares `next: ^15.2.0`; `pnpm-lock.yaml` resolves it
  to 15.5.29.
- React, React DOM, and their type packages are already on React 19 versions
  compatible with Next 16. Keep these unchanged unless installation or
  type-checking demonstrates a specific compatibility issue.
- The root `package.json` permits Node `>=20.0.0`. Next 16 requires Node
  `>=20.9.0`. `.docker/web/Dockerfile` uses `node:22-alpine`, which meets that
  requirement.
- The app uses the App Router. The inspected dynamic pages and API catch-all
  already type `params` as a Promise and await it; the app layout also awaits
  `cookies()`. No migration of these inspected APIs is expected, but the full
  source should still be checked during implementation.
- `apps/web/next.config.ts` already has top-level `turbopack.resolveAlias` for
  `cn`, plus a Webpack alias that appears to duplicate it. Next 16 uses
  Turbopack for builds by default and rejects a custom Webpack configuration
  unless Webpack is explicitly selected.
- `apps/web/middleware.ts` exports `middleware`. Next 16 deprecates this
  convention in favor of `proxy`.
- The web Dockerfile enables `BUILD_STANDALONE=true` and runs a Turbo build;
  retaining this production packaging path is part of acceptance.
- The web scripts already invoke ESLint directly; no `next lint` migration is
  needed.

## Implementation sequence

### 1. Confirm toolchain and target

- Confirm Next.js 16.4.6 is still the latest stable release and review the
  version 16 upgrade guide for any changes added since this plan was written.
- Ensure developer, CI, and deployment Node versions are at least 20.9.
- Raise the root `package.json` Node engine requirement from `>=20.0.0` to
  `>=20.9.0`. Keep the Docker image on Node 22 unless deployment policy requires
  a different supported LTS image.
- Check CI and deployment settings for Node-version pins; update any that allow
  Node 20.0–20.8. No CI workflow files were found in the repository review.

### 2. Upgrade the framework dependency

- In `apps/web/package.json`, update `next` to `^16.4.6`, following the existing
  caret-range convention.
- Keep `react`, `react-dom`, `@types/react`, and `@types/react-dom` unchanged
  initially; update them only if Next's peer requirements or validation require
  it.
- Run `pnpm install` to regenerate `pnpm-lock.yaml`; review the lockfile diff
  for the expected Next.js and `@next/*` packages and avoid unrelated dependency
  churn.

### 3. Migrate middleware to the proxy convention

- Rename `apps/web/middleware.ts` to `apps/web/proxy.ts`.
- Rename the exported entry point from `middleware` to `proxy`, following the
  Next.js 16 guide/codemod.
- Preserve the existing matcher, JWT-expiry handling, redirects, and stale
  cookie deletion behavior.
- Do not change the authentication policy as part of this framework upgrade.

### 4. Resolve the Webpack/Turbopack configuration

- Keep the existing top-level Turbopack alias for `cn`.
- Remove the duplicate `webpack` callback and its `path` import if a focused
  build confirms that the Turbopack alias resolves `cn` in app code and shared
  UI packages. This keeps both development and production on the Next 16 default
  bundler.
- If that alias cannot fully replace the Webpack behavior, explicitly choose
  Webpack for the production build (`next build --webpack`) and document why;
  do not leave a custom Webpack callback while relying on the default Turbopack
  build.
- Preserve `transpilePackages: ["@repo/ui"]` and the conditional standalone
  output setting.

### 5. Check for remaining Next 16 breaking changes

- Search all app and package source for synchronous access to `cookies()`,
  `headers()`, `draftMode()`, `params`, and page `searchParams`; migrate any
  remaining synchronous Next request APIs to the required async form.
- Apply only codemod changes that match actual usage in this repository. Do not
  run broad codemods without reviewing their diffs.
- Confirm generated Next types and `next-env.d.ts` remain correct after the
  upgrade.

### 6. Validate application and deployment

Run from the repository root:

1. `pnpm install --frozen-lockfile`
2. `pnpm --filter @repo/web check-types`
3. `pnpm --filter @repo/web lint`
4. `pnpm --filter @repo/web build`
5. `pnpm docker:build:web`

If the focused app checks pass, run the root `pnpm build` to validate the Turbo
workspace integration.

Smoke-test the built app and container for:

- Login page access and protected-page redirects with and without valid
  access/refresh cookies.
- Expired-cookie cleanup and redirection from authenticated users away from the
  login page.
- Dynamic request/log detail routes, including their async route parameters.
- The `/api/[...path]` forwarding behavior.
- Static assets and `/_next` resources.
- Startup and health-check behavior in the standalone Docker image.

## Acceptance criteria

- The manifest and lockfile install the chosen stable Next.js 16 version with
  `pnpm install --frozen-lockfile`.
- No unsupported Node version is advertised or used by the app's documented
  build/deployment paths.
- Type-check, lint, production build, and standalone Docker build pass.
- The authentication, dynamic route, API forwarding, and health-check smoke
  tests pass without changes to intended application behavior.
- The final diff contains only the framework upgrade, necessary migrations,
  focused validation fixes, and this plan if it is retained.

## Rollback

If a blocking issue cannot be resolved within the upgrade scope, revert only the
upgrade changes: restore the prior Next.js manifest/lockfile entries, middleware
filename/export, and config changes. Do not discard unrelated working-tree
changes. Record the blocking issue and evidence before deferring the upgrade.

## References

- [Next.js 16 upgrade guide](https://nextjs.org/docs/app/guides/upgrading/version-16)
- [Next.js npm package metadata](https://registry.npmjs.org/next/latest)
