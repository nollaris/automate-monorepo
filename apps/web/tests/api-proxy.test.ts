import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { NextRequest } from "next/server";
import { GET, POST } from "../app/api/[...path]/route";

describe("runtime API proxy route", () => {
  const originalNextPublicApiUrl = process.env.NEXT_PUBLIC_API_URL;
  const originalNextPublicApi = process.env.NEXT_PUBLIC_API;
  const originalApiUrl = process.env.API_URL;

  beforeEach(() => {
    vi.restoreAllMocks();
  });

  afterEach(() => {
    if (originalNextPublicApiUrl === undefined) {
      delete process.env.NEXT_PUBLIC_API_URL;
    } else {
      process.env.NEXT_PUBLIC_API_URL = originalNextPublicApiUrl;
    }
    if (originalNextPublicApi === undefined) {
      delete process.env.NEXT_PUBLIC_API;
    } else {
      process.env.NEXT_PUBLIC_API = originalNextPublicApi;
    }
    if (originalApiUrl === undefined) {
      delete process.env.API_URL;
    } else {
      process.env.API_URL = originalApiUrl;
    }
  });

  it("reads NEXT_PUBLIC_API_URL at runtime and forwards path, query, headers, and Set-Cookie", async () => {
    process.env.NEXT_PUBLIC_API_URL = "http://api:8000";

    const mockFetch = vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
      new Response(JSON.stringify({ ok: true }), {
        status: 200,
        headers: {
          "content-type": "application/json",
          "set-cookie": "access_token=abc; Path=/; HttpOnly",
        },
      }),
    );

    const req = new NextRequest(
      "http://localhost:3000/api/v1/auth/login?next=%2F",
      {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ username: "admin", password: "secret" }),
      },
    );

    const res = await POST(req, {
      params: Promise.resolve({ path: ["v1", "auth", "login"] }),
    });

    expect(mockFetch).toHaveBeenCalledTimes(1);
    const [calledUrl, calledInit] = mockFetch.mock.calls[0]!;
    expect(calledUrl.toString()).toBe(
      "http://api:8000/api/v1/auth/login?next=%2F",
    );
    expect(calledInit?.method).toBe("POST");
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ ok: true });
    expect(res.headers.get("set-cookie")).toContain("access_token=abc");
  });

  it("returns 502 when upstream API is unreachable", async () => {
    process.env.NEXT_PUBLIC_API_URL = "http://api:8000";
    vi.spyOn(console, "error").mockImplementation(() => {});
    vi.spyOn(globalThis, "fetch").mockRejectedValueOnce(
      new Error("connect ECONNREFUSED"),
    );

    const req = new NextRequest("http://localhost:3000/api/v1/health");
    const res = await GET(req, {
      params: Promise.resolve({ path: ["v1", "health"] }),
    });

    expect(res.status).toBe(502);
    expect(await res.json()).toEqual({ detail: "Upstream API unavailable" });
  });
});
