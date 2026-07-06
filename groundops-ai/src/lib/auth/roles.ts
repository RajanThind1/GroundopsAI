// Client-safe auth primitives: role labels, permission matrix, session shape.
// No server-only imports — safe for Client Components (login, shell).
import type { RoleName } from "@/lib/data/types";

export const SESSION_COOKIE = "go_session";

export interface Session {
  name: string;
  email: string;
  role: RoleName;
}

export const ROLE_LABEL: Record<RoleName, string> = {
  ADMIN: "Admin",
  OPERATIONS_MANAGER: "Operations Manager",
  GROUND_SUPERVISOR: "Ground Supervisor",
  GROUND_CREW: "Ground Crew",
  VIEWER: "Viewer",
};

export type Permission =
  | "view:dashboard"
  | "view:analytics"
  | "export:reports"
  | "ack:alerts"
  | "edit:tasks"
  | "edit:gates"
  | "manage:users";

export const MATRIX: Record<RoleName, Permission[]> = {
  ADMIN: ["view:dashboard", "view:analytics", "export:reports", "ack:alerts", "edit:tasks", "edit:gates", "manage:users"],
  OPERATIONS_MANAGER: ["view:dashboard", "view:analytics", "export:reports", "ack:alerts", "edit:tasks", "edit:gates"],
  GROUND_SUPERVISOR: ["view:dashboard", "view:analytics", "ack:alerts", "edit:tasks"],
  GROUND_CREW: ["view:dashboard", "edit:tasks"],
  VIEWER: ["view:dashboard", "view:analytics"],
};

export function can(role: RoleName, permission: Permission): boolean {
  return MATRIX[role]?.includes(permission) ?? false;
}
