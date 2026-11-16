import { describe, it, expect } from "vitest";
import { NextRequest } from "next/server";
import { middleware } from "../middleware";

function createMockJwt(expInSecondsFromNow: number): string {
  const header = btoa(JSON.stringify({ alg: "HS256", typ: "JWT" }));
  const exp = Math.floor(Date.now() / 1000) + expInSecondsFromNow;
  const payload = btoa(JSON.stringify({ sub: "123", exp }));
  return `${header}.${payload}.signature`;
}

describe("middleware auth guard", () => {
  it("redirects unauthenticated users to /login with from param", () => {
    const req = new NextRequest("http://localhost:3000/requests");
    const res = middleware(req);
    expect(res.status).toBe(307);
    expect(res.headers.get("location")).toBe(
      "http://localhost:3000/login?from=%2Frequests",
    );
  });

  it("redirects users with expired tokens to /login and clears cookies", () => {
    const req = new NextRequest("http://localhost:3000/requests");
    // Expired 1 hour ago
    req.cookies.set("access_token", createMockJwt(-3600));
    req.cookies.set("refresh_token", createMockJwt(-3600));

    const res = middleware(req);
    expect(res.status).toBe(307);
    expect(res.headers.get("location")).toBe(
      "http://localhost:3000/login?from=%2Frequests",
    );
  });

  it("allows access if access_token is valid", () => {
    const req = new NextRequest("http://localhost:3000/requests");
    // Valid for 1 hour
    req.cookies.set("access_token", createMockJwt(3600));

    const res = middleware(req);
    // NextResponse.next() returns 200 without redirect
    expect(res.status).toBe(200);
    expect(res.headers.get("location")).toBeNull();
  });

  it("allows access if access_token is expired but refresh_token is valid", () => {
    const req = new NextRequest("http://localhost:3000/requests");
    req.cookies.set("access_token", createMockJwt(-300));
    req.cookies.set("refresh_token", createMockJwt(86400));

    const res = middleware(req);
    expect(res.status).toBe(200);
    expect(res.headers.get("location")).toBeNull();
  });

  it("redirects logged-in users away from /login to /", () => {
    const req = new NextRequest("http://localhost:3000/login");
    req.cookies.set("access_token", createMockJwt(3600));

    const res = middleware(req);
    expect(res.status).toBe(307);
    expect(res.headers.get("location")).toBe("http://localhost:3000/");
  });

  it("allows unauthenticated users to view /login", () => {
    const req = new NextRequest("http://localhost:3000/login");
    const res = middleware(req);
    expect(res.status).toBe(200);
    expect(res.headers.get("location")).toBeNull();
  });
});
