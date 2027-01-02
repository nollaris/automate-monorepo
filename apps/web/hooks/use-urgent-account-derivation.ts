"use client";

import { useEffect } from "react";
import {
  deriveUrgentEmail,
  deriveUrgentUsername,
} from "@/app/(app)/urgent/_components/urgent-account-helpers";
import { useAdScriptCatalog } from "./use-ad-script-catalog";

export interface UseUrgentAccountDerivationOptions {
  enabled?: boolean;
  nameEn: string;
  employeeId: string;
  requestId: string;
  hospitals: ReadonlyArray<{ code: string; name_th: string }>;
  provisionedUsername: string;
  isUsernameCustomized: boolean;
  isEmailCustomized: boolean;
  onUsernameChange: (username: string) => void;
  onEmailChange: (email: string) => void;
}

/**
 * Synchronizes derived AD username and email address unless the user customized them.
 */
export function useUrgentAccountDerivation({
  enabled = true,
  nameEn,
  employeeId,
  requestId,
  hospitals,
  provisionedUsername,
  isUsernameCustomized,
  isEmailCustomized,
  onUsernameChange,
  onEmailChange,
}: UseUrgentAccountDerivationOptions): void {
  const { data: catalog } = useAdScriptCatalog();

  useEffect(() => {
    if (!enabled || isUsernameCustomized) return;
    onUsernameChange(deriveUrgentUsername(nameEn, employeeId));
  }, [enabled, nameEn, employeeId, isUsernameCustomized, onUsernameChange]);

  useEffect(() => {
    if (!enabled || isEmailCustomized || !catalog) return;
    onEmailChange(
      deriveUrgentEmail({
        username: provisionedUsername,
        requestId,
        hospitals,
        catalog,
      }),
    );
  }, [
    enabled,
    catalog,
    provisionedUsername,
    requestId,
    hospitals,
    isEmailCustomized,
    onEmailChange,
  ]);
}
