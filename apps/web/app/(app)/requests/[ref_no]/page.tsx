"use client";

import React, { useState, useEffect } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import { requestService } from "@/lib/api";
import { generateRandomPassword } from "@/lib/password";
import { generateUsernameCandidates } from "@/lib/username";
import type { RequestRecord } from "@/types";
import { useAuth } from "@/context/AuthContext";
import { Button } from "@/components/ui/Button";
import { Badge } from "@/components/ui/Badge";
import { ToggleSwitch } from "@/components/ui/ToggleSwitch";
import { Alert } from "@/components/ui/Alert";
import {
  generateAdScript,
  generateEmailScript,
  generateExchangeHybridScript,
  shouldAssignProxyGroup,
} from "@/lib/adscript";
import {
  Loader2,
  AlertTriangle,
  ArrowLeft,
  Building2,
  Network,
  Mail,
  Globe,
  Wifi,
  Shield,
  Copy,
  Check,
  RotateCw,
  Terminal,
  Server,
} from "lucide-react";

export default function RequestDetailPage() {
  const params = useParams();
  const rawRefNo = params?.ref_no as string | undefined;
  const ref_no = rawRefNo ? decodeURIComponent(rawRefNo) : "";

  const { user } = useAuth();
  const [record, setRecord] = useState<RequestRecord | null>(null);
  const [loading, setLoading] = useState(true);
  const [notification, setNotification] = useState<{
    type: "success" | "error" | "info";
    message: string;
  } | null>(null);

  const [copiedField, setCopiedField] = useState<string | null>(null);
  const [candidateIndex, setCandidateIndex] = useState<number>(0);
  const [username, setUsername] = useState<string>("");
  const [password, setPassword] = useState<string>("");

  const canEdit = user?.role === "admin" || user?.role === "operator";

  useEffect(() => {
    if (!ref_no) return;
    setLoading(true);
    requestService
      .getRequest(ref_no)
      .then((res) => {
        setRecord(res.record);
        const cands = generateUsernameCandidates(
          res.record["ชื่อผู้ขอ (ภาษาอังกฤษ)"],
          res.record["รหัสพนักงานผู้ขอ"],
        );
        setCandidateIndex(0);
        setUsername(cands[0] || "");
        setPassword(generateRandomPassword(8));
      })
      .catch((err) =>
        setNotification({
          type: "error",
          message: err.message || "Request record not found",
        }),
      )
      .finally(() => setLoading(false));
  }, [ref_no]);

  if (loading) {
    return (
      <div className="p-8 flex items-center justify-center flex-1 min-h-[50vh]">
        <div className="text-center text-slate-400 dark:text-slate-500">
          <Loader2 className="w-8 h-8 text-blue-600 animate-spin mx-auto mb-2" />
          <p className="text-xs font-semibold">Loading request details...</p>
        </div>
      </div>
    );
  }

  if (!record) {
    return (
      <div className="p-8 max-w-xl mx-auto text-center mt-12">
        <div className="w-12 h-12 rounded-full bg-rose-50 dark:bg-rose-950/40 text-rose-500 dark:text-rose-400 flex items-center justify-center mx-auto mb-3 text-xl">
          <AlertTriangle className="w-6 h-6" />
        </div>
        <h2 className="text-lg font-bold text-slate-800 dark:text-slate-100">
          Request not found in system
        </h2>
        <p className="text-xs text-slate-400 dark:text-slate-500 mt-1">
          Ref No: {ref_no}
        </p>
        <Link href="/requests" className="mt-4 inline-block">
          <Button variant="primary">Back to Requests</Button>
        </Link>
      </div>
    );
  }

  const isCompleted = record.status === "completed";

  const handleToggle = async () => {
    if (!record["Ref No"]) return;
    try {
      const res = await requestService.toggleStatus(record["Ref No"]);
      setNotification({ type: "success", message: res.message });
      setRecord((prev) =>
        prev ? { ...prev, status: res.status as any } : null,
      );
    } catch (err: any) {
      setNotification({
        type: "error",
        message: err.message || "Failed to update status",
      });
    }
  };

  const copyToClipboard = (text: string, field: string) => {
    navigator.clipboard.writeText(text);
    setCopiedField(field);
    setTimeout(() => setCopiedField(null), 2000);
  };

  const department = record["แผนก"] || record["ฝ่าย"];
  const displayName = record["ชื่อผู้ขอ (ภาษาอังกฤษ)"];

  const adRequested = shouldAssignProxyGroup(record);
  const emailRequested =
    (record["E-mail (มีค่าใช้จ่าย)"] || "").trim().toUpperCase() === "Y";

  let standardScript = "";
  if (adRequested) {
    if (!username) {
      standardScript = "# Enter a username above to generate the AD script.";
    } else {
      try {
        standardScript = generateAdScript({
          record,
          username,
          displayName: displayName || "",
          department: department || "",
          password,
        });
      } catch (err: unknown) {
        const msg = err instanceof Error ? err.message : String(err);
        standardScript = `# Unable to generate AD script: ${msg}`;
      }
    }
  }

  let emailScript = "";
  let exchangeHybridScript = "";
  if (emailRequested) {
    if (!username) {
      emailScript = "# Enter a username above to generate the Email script.";
      exchangeHybridScript =
        "# Enter a username above to generate the Exchange Hybrid command.";
    } else {
      try {
        emailScript = generateEmailScript({
          record,
          username,
          displayName: displayName || "",
          department: department || "",
          password,
        });
      } catch (err: unknown) {
        const msg = err instanceof Error ? err.message : String(err);
        emailScript = `# Unable to generate Email script: ${msg}`;
      }

      try {
        exchangeHybridScript = generateExchangeHybridScript(username);
      } catch (err: unknown) {
        const msg = err instanceof Error ? err.message : String(err);
        exchangeHybridScript = `# Unable to generate Exchange Hybrid command: ${msg}`;
      }
    }
  }

  const handleRegenerateUsername = () => {
    if (!record) return;
    const cands = generateUsernameCandidates(
      record["ชื่อผู้ขอ (ภาษาอังกฤษ)"],
      record["รหัสพนักงานผู้ขอ"],
    );
    if (cands.length === 0) return;
    const nextIndex = (candidateIndex + 1) % cands.length;
    setCandidateIndex(nextIndex);
    setUsername(cands[nextIndex]);
    setNotification({
      type: "info",
      message: `Generated username variant (Round ${nextIndex + 1}/${cands.length}): ${cands[nextIndex]}`,
    });
  };

  const handleRegeneratePassword = () => {
    setPassword(generateRandomPassword(8));
    setNotification({
      type: "success",
      message: "Generated new secure password (temporary session)",
    });
  };

  const hospitals = record["โรงพยาบาล"]
    ? record["โรงพยาบาล"]
        .split(",")
        .map((h) => h.trim())
        .filter(Boolean)
    : [];

  const services = [
    {
      label: "Domain Phyathai (AD)",
      key: "Domain Phyathai (AD)",
      icon: Network,
    },
    {
      label: "Email Account",
      key: "E-mail (มีค่าใช้จ่าย)",
      icon: Mail,
    },
    {
      label: "External Web App",
      key: "External Web App",
      icon: Globe,
    },
    { label: "Internet", key: "Internet", icon: Wifi },
    {
      label: "VPN Access (Radiology)",
      key: "VPN (เฉพาะรังสีแพทย์)",
      icon: Shield,
    },
  ];

  return (
    <div className="space-y-6 w-full">
      {/* Breadcrumb / Back button */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <Link
          href="/requests"
          className="inline-flex items-center gap-2 text-xs sm:text-sm font-semibold text-slate-600 dark:text-slate-400 hover:text-blue-600 dark:hover:text-blue-400 transition"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Back to Requests</span>
        </Link>

        <span className="text-xs text-slate-400 dark:text-slate-500 font-mono">
          Ref No: {record["Ref No"]}
        </span>
      </div>

      {/* Notification Alert */}
      {notification && (
        <Alert
          type={notification.type}
          message={notification.message}
          onClose={() => setNotification(null)}
        />
      )}

      {/* Action Header Card */}
      <div className="bg-white dark:bg-slate-900 rounded-2xl p-4 sm:p-6 border border-slate-100 dark:border-slate-800 shadow-sm flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2 sm:gap-3">
            <h1 className="text-xl sm:text-2xl font-black text-slate-900 dark:text-slate-100 tracking-tight font-mono">
              {record["Ref No"]}
            </h1>
            <Badge variant={isCompleted ? "success" : "warning"}>
              {isCompleted ? "Completed" : "Pending"}
            </Badge>
            {record["ประเภทการขอ"] && (
              <Badge variant="neutral">{record["ประเภทการขอ"]}</Badge>
            )}
          </div>
          <p className="text-xs text-slate-400 dark:text-slate-500">
            Imported: {record.created_at || "-"}{" "}
            {record.updated_at && `• Updated: ${record.updated_at}`}
          </p>
        </div>

        {/* Status Toggle */}
        <div className="flex items-center gap-3 w-full md:w-auto justify-start md:justify-end">
          {canEdit && (
            <div className="flex items-center gap-2 bg-slate-50 dark:bg-slate-800 px-3 py-2 rounded-xl border border-slate-100 dark:border-slate-700">
              <span className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                Status:
              </span>
              <ToggleSwitch
                checked={isCompleted}
                onChange={handleToggle}
                size="sm"
              />
              <span
                className={`text-xs font-bold ${
                  isCompleted
                    ? "text-emerald-600 dark:text-emerald-400"
                    : "text-amber-600 dark:text-amber-400"
                }`}
              >
                {isCompleted ? "Completed" : "Pending"}
              </span>
            </div>
          )}
        </div>
      </div>

      {/* Hospital Tags (Multi-select display) */}
      {hospitals.length > 0 && (
        <div className="bg-white dark:bg-slate-900 rounded-2xl p-4 border border-slate-100 dark:border-slate-800 shadow-sm flex flex-wrap items-center gap-2">
          <span className="text-xs font-bold text-slate-500 dark:text-slate-400 mr-2 flex items-center gap-1.5">
            <Building2 className="w-4 h-4 text-blue-500" />
            Affiliated Hospitals:
          </span>
          {hospitals.map((h, i) => (
            <span
              key={i}
              className="px-2.5 py-1 rounded-lg bg-blue-50/80 dark:bg-blue-950/40 border border-blue-100 dark:border-blue-900/60 text-blue-600 dark:text-blue-400 text-xs font-semibold"
            >
              {h}
            </span>
          ))}
        </div>
      )}

      {/* Main Info Grid */}
      <div className="bg-white dark:bg-slate-900 rounded-2xl p-6 border border-slate-100 dark:border-slate-800 shadow-sm space-y-6">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {/* Left Column: Personal Info */}
          <div className="space-y-4">
            <h3 className="font-bold text-xs uppercase tracking-wider text-slate-400 dark:text-slate-500">
              Requester Information
            </h3>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="p-3 bg-slate-50 dark:bg-slate-800/60 rounded-xl">
                <span className="text-[10px] text-slate-400 dark:text-slate-500 block">
                  Full Name (TH)
                </span>
                <span className="font-bold text-slate-800 dark:text-slate-200 text-sm mt-0.5 block">
                  {record["ชื่อผู้ขอ (ภาษาไทย)"] || "-"}
                </span>
              </div>
              <div className="p-3 bg-slate-50 dark:bg-slate-800/60 rounded-xl">
                <span className="text-[10px] text-slate-400 dark:text-slate-500 block">
                  Full Name (EN)
                </span>
                <span className="font-bold text-slate-800 dark:text-slate-200 text-sm mt-0.5 block">
                  {record["ชื่อผู้ขอ (ภาษาอังกฤษ)"] || "-"}
                </span>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="p-3 bg-slate-50 dark:bg-slate-800/60 rounded-xl">
                <span className="text-[10px] text-slate-400 dark:text-slate-500 block">
                  Employee ID
                </span>
                <span className="font-bold text-slate-800 dark:text-slate-200 text-sm mt-0.5 block font-mono">
                  {record["รหัสพนักงานผู้ขอ"] || "-"}
                </span>
              </div>
              <div className="p-3 bg-slate-50 dark:bg-slate-800/60 rounded-xl">
                <span className="text-[10px] text-slate-400 dark:text-slate-500 block">
                  Citizen ID
                </span>
                <span className="font-bold text-slate-800 dark:text-slate-200 text-sm mt-0.5 block font-mono">
                  {record["เลขที่บัตรประชาชน"] || "-"}
                </span>
              </div>
            </div>

            <div className="p-3 bg-slate-50 dark:bg-slate-800/60 rounded-xl">
              <span className="text-[10px] text-slate-400 dark:text-slate-500 block">
                Position
              </span>
              <span className="font-bold text-slate-800 dark:text-slate-200 text-sm mt-0.5 block">
                {record["ตำแหน่ง"] || "-"}
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              <div className="p-2.5 bg-slate-50 dark:bg-slate-800/60 rounded-xl">
                <span className="text-[10px] text-slate-400 dark:text-slate-500 block">
                  Affiliation
                </span>
                <span className="font-semibold text-slate-800 dark:text-slate-200 text-xs mt-0.5 block">
                  {record["สังกัด"] || "-"}
                </span>
              </div>
              <div className="p-2.5 bg-slate-50 dark:bg-slate-800/60 rounded-xl">
                <span className="text-[10px] text-slate-400 dark:text-slate-500 block">
                  Division
                </span>
                <span className="font-semibold text-slate-800 dark:text-slate-200 text-xs mt-0.5 block">
                  {record["ฝ่าย"] || "-"}
                </span>
              </div>
              <div className="p-2.5 bg-slate-50 dark:bg-slate-800/60 rounded-xl">
                <span className="text-[10px] text-slate-400 dark:text-slate-500 block">
                  Department
                </span>
                <span className="font-semibold text-slate-800 dark:text-slate-200 text-xs mt-0.5 block">
                  {record["แผนก"] || "-"}
                </span>
              </div>
            </div>
          </div>

          {/* Right Column: Requested Services */}
          <div className="space-y-4">
            <h3 className="font-bold text-xs uppercase tracking-wider text-slate-400 dark:text-slate-500">
              Requested Permissions & Services
            </h3>

            <div className="space-y-2">
              {services.map((svc, i) => {
                const val = record[
                  svc.key as keyof RequestRecord
                ] as string;
                const isGranted = val && val.trim().toUpperCase() === "Y";
                const Icon = svc.icon;
                return (
                  <div
                    key={i}
                    className={`flex items-center justify-between p-3 rounded-xl border text-xs sm:text-sm ${
                      isGranted
                        ? "bg-emerald-50/70 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-800/60 text-emerald-900 dark:text-emerald-300 font-medium"
                        : "bg-slate-50 dark:bg-slate-800/50 border-slate-100 dark:border-slate-700 text-slate-400 dark:text-slate-500"
                    }`}
                  >
                    <div className="flex items-center gap-2.5">
                      <Icon
                        className={`w-4 h-4 ${
                          isGranted
                            ? "text-emerald-600 dark:text-emerald-400"
                            : "text-slate-300 dark:text-slate-600"
                        }`}
                      />
                      <span>{svc.label}</span>
                    </div>
                    <span
                      className={`px-2.5 py-0.5 rounded-lg font-bold text-xs ${
                        isGranted
                          ? "bg-emerald-200 dark:bg-emerald-800/60 text-emerald-800 dark:text-emerald-200"
                          : "bg-slate-200/60 dark:bg-slate-700 text-slate-500 dark:text-slate-400"
                      }`}
                    >
                      {isGranted ? "Y" : "-"}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        {/* Center */}
        <div className="p-3 bg-slate-50 dark:bg-slate-800/60 rounded-xl">
          <span className="text-[11px] text-slate-400 dark:text-slate-500 block">
            Additional Information
          </span>
          <div className="mt-1 text-xs text-slate-700 dark:text-slate-300 whitespace-pre-wrap min-h-[50px]">
            {record["ข้อมูลเพิ่มเติม"] || "-"}
          </div>
        </div>
      </div>

      {/* Credential Tiles */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 bg-slate-900 p-4 rounded-2xl text-white shadow-sm">
        <div className="bg-slate-800/80 p-3.5 rounded-xl border border-slate-700/60 flex items-center justify-between">
          <div>
            <span className="text-[11px] text-slate-400 block font-medium">
              Active Directory Username
            </span>
            <span className="font-mono font-bold text-blue-300 text-sm tracking-wide select-all">
              {username || "-"}
            </span>
          </div>
          <div className="flex items-center gap-1">
            {canEdit && (
              <button
                type="button"
                onClick={handleRegenerateUsername}
                className="p-2 text-slate-400 hover:text-white rounded-lg hover:bg-slate-700 transition cursor-pointer"
                title="Generate next username variant"
              >
                <RotateCw className="w-3.5 h-3.5" />
              </button>
            )}
            <button
              type="button"
              onClick={() => copyToClipboard(username, "user")}
              className="p-2 text-slate-400 hover:text-white rounded-lg hover:bg-slate-700 transition cursor-pointer"
              title="Copy username"
            >
              {copiedField === "user" ? (
                <Check className="w-3.5 h-3.5 text-emerald-400" />
              ) : (
                <Copy className="w-3.5 h-3.5" />
              )}
            </button>
          </div>
        </div>

        <div className="bg-slate-800/80 p-3.5 rounded-xl border border-slate-700/60">
          <div className="flex items-center justify-between">
            <div>
              <span className="text-[11px] text-slate-400 block font-medium">
                Password
              </span>
              <span className="font-mono font-bold text-amber-300 text-sm tracking-wide select-all">
                {password || "-"}
              </span>
            </div>
            <div className="flex items-center gap-1">
              {canEdit && (
                <button
                  type="button"
                  onClick={handleRegeneratePassword}
                  className="p-2 text-slate-400 hover:text-white rounded-lg hover:bg-slate-700 transition cursor-pointer"
                  title="Generate new temporary password"
                >
                  <RotateCw className="w-3.5 h-3.5" />
                </button>
              )}
              <button
                type="button"
                onClick={() => copyToClipboard(password, "pass")}
                className="p-2 text-slate-400 hover:text-white rounded-lg hover:bg-slate-700 transition cursor-pointer"
                title="Copy password"
              >
                {copiedField === "pass" ? (
                  <Check className="w-3.5 h-3.5 text-emerald-400" />
                ) : (
                  <Copy className="w-3.5 h-3.5" />
                )}
              </button>
            </div>
          </div>
        </div>
      </div>

      {adRequested && (
        <div className="grid gap-3 bg-slate-900 p-4 rounded-2xl text-white shadow-sm">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-800 pb-3">
            <div className="flex items-center gap-2">
              <Terminal className="w-4 h-4 text-amber-400" />
              <h3 className="text-sm font-bold text-slate-100">
                AD Account Creation Script
              </h3>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <Button
                variant="outline"
                size="sm"
                onClick={() => copyToClipboard(standardScript, "fullScript")}
              >
                {copiedField === "fullScript" ? (
                  <Check className="w-3.5 h-3.5 text-emerald-400" />
                ) : (
                  <Copy className="w-3.5 h-3.5" />
                )}
                <span>
                  {copiedField === "fullScript" ? "Copied" : "Copy Script"}
                </span>
              </Button>
            </div>
          </div>

          <pre className="p-4 rounded-xl font-mono text-xs text-slate-200 overflow-x-auto whitespace-pre leading-relaxed border border-slate-800">
            {standardScript}
          </pre>
        </div>
      )}

      {/* Email Provisioning Section (Visible only if Email requested) */}
      {emailRequested && (
        <>
          {/* Email Account Creation Script */}
          <div className="grid gap-3 bg-slate-900 p-4 rounded-2xl text-white shadow-sm">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-800 pb-3">
              <div className="flex items-center gap-2">
                <Mail className="w-4 h-4 text-blue-400" />
                <h3 className="text-sm font-bold text-slate-100">
                  Email Account Creation Script
                </h3>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => copyToClipboard(emailScript, "emailScript")}
                >
                  {copiedField === "emailScript" ? (
                    <Check className="w-3.5 h-3.5 text-emerald-400" />
                  ) : (
                    <Copy className="w-3.5 h-3.5" />
                  )}
                  <span>
                    {copiedField === "emailScript" ? "Copied" : "Copy Script"}
                  </span>
                </Button>
              </div>
            </div>

            <pre className="p-4 rounded-xl font-mono text-xs text-slate-200 overflow-x-auto whitespace-pre leading-relaxed border border-slate-800">
              {emailScript}
            </pre>
          </div>

          {/* Exchange Hybrid Mailbox Script */}
          <div className="grid gap-3 bg-slate-900 p-4 rounded-2xl text-white shadow-sm">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-800 pb-3">
              <div className="flex items-center gap-2">
                <Server className="w-4 h-4 text-indigo-400" />
                <h3 className="text-sm font-bold text-slate-100">
                  Exchange Hybrid Mailbox Script
                </h3>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() =>
                    copyToClipboard(exchangeHybridScript, "hybridScript")
                  }
                >
                  {copiedField === "hybridScript" ? (
                    <Check className="w-3.5 h-3.5 text-emerald-400" />
                  ) : (
                    <Copy className="w-3.5 h-3.5" />
                  )}
                  <span>
                    {copiedField === "hybridScript" ? "Copied" : "Copy Script"}
                  </span>
                </Button>
              </div>
            </div>

            <pre className="p-4 rounded-xl font-mono text-xs text-slate-200 overflow-x-auto whitespace-pre leading-relaxed border border-slate-800">
              {exchangeHybridScript}
            </pre>
          </div>
        </>
      )}
    </div>
  );
}

