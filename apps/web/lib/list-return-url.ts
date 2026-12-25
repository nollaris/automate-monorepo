const RETURN_URL_KEY_PREFIX = "list_return_url:";
const ACTION_NOTICE_KEY = "request_action_notice";

function isSafeReturnUrl(basePath: string, candidate: string): boolean {
  if (!candidate || candidate.startsWith("//") || candidate.includes("://")) {
    return false;
  }
  return candidate === basePath || candidate.startsWith(`${basePath}?`);
}

export function saveListReturnUrl(basePath: string, url: string): void {
  if (typeof window === "undefined") return;
  if (!isSafeReturnUrl(basePath, url)) return;
  try {
    sessionStorage.setItem(`${RETURN_URL_KEY_PREFIX}${basePath}`, url);
  } catch {
    // Ignore storage restrictions
  }
}

export function getListReturnUrl(basePath: string): string {
  if (typeof window === "undefined") return basePath;
  try {
    const saved = sessionStorage.getItem(`${RETURN_URL_KEY_PREFIX}${basePath}`);
    if (saved && isSafeReturnUrl(basePath, saved)) {
      return saved;
    }
  } catch {
    // Ignore storage restrictions
  }
  return basePath;
}

export function clearAllListReturnUrls(): void {
  if (typeof window === "undefined") return;
  try {
    const keysToRemove: string[] = [];
    for (let i = 0; i < sessionStorage.length; i += 1) {
      const key = sessionStorage.key(i);
      if (
        key &&
        (key.startsWith(RETURN_URL_KEY_PREFIX) || key === ACTION_NOTICE_KEY)
      ) {
        keysToRemove.push(key);
      }
    }
    keysToRemove.forEach((key) => sessionStorage.removeItem(key));
  } catch {
    // Ignore storage restrictions
  }
}
