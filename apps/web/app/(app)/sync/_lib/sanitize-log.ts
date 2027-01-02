/**
 * Masks sensitive credential values in portal synchronization log lines.
 */
export function sanitizeSyncLogLine(
  line: string,
  secretValue?: string,
): string {
  let sanitized = line;
  if (secretValue && secretValue.length >= 2) {
    sanitized = sanitized.split(secretValue).join("********");
  }
  sanitized = sanitized.replace(
    /((?:password|passwd|pwd|secret|token|authorization)\s*[:=]\s*)(?:"[^"]*"|'[^']*'|[^\s,;]+)/gi,
    "$1********",
  );
  return sanitized;
}
