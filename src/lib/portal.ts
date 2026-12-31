export type PortalType =
  | "customer"
  | "business"
  | "technician"
  | "delivery"
  | "admin";

export type UserPortal = PortalType;

export const VALID_PORTALS: readonly PortalType[] = [
  "customer",
  "business",
  "technician",
  "delivery",
  "admin",
] as const;

export const PORTAL_LABELS: Record<PortalType, string> = {
  customer: "Customer Portal",
  business: "Business Hub",
  technician: "Technician Portal",
  delivery: "Delivery Partner Portal",
  admin: "Admin Console",
};

export function isValidPortal(value: unknown): value is PortalType {
  return (
    typeof value === "string" &&
    VALID_PORTALS.includes(value as PortalType)
  );
}

export function getPortalLabel(portal: string): string {
  if (isValidPortal(portal)) {
    return PORTAL_LABELS[portal];
  }
  return "ServiceHub Portal";
}

export function getPortalForRole(role: string): PortalType {
  switch (role) {
    case "business_owner":
      return "business";
    case "technician":
      return "technician";
    case "delivery_partner":
      return "delivery";
    case "admin":
    case "super_admin":
      return "admin";
    default:
      return "customer";
  }
}

export const roleToPortal = getPortalForRole;

export function normalizePhone(phone?: string | null): string {
  if (!phone) return "";
  const cleaned = phone.trim().replace(/[^\d+]/g, "");
  if (!cleaned) return "";
  if (cleaned.startsWith("+")) return cleaned;
  const digits = cleaned.replace(/\D/g, "");
  if (digits.length === 10) return `+91${digits}`;
  return digits;
}
