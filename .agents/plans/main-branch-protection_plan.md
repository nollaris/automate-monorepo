# Main Branch Protection Plan

## Goals

- Document a best-practice policy that prevents direct changes, force pushes, and deletion of `main`.
- Make clear which protections must be enabled in GitHub because repository files cannot enforce branch protection by themselves.
- Link the policy from the repository's development workflow.

## Affected files or components

- `docs/git-branch-protection.md` — repository-specific GitHub ruleset recommendations and setup notes.
- `README.md` — link the policy from the development workflow.

## Implementation steps

1. Describe a GitHub ruleset targeting `refs/heads/main`, with pull requests required, review requirements, and force-push/deletion prevention.
2. Recommend requiring the project's passing CI checks after their names are confirmed in GitHub; do not guess check names.
3. Explain that no bypass actors should be configured and that GitHub repository administrators must enable the ruleset.
4. Link the policy from the README development workflow.

## Verification

- Review the resulting policy for actionable, GitHub-supported settings and explicitly distinguish documentation from active repository enforcement.
- Verify the README link points to the new policy.
- Check the final diff and branch status; no application test suite is needed for documentation-only changes.
