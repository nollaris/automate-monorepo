# Plan: Add Commit/Branch Type Table to `AGENTS.md`

## Implementation Goals
- Document the standard Conventional Commits / branch prefix types and their meanings as a Markdown table under the `## Required workflow` section in `AGENTS.md`.
- Ensure the incomplete word `commi` in the provided `revert` row is completed as `commit` (`Reverts a previous commit`) and that Markdown formatting matches the rest of `AGENTS.md`.

## Affected Files / Components
- `AGENTS.md` (`## Required workflow` section)

## Concrete Implementation Steps
1. Confirm the new Git branch (`docs/agents-commit-types`) is active.
2. Create this plan file in `.agents/plan/agents_workflow_table_plan.md`.
3. Edit `AGENTS.md` under `## Required workflow` to add the `Type` / `Meaning` Markdown table containing `feat`, `fix`, `docs`, `style`, `refactor`, `perf`, `test`, `build`, `ci`, `chore`, and `revert`.
4. Verify the updated `AGENTS.md` formatting and `git diff`.

## Verification Approach
- Read back the modified section of `AGENTS.md` to confirm all 11 rows are present, accurately spelled, and properly formatted as a Markdown table.
- Run `pnpm format:check` (or `npx prettier --check AGENTS.md`) if available, and inspect `git diff AGENTS.md`.
