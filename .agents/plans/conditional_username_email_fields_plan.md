# Conditional Username / Email Credential Fields Plan

## Implementation Goals

Update the **Account Provisioning Credentials** card in the request detail view so that:

1. The `AD SAMAccountName` field label is renamed to `Username`.
2. When `adRequested` is true (i.e. `ad`, `web`, or `net` is selected via `shouldCreateAdAccount(record)`), the editable + copyable `Username` box is displayed.
3. When `emailRequested` is true (i.e. `E-mail (มีค่าใช้จ่าย)` is `"Y"` or `isVpnRequest(record)` is true), the `Email` box is displayed.
4. When only `ad`, `web`, or `net` is selected, only the `Username` box (alongside the Initial Provisioning Password) is shown.
5. When only `email` is selected, only the `Email` box (alongside the Initial Provisioning Password) is shown.
6. When both are selected in the same request, both `Username` and `Email` boxes are shown.
7. Responsive grid columns in `CardContent` adapt cleanly to the number of visible credential boxes (1, 2, or 3 columns).

## Affected Files / Components

- `apps/web/app/(app)/requests/_components/request-detail.tsx`

## Implementation Steps

1. In `apps/web/app/(app)/requests/_components/request-detail.tsx`, compute `credentialsGridClass` based on the number of visible credential fields (`adRequested`, `emailRequested`, and the password field).
2. Wrap the `Username` credential block in `{adRequested && (...)}` and change its `<Label>` text from `AD SAMAccountName` to `Username`.
3. Keep the `Email` credential block wrapped in `{emailRequested && (...)}`.
4. Verify with `pnpm lint` and `pnpm check-types` (and `pnpm format:check` if available).

## Verification Approach

- Run `pnpm --filter web lint` or `pnpm lint` and `pnpm check-types` to ensure there are no TypeScript or ESLint/formatting errors.
- Inspect the git diff to confirm only the intended changes were made.
