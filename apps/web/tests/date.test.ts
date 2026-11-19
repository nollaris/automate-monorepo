import { describe, it, expect } from "vitest";
import { formatThaiDateTime } from "@/lib/date";

describe("formatThaiDateTime", () => {
  it("returns '-' for empty or null values", () => {
    expect(formatThaiDateTime()).toBe("-");
    expect(formatThaiDateTime(null)).toBe("-");
    expect(formatThaiDateTime("")).toBe("-");
  });

  it("converts UTC ISO-8601 timestamps to YYYY-MM-DD HH:mm in Asia/Bangkok (UTC+7)", () => {
    expect(formatThaiDateTime("2027-10-30T07:43:00+00:00")).toBe(
      "2027-10-30 14:43",
    );
  });

  it("handles midnight rollover across UTC to Asia/Bangkok", () => {
    expect(formatThaiDateTime("2027-10-30T17:05:09Z", { includeSeconds: true })).toBe(
      "2027-10-31 00:05:09",
    );
  });

  it("treats legacy naive SQL datetime strings as UTC before converting to Asia/Bangkok", () => {
    expect(
      formatThaiDateTime("2026-11-19 07:43:15", { includeSeconds: true }),
    ).toBe("2026-11-19 14:43:15");
  });

  it("returns the raw string when input cannot be parsed as a date", () => {
    expect(formatThaiDateTime("not-a-date")).toBe("not-a-date");
  });
});
