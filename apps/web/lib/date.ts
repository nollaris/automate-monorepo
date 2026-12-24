export interface FormatThaiDateTimeOptions {
  includeSeconds?: boolean;
}

const NAIVE_SQL_DATETIME_RE = /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}(\.\d+)?$/;

const BANGKOK_PARTS_FORMATTER = new Intl.DateTimeFormat("en-GB", {
  timeZone: "Asia/Bangkok",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  second: "2-digit",
  hourCycle: "h23",
});

function parseTimestamp(value: string): Date | null {
  const trimmed = value.trim();
  if (!trimmed) return null;

  // Legacy backend responses emitted naive UTC strings without timezone offset.
  const normalized = NAIVE_SQL_DATETIME_RE.test(trimmed)
    ? `${trimmed.replace(" ", "T")}Z`
    : trimmed;

  const date = new Date(normalized);
  return Number.isNaN(date.getTime()) ? null : date;
}

/**
 * Formats an ISO-8601 or SQL timestamp string as YYYY-MM-DD HH:mm[:ss] in Asia/Bangkok (UTC+7).
 */
export function formatThaiDateTime(
  value?: string | null,
  options: FormatThaiDateTimeOptions = {},
): string {
  if (!value) return "-";
  const date = parseTimestamp(value);
  if (!date) return value;

  const parts = Object.fromEntries(
    BANGKOK_PARTS_FORMATTER.formatToParts(date).map((p) => [p.type, p.value]),
  );
  const datePart = `${parts.year}-${parts.month}-${parts.day}`;
  const timePart = options.includeSeconds
    ? `${parts.hour}:${parts.minute}:${parts.second}`
    : `${parts.hour}:${parts.minute}`;

  return `${datePart} ${timePart}`;
}

/**
 * Formats an ISO-8601 or SQL timestamp string as HH:mm in Asia/Bangkok (UTC+7).
 */
export function formatThaiTime(value?: string | null): string {
  if (!value) return "-";
  const date = parseTimestamp(value);
  if (!date) return "-";

  const parts = Object.fromEntries(
    BANGKOK_PARTS_FORMATTER.formatToParts(date).map((p) => [p.type, p.value]),
  );
  return `${parts.hour}:${parts.minute}`;
}
