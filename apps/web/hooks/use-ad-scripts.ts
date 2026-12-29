"use client";

import { useMemo } from "react";
import {
  generateAdScript,
  generateEmailScript,
  generateExchangeHybridScript,
  type AdUserRecord,
} from "@/lib/adscript";

export interface UseAdScriptsOptions {
  record: AdUserRecord | null | undefined;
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
}

/**
 * Generates AD, Exchange Email, and Exchange Hybrid PowerShell scripts with consistent error capture.
 */
export function useAdScripts({
  record,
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
      };
    }

    if (adRequested) {
      if (!trimmedUsername) {
        standardScript = missingUsernameAdHint;
      } else if (!password) {
        standardScript = missingPasswordAdHint;
      } else {
        try {
          standardScript = generateAdScript({
            record,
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
        } else {
          try {
            emailScript = generateEmailScript({
              record,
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
    };
  }, [
    record,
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
