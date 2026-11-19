import { describe, it, expect, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { RequestDetailView } from "../app/(app)/requests/[ref_no]/_components/request-detail-view";
import { requestService } from "@/lib/api";
import type { RequestRecord } from "@/types";

function renderWithQuery(ui: React.ReactElement) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={client}>{ui}</QueryClientProvider>,
  );
}

vi.mock("next/navigation", () => ({
  useParams: () => ({ ref_no: "ITUPYTN-26-00835" }),
}));

vi.mock("@/context/auth-context", () => ({
  useAuth: () => ({
    user: { id: 1, username: "admin", full_name: "Admin", role: "admin" },
  }),
}));

vi.mock("@/lib/api", () => ({
  requestService: {
    getCandidates: vi.fn().mockResolvedValue({ candidates: ["preeyaphon.c"] }),
    getAccounts: vi.fn().mockResolvedValue({ accounts: [] }),
    getAuditTrails: vi.fn().mockResolvedValue({ audit_trails: [] }),
    checkUsername: vi.fn().mockResolvedValue({ available: true }),
    toggleStatus: vi.fn().mockResolvedValue({ status: "completed", message: "Status updated" }),
    createAccount: vi.fn().mockResolvedValue({}),
  },
}));

const baseRecord: RequestRecord = {
  "Ref No": "ITUPYTN-26-00835",
  ประเภทการขอ: "ขอ Username",
  "ชื่อผู้ขอ (ภาษาไทย)": "ปรียาพร จำรัสกุล",
  "ชื่อผู้ขอ (ภาษาอังกฤษ)": "PREEYAPHON CHAMRATKUN",
  รหัสพนักงานผู้ขอ: "597034",
  ตำแหน่ง: "พยาบาลวิชาชีพ",
  สังกัด: "โรงพยาบาลพญาไท นวมินทร์",
  ฝ่าย: "ฝ่ายการพยาบาล",
  แผนก: "แผนกผู้ป่วยวิกฤต",
  "Domain Phyathai (AD)": "Y",
  "E-mail (มีค่าใช้จ่าย)": "Y",
  ข้อมูลเพิ่มเติม:
    "ขอสิทธิ์ระบบ e-MAR (ยื่นคำขอแทนโดย: พิมพ์ลดา รวีเลิศกุลภัทร์ (รหัสพนักงาน: 750457))",
  "ชื่อผู้เขียน (ภาษาไทย)": "พิมพ์ลดา รวีเลิศกุลภัทร์",
  "ชื่อผู้เขียน (ภาษาอังกฤษ)": "PIMLADA RAWEELOESKULLAPAT",
  รหัสพนักงานผู้เขียน: "750457",
  status: "pending",
};

