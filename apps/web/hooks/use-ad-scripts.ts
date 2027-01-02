"use client";

import { useMemo } from "react";
import {
  generateAdScript,
  generateEmailScript,
  generateExchangeHybridScript,
  type AdScriptCatalog,
  type AdUserRecord,
} from "@/lib/adscript";
import { useAdScriptCatalog } from "./use-ad-script-catalog";

export interface UseAdScriptsOptions {
  record: AdUserRecord | null | undefined;
  catalog?: AdScriptCatalog | null;
  username: string;
  displayName: string;
  department: string;
  password: string;
  adRequested: boolean;
  emailRequested: boolean;
  exchangeHybridRequested: boolean;
  missingUsernameAdHint?: string;
  missingPasswordAdHint?: string;
  missingUsernameEmailHint?: string;
  missingPasswordEmailHint?: string;
  missingUsernameExchangeHint?: string;
}

export interface AdScriptsResult {
  standardScript: string;
  standardScriptError: string;
  emailScript: string;
  emailScriptError: string;
  exchangeHybridScript: string;
  exchangeHybridScriptError: string;
  catalogLoading: boolean;
  catalogError: string;
}

/**
 * Generates AD, Exchange Email, and Exchange Hybrid PowerShell scripts using
 * the DB-backed hospital & prefix catalog fetched from the API.
 */
export function useAdScripts({
  record,
  catalog: explicitCatalog,
  username,
  displayName,
  department,
  password,
  adRequested,
  emailRequested,
  exchangeHybridRequested,
  missingUsernameAdHint = "# กรอก Username ด้านบนเพื่อสร้างคำสั่ง AD",
  missingPasswordAdHint = "# กรอก Password ด้านบนเพื่อสร้างคำสั่ง AD",
  missingUsernameEmailHint = "# กรอก Username ด้านบนเพื่อสร้างคำสั่ง Mailbox",
  missingPasswordEmailHint = "# กรอก Password ด้านบนเพื่อสร้างคำสั่ง Mailbox",
  missingUsernameExchangeHint = "# กรอก Username ด้านบนเพื่อสร้างคำสั่ง Exchange Hybrid",
}: UseAdScriptsOptions): AdScriptsResult {
  const catalogQuery = useAdScriptCatalog();
  const catalog = explicitCatalog ?? catalogQuery.data ?? null;
  const catalogLoading = !explicitCatalog && catalogQuery.isLoading;
  const catalogError =
    !explicitCatalog && catalogQuery.isError
      ? catalogQuery.error instanceof Error
        ? catalogQuery.error.message
        : "ไม่สามารถโหลดข้อมูลรูปแบบโรงพยาบาลได้"
      : "";

  return useMemo(() => {
    const trimmedUsername = username.trim();
    let standardScript = "";
    let standardScriptError = "";
    let emailScript = "";
    let emailScriptError = "";
    let exchangeHybridScript = "";
    let exchangeHybridScriptError = "";

    if (!record) {
      return {
        standardScript,
        standardScriptError,
        emailScript,
        emailScriptError,
        exchangeHybridScript,
        exchangeHybridScriptError,
        catalogLoading,
        catalogError,
      };
    }

    if (adRequested) {
      if (!trimmedUsername) {
        standardScript = missingUsernameAdHint;
      } else if (!password) {
        standardScript = missingPasswordAdHint;
      } else if (catalogLoading) {
        standardScript = "# กำลังโหลดข้อมูลรูปแบบโรงพยาบาลจากระบบ...";
      } else if (catalogError) {
        standardScriptError = catalogError;
      } else {
        try {
          standardScript = generateAdScript({
            record,
            catalog,
            username: trimmedUsername,
            displayName,
            department,
            password,
          });
        } catch (err: unknown) {
          standardScriptError =
            err instanceof Error ? err.message : String(err);
        }
      }
    }

    if (emailRequested) {
      if (!trimmedUsername) {
        emailScript = missingUsernameEmailHint;
        exchangeHybridScript = missingUsernameExchangeHint;
      } else {
        if (!password) {
          emailScript = missingPasswordEmailHint;
        } else if (catalogLoading) {
          emailScript = "# กำลังโหลดข้อมูลรูปแบบโรงพยาบาลจากระบบ...";
        } else if (catalogError) {
          emailScriptError = catalogError;
        } else {
          try {
            emailScript = generateEmailScript({
              record,
              catalog,
              username: trimmedUsername,
              displayName,
              department,
              password,
            });
          } catch (err: unknown) {
            emailScriptError = err instanceof Error ? err.message : String(err);
          }
        }

        if (exchangeHybridRequested) {
          try {
            exchangeHybridScript =
              generateExchangeHybridScript(trimmedUsername);
          } catch (err: unknown) {
            exchangeHybridScriptError =
              err instanceof Error ? err.message : String(err);
          }
        }
      }
    }

    return {
      standardScript,
      standardScriptError,
      emailScript,
      emailScriptError,
      exchangeHybridScript,
      exchangeHybridScriptError,
      catalogLoading,
      catalogError,
    };
  }, [
    record,
    catalog,
    catalogLoading,
    catalogError,
    username,
    displayName,
    department,
    password,
    adRequested,
    emailRequested,
    exchangeHybridRequested,
    missingUsernameAdHint,
    missingPasswordAdHint,
    missingUsernameEmailHint,
    missingPasswordEmailHint,
    missingUsernameExchangeHint,
  ]);
}
