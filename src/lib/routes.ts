import type { UserRole } from "@/lib/jwt";
import type { PortalType } from "@/lib/portal";

export const ROLE_HOME_ROUTES: Record<UserRole, string> = {
  customer: "/customer",
  business_owner: "/business",
  technician: "/technician",
  delivery_partner: "/delivery",
  admin: "/admin",
  super_admin: "/admin",
};

export const PORTAL_HOME_ROUTES: Record<PortalType, string> = {
  customer: "/customer",
  business: "/business",
  technician: "/technician",
  delivery: "/delivery",
  admin: "/admin",
};

export function getRoleHomePath(role?: string | null): string {
  if (!role) return "/";
  return ROLE_HOME_ROUTES[role as UserRole] ?? "/";
}

export const getHomeRouteForRole = getRoleHomePath;

export function getHomeRouteForPortal(portal?: string | null): string {
  if (!portal) return "/";
  return PORTAL_HOME_ROUTES[portal as PortalType] ?? "/";
}
