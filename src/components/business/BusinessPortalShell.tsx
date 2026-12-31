"use client";

import type { ReactNode } from "react";
import { usePathname } from "next/navigation";
import { Ban } from "lucide-react";
import { PortalShell, type NavItem } from "@/components/layout/PortalShell";
import {
  BusinessSwitcher,
  type SwitcherBusinessItem,
} from "@/components/business/BusinessSwitcher";

interface BusinessPortalShellProps {
  userName: string;
  userEmail: string;
  businesses: SwitcherBusinessItem[];
  children: ReactNode;
}

export function BusinessPortalShell({
  userName,
  userEmail,
  businesses,
  children,
}: BusinessPortalShellProps) {
  const pathname = usePathname();

  const segments = pathname.split("/").filter(Boolean);
  const candidateId =
    segments[0] === "business" && segments[1] && segments[1] !== "new"
      ? segments[1]
      : null;

  const activeBusiness =
    businesses.find((b) => b.id === candidateId) ?? null;

  const isSuspended = activeBusiness?.isActive === false;

  const navItems: NavItem[] = activeBusiness
    ? [
        {
          label: "Workspace Overview",
          href: `/business/${activeBusiness.id}`,
          icon: "dashboard",
        },
        {
          label: "Bookings & Dispatch",
          href: `/business/${activeBusiness.id}/bookings`,
          icon: "jobs",
        },
        {
          label: "Customers (CRM)",
          href: `/business/${activeBusiness.id}/customers`,
          icon: "users",
        },
        {
          label: "Quotations & Invoices",
          href: `/business/${activeBusiness.id}/billing`,
          icon: "invoice",
        },
        {
          label: "Services Catalog",
          href: `/business/${activeBusiness.id}/services`,
          icon: "layers",
        },
        {
          label: "Technicians",
          href: `/business/${activeBusiness.id}/technicians`,
          icon: "wrench",
        },
        {
          label: "Products & Orders",
          href: `/business/${activeBusiness.id}/products`,
          icon: "package",
        },
        {
          label: "Reviews & Ratings",
          href: `/business/${activeBusiness.id}/reviews`,
          icon: "star",
        },
        {
          label: "Payouts & Wallet",
          href: `/business/${activeBusiness.id}/payouts`,
          icon: "wallet",
        },
        {
          label: "Business Settings",
          href: `/business/${activeBusiness.id}/settings`,
          icon: "settings",
        },
        {
          label: "Delivery Fleet",
          href: `/business/${activeBusiness.id}/delivery`,
          icon: "truck",
        },
        { label: "Revenue Ledger", href: `/business/${activeBusiness.id}/ledger`, icon: "ledger" },

      ]
    : [
        { label: "All Businesses", href: "/business", icon: "building" },
        { label: "Register Business", href: "/business/new", icon: "dashboard" },
      ];

  return (
    <PortalShell
      portalTitle="Business Hub"
      portalSubtitle={
        activeBusiness ? activeBusiness.sectorName : "Multi-Sector Panel"
      }
      userName={userName}
      userEmail={userEmail}
      userRoleLabel="Owner"
      navItems={navItems}
      sidebarHeaderSlot={
        <BusinessSwitcher
          businesses={businesses}
          activeBusinessId={activeBusiness?.id ?? null}
        />
      }
    >
      {isSuspended && activeBusiness && (
        <div
          role="alert"
          className="mb-6 rounded-2xl border border-red-300 bg-red-50 p-4 sm:p-5"
        >
          <div className="flex items-start gap-3">
            <div className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-red-100 text-red-700">
              <Ban className="h-5 w-5" />
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-sm font-bold text-red-950">
                  Storefront Suspended by Platform Administration
                </h2>
                {activeBusiness.suspendedAt && (
                  <span className="rounded bg-red-100 px-2 py-0.5 text-[11px] font-semibold text-red-800">
                    Since{" "}
                    {new Date(activeBusiness.suspendedAt).toLocaleDateString()}
                  </span>
                )}
              </div>

              <p className="mt-1.5 text-xs leading-relaxed text-red-800">
                <strong>{activeBusiness.name}</strong> is currently hidden from
                the Customer Marketplace—customers cannot discover your
                services/products or place new bookings and orders while
                suspended.
              </p>

              <div className="mt-2.5 rounded-lg border border-red-200 bg-white/90 px-3 py-2 text-xs text-red-900">
                <strong>Suspension Reason:</strong>{" "}
                {activeBusiness.suspensionReason ||
                  "Suspended pending administrative review. Please check your email or contact platform support."}
              </div>
            </div>
          </div>
        </div>
      )}

      {children}
    </PortalShell>
  );
}
