import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import AppLayout from "../app/(app)/layout";

const pushMock = vi.fn();
const replaceMock = vi.fn();
const refreshMock = vi.fn();
const refreshUserMock = vi.fn();
const logoutMock = vi.fn();
const changePasswordMock = vi.fn();

let mockUser: {
  id: number;
  username: string;
  role: string;
  must_change_password: boolean;
} | null = null;

vi.mock("next/navigation", () => ({
  usePathname: () => "/",
  useRouter: () => ({
    push: pushMock,
    replace: replaceMock,
    refresh: refreshMock,
  }),
}));

vi.mock("@/context/auth-context", () => ({
  useAuth: () => ({
    user: mockUser,
    token: mockUser ? "mock-token" : null,
    isLoading: false,
    login: vi.fn(),
    logout: logoutMock,
    refreshUser: refreshUserMock,
  }),
}));

vi.mock("@/lib/api", () => ({
  authService: {
    changePassword: (...args: unknown[]) => changePasswordMock(...args),
  },
}));

vi.mock("@/components/app-sidebar", () => ({
  AppSidebar: () => <aside data-testid="sidebar">Sidebar</aside>,
}));

vi.mock("@/components/site-header", () => ({
  SiteHeader: () => <header data-testid="site-header">Header</header>,
}));

describe("First-login force change password modal", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockUser = {
      id: 1,
      username: "operator",
      role: "admin",
      must_change_password: true,
    };
    changePasswordMock.mockResolvedValue({
      message: "Password updated successfully.",
    });
    refreshUserMock.mockResolvedValue(undefined);
  });

  it("renders the dashboard and opens the blurred modal without redirecting to /change-password", () => {
    render(
      <AppLayout>
        <div>Dashboard Content</div>
      </AppLayout>,
    );

    expect(pushMock).not.toHaveBeenCalled();
    expect(screen.getByText("Dashboard Content")).toBeInTheDocument();

    const dialog = screen.getByRole("dialog");
    expect(dialog).toBeInTheDocument();
    expect(dialog).toHaveAttribute("aria-modal", "true");
    expect(
      screen.getByText(
        "First-time login: please set your operational password.",
      ),
    ).toBeInTheDocument();

    const backdrop = document.querySelector(".backdrop-blur-sm");
    expect(backdrop).not.toBeNull();
  });

  it("does not close the modal on Escape key or backdrop click", () => {
    render(
      <AppLayout>
        <div>Dashboard Content</div>
      </AppLayout>,
    );

    const dialog = screen.getByRole("dialog");
    const backdrop = document.querySelector(".backdrop-blur-sm") as HTMLElement;

    fireEvent.keyDown(window, { key: "Escape" });
    fireEvent.click(backdrop);

    expect(screen.getByRole("dialog")).toBeInTheDocument();
  });

  it("submits new password and refreshes user without redirecting away from dashboard", async () => {
    render(
      <AppLayout>
        <div>Dashboard Content</div>
      </AppLayout>,
    );

    const passwordInputs = screen.getAllByPlaceholderText("••••••••");
    fireEvent.change(passwordInputs[0], { target: { value: "Abcd@234" } });
    fireEvent.change(passwordInputs[1], { target: { value: "Abcd@234" } });

    fireEvent.click(screen.getByRole("button", { name: /save password/i }));

    await waitFor(() => {
      expect(changePasswordMock).toHaveBeenCalledWith("Abcd@234", "Abcd@234");
      expect(refreshUserMock).toHaveBeenCalled();
    });

    expect(pushMock).not.toHaveBeenCalled();
  });

  it("does not render the modal when must_change_password is false", () => {
    mockUser = {
      id: 1,
      username: "operator",
      role: "admin",
      must_change_password: false,
    };

    render(
      <AppLayout>
        <div>Dashboard Content</div>
      </AppLayout>,
    );

    expect(screen.getByText("Dashboard Content")).toBeInTheDocument();
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });
});
