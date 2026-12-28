"use client";

import React, { useEffect, useMemo, useState } from "react";
import {
  generateAdScript,
  generateEmailScript,
  generateExchangeHybridScript,
  isMissingOrNoData,
  isVpnRequest,
  resolveBranchMetadataForRecord,
  shouldCreateAdAccount,
  type AdUserRecord,
} from "@/lib/adscript";
import { Button } from "@repo/ui/components/button";
import {
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from "@repo/ui/components/tabs";
import { Check, Copy, Terminal } from "lucide-react";

export interface UrgentAdScriptPanelProps {
  requestId?: string | null;
  nameTh?: string | null;
  nameEn?: string | null;
  employeeId?: string | null;
  position?: string | null;
  department?: string | null;
  division?: string | null;
  hospitals?: ReadonlyArray<{ code: string; name_th: string }>;
  accountCodes?: ReadonlyArray<string>;
  username?: string | null;
  password?: string | null;
  onEmailSuggestion?: (email: string) => void;
}

export function UrgentAdScriptPanel({
  requestId,
  nameTh,
  nameEn,
  employeeId,
  position,
  department,
  division,
  hospitals = [],
  accountCodes = [],
  username,
  password,
}: UrgentAdScriptPanelProps) {
  const [copiedTab, setCopiedTab] = useState<string | null>(null);

  const normalizedCodes = useMemo(
    () => new Set(accountCodes.map((c) => c.trim().toUpperCase())),
    [accountCodes],
  );

  const record = useMemo<AdUserRecord>(() => {
    const officeFallback =
      hospitals.length === 1 ? hospitals[0]?.code || "" : "";
    return {
      "Ref No": (requestId || "").trim(),
      "ชื่อผู้ขอ (ภาษาไทย)": (nameTh || "").trim(),
      ตำแหน่ง: (position || "").trim(),
      รหัสพนักงานผู้ขอ: (employeeId || "").trim(),
      สังกัด: officeFallback,
      "Domain Phyathai (AD)": normalizedCodes.has("AD") ? "Y" : "",
      "E-mail (มีค่าใช้จ่าย)": normalizedCodes.has("EMAIL") ? "Y" : "",
      "External Web App": normalizedCodes.has("EXT_WEB_APP") ? "Y" : "",
      Internet: normalizedCodes.has("INTERNET") ? "Y" : "",
      "VPN (เฉพาะรังสีแพทย์)": normalizedCodes.has("VPN") ? "Y" : "",
      hospitals: hospitals.map((h) => ({
        code: h.code,
        name_th: h.name_th,
      })),
    };
  }, [requestId, nameTh, position, employeeId, hospitals, normalizedCodes]);

  const adRequested = shouldCreateAdAccount(record);
  const vpnRequested = isVpnRequest(record);
  const hasEmailFlag = normalizedCodes.has("EMAIL");
  const emailRequested = hasEmailFlag || vpnRequested;
  const exchangeHybridRequested = hasEmailFlag && !vpnRequested;

  const [activeTab, setActiveTab] = useState<"ad" | "email" | "exchange">("ad");

  useEffect(() => {
    if (activeTab === "ad" && !adRequested && emailRequested) {
      setActiveTab("email");
    } else if (
      (activeTab === "email" || activeTab === "exchange") &&
      !emailRequested &&
      adRequested
    ) {
      setActiveTab("ad");
    } else if (activeTab === "exchange" && !exchangeHybridRequested) {
      setActiveTab(emailRequested ? "email" : "ad");
    }
  }, [activeTab, adRequested, emailRequested, exchangeHybridRequested]);

  const trimmedUsername = (username || "").trim();
  const displayName = (nameEn || "").trim();
  const resolvedDept =
    [department, division].find((v) => !isMissingOrNoData(v))?.trim() || "";
  const effectivePassword = password || "";

  let emailDomain = "";
  try {
    emailDomain = resolveBranchMetadataForRecord(record).emailDomain;
  } catch {
    emailDomain = "";
  }

  let standardScript = "";
  let standardScriptError = "";
  if (adRequested) {
    if (!trimmedUsername) {
      standardScript = "# กรอก Username ด้านบนเพื่อสร้างคำสั่ง AD";
    } else if (!effectivePassword) {
      standardScript =
        "# กรอก Password (หรือกดปุ่ม 'ดู' รหัสผ่านที่บันทึกไว้) เพื่อสร้างคำสั่ง AD";
    } else {
      try {
        standardScript = generateAdScript({
          record,
          username: trimmedUsername,
          displayName,
          department: resolvedDept,
          password: effectivePassword,
        });
      } catch (err: unknown) {
        standardScriptError = err instanceof Error ? err.message : String(err);
      }
    }
  }

  let emailScript = "";
  let emailScriptError = "";
  let exchangeHybridScript = "";
  let exchangeHybridScriptError = "";
  if (emailRequested) {
    if (!trimmedUsername) {
      emailScript = "# กรอก Username ด้านบนเพื่อสร้างคำสั่ง Mailbox";
      exchangeHybridScript =
        "# กรอก Username ด้านบนเพื่อสร้างคำสั่ง Exchange Hybrid";
    } else {
      if (!effectivePassword) {
        emailScript =
          "# กรอก Password (หรือกดปุ่ม 'ดู' รหัสผ่านที่บันทึกไว้) เพื่อสร้างคำสั่ง Mailbox";
      } else {
        try {
          emailScript = generateEmailScript({
            record,
            username: trimmedUsername,
            displayName,
            department: resolvedDept,
            password: effectivePassword,
          });
        } catch (err: unknown) {
          emailScriptError = err instanceof Error ? err.message : String(err);
        }
      }

      if (exchangeHybridRequested) {
        try {
          exchangeHybridScript = generateExchangeHybridScript(trimmedUsername);
        } catch (err: unknown) {
          exchangeHybridScriptError =
            err instanceof Error ? err.message : String(err);
        }
      }
    }
  }

  const activeScriptError =
    activeTab === "ad"
      ? standardScriptError
      : activeTab === "email"
        ? emailScriptError
        : exchangeHybridScriptError;
  const activeScriptText =
    activeTab === "ad"
      ? standardScript
      : activeTab === "email"
        ? emailScript
        : exchangeHybridScript;
  const canCopyActive = Boolean(!activeScriptError && activeScriptText);

  const handleCopy = (tab: "ad" | "email" | "exchange") => {
    const err =
      tab === "ad"
        ? standardScriptError
        : tab === "email"
          ? emailScriptError
          : exchangeHybridScriptError;
    const target =
      tab === "ad"
        ? standardScript
        : tab === "email"
          ? emailScript
          : exchangeHybridScript;
    if (err || !target) return;
    navigator.clipboard.writeText(target);
    setCopiedTab(tab);
    setTimeout(() => setCopiedTab(null), 2000);
  };

  if (!adRequested && !emailRequested) {
    return (
      <div className="rounded-lg border border-dashed border-border bg-muted/20 px-4 py-3 text-xs text-muted-foreground">
        เลือกสิทธิ์ที่ขอ (AD, Internet, External Web App, Email หรือ VPN)
        เพื่อสร้างชุดคำสั่งจัดการบัญชีอัตโนมัติ
      </div>
    );
  }

  return (
    <Tabs
      value={activeTab}
      onValueChange={(val) => {
        if (val) setActiveTab(val as "ad" | "email" | "exchange");
      }}
      className="w-full"
    >
      <div className="overflow-hidden rounded-lg border border-border">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border bg-card px-4 py-2.5">
          <div className="min-w-0">
            <p className="flex items-center gap-1.5 font-mono text-xs font-semibold text-foreground">
              <Terminal className="size-3.5 text-muted-foreground" />
              <span>ชุดคำสั่งจัดการบัญชี</span>
            </p>
            <p className="font-mono text-[11px] text-muted-foreground">
              {activeTab === "ad"
                ? "Active Directory"
                : activeTab === "email"
                  ? "Exchange / Mailbox"
                  : "Exchange Hybrid"}
              {emailDomain && trimmedUsername
                ? ` • ${trimmedUsername}@${emailDomain}`
                : ""}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <TabsList>
              {adRequested && <TabsTrigger value="ad">บัญชี AD</TabsTrigger>}
              {emailRequested && (
                <>
                  <TabsTrigger value="email">Mailbox</TabsTrigger>
                  {exchangeHybridRequested && (
                    <TabsTrigger value="exchange">Exchange Hybrid</TabsTrigger>
                  )}
                </>
              )}
            </TabsList>
            <Button
              type="button"
              size="xs"
              disabled={!canCopyActive}
              title={
                activeScriptError
                  ? "ไม่สามารถคัดลอกได้เนื่องจากสร้างคำสั่งไม่สำเร็จ"
                  : "คัดลอกคำสั่ง"
              }
              onClick={() => handleCopy(activeTab)}
            >
              {copiedTab === activeTab ? (
                <Check data-icon="inline-start" />
              ) : (
                <Copy data-icon="inline-start" />
              )}
              <span>
                {copiedTab === activeTab ? "คัดลอกแล้ว" : "คัดลอกคำสั่ง"}
              </span>
            </Button>
          </div>
        </div>

        {activeScriptError && (
          <div className="border-b border-destructive/30 bg-destructive/10 px-4 py-2.5 text-xs text-destructive">
            ไม่สามารถสร้างคำสั่งได้: {activeScriptError}
          </div>
        )}

        <div className="min-h-36 max-h-80 w-full overflow-x-auto bg-zinc-950 p-4 font-mono text-xs leading-6 text-zinc-100 selection:bg-primary/30">
          <TabsContent value="ad" className="mt-0 w-full">
            {standardScriptError ? null : (
              <pre className="w-full whitespace-pre">
                {standardScript ||
                  "# No Active Directory assignment requested."}
              </pre>
            )}
          </TabsContent>
          <TabsContent value="email" className="mt-0 w-full">
            {emailScriptError ? null : (
              <pre className="w-full whitespace-pre">
                {emailScript || "# No Exchange email assignment requested."}
              </pre>
            )}
          </TabsContent>
          <TabsContent value="exchange" className="mt-0 w-full">
            {exchangeHybridScriptError ? null : (
              <pre className="w-full whitespace-pre">
                {exchangeHybridScript ||
                  "# No Exchange Hybrid command requested."}
              </pre>
            )}
          </TabsContent>
        </div>
      </div>
    </Tabs>
  );
}
