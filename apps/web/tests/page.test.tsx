import { describe, it, expect, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import RootPage from "../app/(app)/(root)/page";

// Mock api service
vi.mock("@/lib/api", () => ({
  requestService: {
    getData: vi.fn().mockResolvedValue({ records: [], total: 0 }),
  },
}));

describe("RootPage", () => {
  it("renders dashboard page content", () => {
    render(<RootPage />);
    expect(screen.getByText("Dashboard Overview")).toBeInTheDocument();
  });
});