describe("RequestDetailView submitter & proxy warning", () => {
  it("renders submitter details above Account holder and shows only additional notes in Notes / Remarks", () => {
    const multilineRecord: RequestRecord = {
      ...baseRecord,
      ข้อมูลเพิ่มเติม:
        "ขอสิทธิ์ระบบ e-MAR\nบรรทัดที่ 2 (ยื่นคำขอแทนโดย: พิมพ์ลดา รวีเลิศกุลภัทร์ (รหัสพนักงาน: 750457))",
    };

    const { container } = renderWithQuery(
      <RequestDetailView initialRecord={multilineRecord} />,
    );

    expect(screen.getByText("ขอแทน (On behalf)")).toBeInTheDocument();
    expect(screen.getByText("ผู้เขียนคำขอ (ยื่นขอแทน):")).toBeInTheDocument();
    expect(
      screen.getByText("เจ้าของบัญชีที่จะสร้าง (Account holder)"),
    ).toBeInTheDocument();
    expect(
      screen.getAllByText(/พิมพ์ลดา รวีเลิศกุลภัทร์/).length,
    ).toBeGreaterThan(0);
    expect(screen.getByText("#750457")).toBeInTheDocument();

    // Preserves multi-line additional notes while stripping trailing proxy text
    expect(screen.getByText(/ขอสิทธิ์ระบบ e-MAR/)).toBeInTheDocument();
    expect(screen.getByText(/บรรทัดที่ 2/)).toBeInTheDocument();
    expect(screen.queryByText(/ยื่นคำขอแทนโดย:/)).not.toBeInTheDocument();

    // Submitter block appears above Account holder & Entitlements
    const text = container.textContent || "";
    expect(text.indexOf("ผู้เขียนคำขอ (ยื่นขอแทน):")).toBeLessThan(
      text.indexOf("เจ้าของบัญชีที่จะสร้าง (Account holder)"),
    );
    expect(text.indexOf("ผู้เขียนคำขอ (ยื่นขอแทน):")).toBeLessThan(
      text.indexOf("Entitlements:"),
    );
  });

  it("opens status confirmation modal before toggling status", async () => {
    if (typeof window !== "undefined" && !window.PointerEvent) {
      window.PointerEvent = window.MouseEvent as typeof PointerEvent;
    }
    renderWithQuery(<RequestDetailView initialRecord={baseRecord} />);

    const statusSwitch = screen.getByRole("switch", {
      name: "Provisioning status",
    });
    fireEvent.click(statusSwitch);

    expect(
      await screen.findByText("Mark request as Provisioned"),
    ).toBeInTheDocument();
    expect(requestService.toggleStatus).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole("button", { name: "Mark Provisioned" }));

    await waitFor(() => {
      expect(requestService.toggleStatus).toHaveBeenCalledWith(
        "ITUPYTN-26-00835",
      );
    });
  });

  it("does not render submitter row when request is not on behalf", () => {
    const directRecord: RequestRecord = {
      ...baseRecord,
      "ชื่อผู้เขียน (ภาษาไทย)": "",
      "ชื่อผู้เขียน (ภาษาอังกฤษ)": "",
      รหัสพนักงานผู้เขียน: "",
      ข้อมูลเพิ่มเติม: "ขอสิทธิ์ระบบ e-MAR",
    };

    renderWithQuery(<RequestDetailView initialRecord={directRecord} />);
    expect(
      screen.queryByText("ผู้เขียนคำขอ (ยื่นขอแทน):"),
    ).not.toBeInTheDocument();
    expect(screen.queryByText("ขอแทน (On behalf)")).not.toBeInTheDocument();
  });

  it("renders proxy parse warning banner when present and omits AD + Proxy-General badge", () => {
    const warnRecord: RequestRecord = {
      ...baseRecord,
      Internet: "Y",
      proxy_parse_warning:
        "ตรวจพบการติ๊ก 'ขอแทน' แต่ไม่พบข้อมูลผู้ขอแทนใน PDF",
    };

    renderWithQuery(<RequestDetailView initialRecord={warnRecord} />);
    expect(
      screen.getByText("ตรวจพบการติ๊ก 'ขอแทน' แต่ไม่พบข้อมูลผู้ขอแทนใน PDF"),
    ).toBeInTheDocument();
    expect(screen.queryByText("AD + Proxy-General")).not.toBeInTheDocument();
  });

  it("shows only Mailbox Script and hides Exchange Hybrid for VPN requests", () => {
    const vpnRecord: RequestRecord = {
      ...baseRecord,
      "Domain Phyathai (AD)": "",
      "E-mail (มีค่าใช้จ่าย)": "",
      "VPN (เฉพาะรังสีแพทย์)": "Y",
    };

    renderWithQuery(<RequestDetailView initialRecord={vpnRecord} />);
    expect(screen.getByText("Mailbox")).toBeInTheDocument();
    expect(screen.queryByText("Exchange Hybrid")).not.toBeInTheDocument();
    expect(screen.queryByText("AD account")).not.toBeInTheDocument();
  });
});
