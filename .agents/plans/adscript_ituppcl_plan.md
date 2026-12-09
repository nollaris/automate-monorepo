# Plan: `ITUPPCL` Hospital-Based Routing in `adscript`

## Goals
Update `adscript` provisioning script generation so that requests with a `Ref No` starting with `ITUPPCL` resolve their Active Directory domain, Exchange OU, default groups, and `Office` attribute based on the selected hospitals (`record.hospitals` / `record["โรงพยาบาล"]`):
- **0 hospitals**: Fall back to default `PPG` (`phyathai.com`, `Office = "PPG"`).
- **1 hospital**: Use that single site's `BranchMetadata` (including its `officeCode` as `Office`, domain, OU, and default groups).
- **> 1 hospitals**: Set `Office = "PPG"`, and:
  - If any selected hospital is a Paolo hospital (`hospital_group === "paolo"` or network `PAOLO`), provision on the Paolo side (`paolohospital.local`, `paolohospital.com`, `OU=PPG,OU=PAOLOHOSPITAL,DC=g5,DC=local`, `DG-PaoloMember`).
  - Otherwise (all Phyathai, or Phyathai + `PTP`), provision on the Phyathai side (`phyathai.com`, `OU=PPG,OU=PHYATHAI,DC=g5,DC=local`, `DG-PhyathaiMember`).

## Affected Files
- `apps/web/lib/adscript.ts`
- `apps/web/app/(app)/requests/_components/request-detail.tsx`

## Implementation Steps
1. Add `PPG_PAOLO_BRANCH` (`createBranch("PPG", PAOLO_NETWORK, PAOLO_FOREST)`) and Thai hospital name-to-code fallback mapping in `apps/web/lib/adscript.ts`.
2. Add `resolveBranchMetadataForRecord(record)` and extend `resolveBranchMetadata` with an optional `hospitals` parameter to handle `ITUPPCL` hospital selection rules while preserving backwards compatibility.
3. Update `generateAdScript` and `generateEmailScript` to call `resolveBranchMetadataForRecord(record)`.
4. Update `apps/web/app/(app)/requests/_components/request-detail.tsx` to use `resolveBranchMetadataForRecord(record)` for the email domain preview.

## Verification Approach
- Run `pnpm --filter @repo/web check-types`, `pnpm --filter @repo/web lint`, and `pnpm --filter @repo/web format:check`.
- Run automated unit assertions against `adscript.ts` covering single-site, multi-site Phyathai, multi-site Paolo, mixed (`PT1` + `PLC` and `PT1` + `PTP`), 0-hospital fallback, and non-`ITUPPCL` prefixes.
