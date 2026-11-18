import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { LoginForm } from "../app/(auth)/login/_components/login-form";

const replaceMock = vi.fn();
const loginMock = vi.fn();

vi.mock("next/navigation", () => ({
  useRouter: () => ({
    replace: replaceMock,
  }),
}));

vi.mock("@/context/auth-context", () => ({
  useAuth: () => ({
    login: loginMock,
  }),
}));

describe("LoginForm", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    loginMock.mockResolvedValue({ id: 1, username: "operator" });
    window.history.replaceState({}, "", "/login");
  });

  it("redirects to / after login even when a from query param is present", async () => {
    window.history.replaceState({}, "", "/login?from=%2Frequests");
    render(<LoginForm />);

    fireEvent.change(screen.getByPlaceholderText("e.g. operator"), {
      target: { value: "operator" },
    });
    fireEvent.change(screen.getByPlaceholderText("••••••••"), {
      target: { value: "secret123" },
    });
    fireEvent.click(screen.getByRole("button", { name: /sign in/i }));

    await waitFor(() => {
      expect(loginMock).toHaveBeenCalledWith("operator", "secret123");
      expect(replaceMock).toHaveBeenCalledWith("/");
    });
  });
});
