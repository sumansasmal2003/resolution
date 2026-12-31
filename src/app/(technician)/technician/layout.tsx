import { Suspense, type ReactNode } from "react";
import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth";
import { PortalShell, type NavItem } from "@/components/layout/PortalShell";

const TECHNICIAN_NAV: NavItem[] = [
  { label: "Dashboard & Offers", href: "/technician", icon: "dashboard" },
  { label: "My Jobs & Execution", href: "/technician/jobs", icon: "jobs" },
  { label: "Earnings Ledger", href: "/technician/earnings", icon: "wallet" },
  { label: "Account & Security", href: "/technician/settings", icon: "settings" },
  { label: "Ratings & Reviews", href: "/technician/reviews", icon: "star" },
  { label: "Earnings Ledger", href: "/technician/ledger", icon: "ledger" },
];

async function TechnicianShellGate({ children }: { children: ReactNode }) {
  const session = await getSession();

  if (!session) {
    redirect("/login?next=/technician");
  }

  if (session.role !== "technician") {
    redirect("/");
  }

  return (
    <PortalShell
      portalTitle="Field Pro"
      portalSubtitle="Technician Portal"
      userName={session.name}
      userEmail={session.email}
      userRoleLabel="Technician"
      navItems={TECHNICIAN_NAV}
    >
      {children}
    </PortalShell>
  );
}

export default function TechnicianLayout({ children }: { children: ReactNode }) {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center bg-zinc-50 text-sm text-zinc-500">
          Loading Technician Portal...
        </div>
      }
    >
      <TechnicianShellGate>{children}</TechnicianShellGate>
    </Suspense>
  );
}
