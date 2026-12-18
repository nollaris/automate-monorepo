export const APP_NAME = "Automate Monorepo";

export function getSectionTitle(pathname: string): string {
  if (pathname === "/") return "Dashboard Overview";
  if (pathname.startsWith("/requests")) return "Requests Queue";
  if (pathname.startsWith("/history")) return "Requests History";
  if (pathname.startsWith("/sync")) return "Portal Sync";
  if (pathname.startsWith("/users")) return "Users";
  if (pathname.startsWith("/logs")) return "Audit Logs";
  if (pathname.startsWith("/settings")) return "Settings";
  return "Desk";
}
