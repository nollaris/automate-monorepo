export const APP_NAME = "Automate Monorepo";

export const NAV_LABELS = {
  home: "หน้าหลัก",
  dashboard: "แดชบอร์ด",
  requests: "คิวคำขอ",
  urgent: "งานเร่งด่วน",
  urgentNew: "สร้างงานเร่งด่วน",
  urgentUpload: "อัปโหลด PDF",
  history: "ประวัติคำขอ",
  sync: "ซิงก์ข้อมูล",
  users: "ผู้ใช้งาน",
  usersNew: "เพิ่มผู้ใช้งาน",
  hospital: "โรงพยาบาล",
  hospitalsNew: "เพิ่มโรงพยาบาล",
  logs: "บันทึกการใช้งาน",
  settings: "ตั้งค่า",
} as const;

export interface RouteBreadcrumbConfig {
  /** Exact route path or dynamic pattern with `[param]` segments. */
  pattern: string;
  /** Static label shown when the route is not dynamic or as fallback metadata. */
  label: string;
  /** Parent route pattern (must reference another entry in ROUTE_CONFIG). */
  parent?: string;
  /** True for dynamic record pages whose label comes from BreadcrumbProvider. */
  dynamic?: boolean;
}

export const ROUTE_CONFIG: readonly RouteBreadcrumbConfig[] = [
  // Top-level menu pages (no parent)
  { pattern: "/", label: NAV_LABELS.dashboard },
  { pattern: "/requests", label: NAV_LABELS.requests },
  { pattern: "/urgent", label: NAV_LABELS.urgent },
  { pattern: "/history", label: NAV_LABELS.history },
  { pattern: "/sync", label: NAV_LABELS.sync },
  { pattern: "/users", label: NAV_LABELS.users },
  { pattern: "/hospitals", label: NAV_LABELS.hospital },
  { pattern: "/logs", label: NAV_LABELS.logs },
  { pattern: "/settings", label: NAV_LABELS.settings },

  // Static nested sub-pages
  { pattern: "/urgent/new", label: NAV_LABELS.urgentNew, parent: "/urgent" },
  {
    pattern: "/urgent/upload",
    label: NAV_LABELS.urgentUpload,
    parent: "/urgent",
  },
  { pattern: "/users/new", label: NAV_LABELS.usersNew, parent: "/users" },
  {
    pattern: "/hospitals/new",
    label: NAV_LABELS.hospitalsNew,
    parent: "/hospitals",
  },

  // Dynamic detail pages (label loaded via BreadcrumbProvider)
  {
    pattern: "/requests/[id]",
    label: NAV_LABELS.requests,
    parent: "/requests",
    dynamic: true,
  },
  {
    pattern: "/history/[id]",
    label: NAV_LABELS.history,
    parent: "/history",
    dynamic: true,
  },
  {
    pattern: "/urgent/[id]",
    label: NAV_LABELS.urgent,
    parent: "/urgent",
    dynamic: true,
  },
  {
    pattern: "/logs/[id]",
    label: NAV_LABELS.logs,
    parent: "/logs",
    dynamic: true,
  },
  {
    pattern: "/sync/[id]",
    label: NAV_LABELS.sync,
    parent: "/sync",
    dynamic: true,
  },
  {
    pattern: "/users/[id]",
    label: NAV_LABELS.users,
    parent: "/users",
    dynamic: true,
  },
  {
    pattern: "/hospitals/[id]",
    label: NAV_LABELS.hospital,
    parent: "/hospitals",
    dynamic: true,
  },
];

const ROUTE_MAP = new Map<string, RouteBreadcrumbConfig>(
  ROUTE_CONFIG.map((route) => [route.pattern, route]),
);

function normalizePathname(pathname: string): string {
  if (!pathname || pathname === "/") return "/";
  return pathname.endsWith("/") ? pathname.slice(0, -1) : pathname;
}

function matchPattern(pattern: string, pathname: string): boolean {
  if (pattern === pathname) return true;
  if (!pattern.includes("[")) return false;

  const patternParts = pattern.split("/");
  const pathParts = pathname.split("/");
  if (patternParts.length !== pathParts.length) return false;

  return patternParts.every((part, idx) => {
    if (part.startsWith("[") && part.endsWith("]")) {
      return Boolean(pathParts[idx]);
    }
    return part === pathParts[idx];
  });
}

function findRouteConfig(pathname: string): RouteBreadcrumbConfig | null {
  const normalized = normalizePathname(pathname);
  const exact = ROUTE_MAP.get(normalized);
  if (exact) return exact;

  for (const route of ROUTE_CONFIG) {
    if (
      route.pattern.includes("[") &&
      matchPattern(route.pattern, normalized)
    ) {
      return route;
    }
  }

  return null;
}

export interface ResolvedBreadcrumbItem {
  href: string;
  label: string;
  isCurrent: boolean;
  isDynamic?: boolean;
}

export function resolveBreadcrumbs(pathname: string): ResolvedBreadcrumbItem[] {
  const normalized = normalizePathname(pathname);
  const matched = findRouteConfig(normalized);

  if (!matched) {
    return [{ href: "/", label: NAV_LABELS.home, isCurrent: true }];
  }

  const chain: RouteBreadcrumbConfig[] = [matched];
  let currentParent = matched.parent;
  const visited = new Set<string>([matched.pattern]);

  while (currentParent && !visited.has(currentParent)) {
    visited.add(currentParent);
    const parentConfig = ROUTE_MAP.get(currentParent);
    if (!parentConfig) break;
    chain.unshift(parentConfig);
    currentParent = parentConfig.parent;
  }

  return chain.map((item, idx) => {
    const isCurrent = idx === chain.length - 1;
    return {
      href: isCurrent ? normalized : item.pattern,
      label: item.label,
      isCurrent,
      isDynamic: isCurrent ? item.dynamic : undefined,
    };
  });
}

export function getSectionTitle(pathname: string): string {
  const crumbs = resolveBreadcrumbs(pathname);
  const first = crumbs[0];
  return first ? first.label : NAV_LABELS.home;
}
