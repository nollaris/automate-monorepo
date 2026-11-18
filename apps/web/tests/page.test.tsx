import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import RootPage from "../app/(app)/(root)/page";
import { requestService } from "@/lib/api";

// Mock api service
vi.mock("@/lib/api", () => ({
  requestService: {
    getSummary: vi.fn(),
  },
}));

function renderWithQuery(ui: React.ReactElement) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={client}>{ui}</QueryClientProvider>,
  );
}

describe("RootPage", () => {
  beforeEach(() => {
    vi.mocked(requestService.getSummary).mockReset();
  });

  it("renders dashboard page content without AD Domain Scope card", async () => {
    vi.mocked(requestService.getSummary).mockResolvedValue({
      total: 0,
      completed: 0,
      pending: 0,
      recent_records: [],
    });

    renderWithQuery(<RootPage />);
    expect(screen.getByText("Dashboard Overview")).toBeInTheDocument();
    expect(screen.queryByText("AD Domain Scope")).not.toBeInTheDocument();
  });

  it("fetches summary in a single call to compute dashboard totals and recent records", async () => {
    vi.mocked(requestService.getSummary).mockResolvedValueOnce({
      total: 3,
      completed: 1,
      pending: 2,
      recent_records: [
        { "Ref No": "ITUPYT1-26-001", status: "pending" },
        { "Ref No": "ITUPYT1-26-003", status: "pending" },
        { "Ref No": "ITUPYT1-26-002", status: "completed" },
      ],
    });

    renderWithQuery(<RootPage />);

    await waitFor(() => {
      expect(screen.getByText("3")).toBeInTheDocument();
    });
    expect(vi.mocked(requestService.getSummary)).toHaveBeenCalledTimes(1);
  });
});
