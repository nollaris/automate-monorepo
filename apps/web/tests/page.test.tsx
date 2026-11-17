import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import RootPage from "../app/(app)/(root)/page";
import { requestService } from "@/lib/api";

// Mock api service
vi.mock("@/lib/api", () => ({
  requestService: {
    getData: vi.fn(),
  },
}));

describe("RootPage", () => {
  beforeEach(() => {
    vi.mocked(requestService.getData).mockReset();
  });

  it("renders dashboard page content without AD Domain Scope card", async () => {
    vi.mocked(requestService.getData).mockResolvedValue({
      records: [],
      columns: [],
      total: 0,
    });

    render(<RootPage />);
    expect(screen.getByText("Dashboard Overview")).toBeInTheDocument();
    expect(screen.queryByText("AD Domain Scope")).not.toBeInTheDocument();
  });

  it("fetches all pages when total_pages > 1 to compute full dashboard totals", async () => {
    vi.mocked(requestService.getData)
      .mockResolvedValueOnce({
        records: [
          { "Ref No": "ITUPYT1-26-001", status: "pending" },
          { "Ref No": "ITUPYT1-26-002", status: "completed" },
        ],
        columns: [],
        total: 3,
        meta: { page: 1, limit: 200, total: 3, total_pages: 2, columns: [] },
      })
      .mockResolvedValueOnce({
        records: [{ "Ref No": "ITUPYT1-26-003", status: "pending" }],
        columns: [],
        total: 3,
        meta: { page: 2, limit: 200, total: 3, total_pages: 2, columns: [] },
      });

    render(<RootPage />);

    await waitFor(() => {
      expect(screen.getByText("3")).toBeInTheDocument();
    });
    expect(vi.mocked(requestService.getData)).toHaveBeenCalledTimes(2);
  });
});
