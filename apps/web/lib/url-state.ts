const ASCII_PRINTABLE_PATTERN = /^[\x20-\x7E]+$/;

export function encodeBase64Url(value: string): string {
  const bytes = new TextEncoder().encode(value);
  let binary = "";
  bytes.forEach((b) => {
    binary += String.fromCharCode(b);
  });
  return btoa(binary)
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");
}

export function decodeBase64Url(encoded: string): string | null {
  try {
    const padded =
      encoded.replace(/-/g, "+").replace(/_/g, "/") +
      "=".repeat((4 - (encoded.length % 4)) % 4);
    const binary = atob(padded);
    const bytes = Uint8Array.from(binary, (c) => c.charCodeAt(0));
    return new TextDecoder().decode(bytes);
  } catch {
    return null;
  }
}

export function readSearchParam(params: Pick<URLSearchParams, "get">): string {
  const qb = params.get("qb");
  if (qb) {
    const decoded = decodeBase64Url(qb);
    if (decoded !== null) return decoded;
  }
  return params.get("q") ?? "";
}

export function writeSearchParam(params: URLSearchParams, value: string): void {
  params.delete("q");
  params.delete("qb");
  if (!value) return;
  if (ASCII_PRINTABLE_PATTERN.test(value)) {
    params.set("q", value);
  } else {
    params.set("qb", encodeBase64Url(value));
  }
}

export function parsePositiveIntParam(
  raw: string | null,
  fallback = 1,
): number {
  if (!raw) return fallback;
  const parsed = Number(raw);
  return Number.isInteger(parsed) && parsed >= 1 ? parsed : fallback;
}

export function buildUrlWithParams(
  basePath: string,
  params: URLSearchParams,
): string {
  const qs = params.toString();
  return qs ? `${basePath}?${qs}` : basePath;
}

export function replaceUrlQuery(
  basePath: string,
  params: URLSearchParams,
): string {
  const targetUrl = buildUrlWithParams(basePath, params);
  if (typeof window !== "undefined") {
    const currentUrl = `${window.location.pathname}${window.location.search}`;
    if (currentUrl !== targetUrl) {
      window.history.replaceState(null, "", targetUrl);
    }
  }
  return targetUrl;
}
