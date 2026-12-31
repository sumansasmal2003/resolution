import { Suspense, type ReactNode } from "react";
import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth";
import { PortalShell, type NavItem } from "@/components/layout/PortalShell";

const CUSTOMER_NAV: NavItem[] = [
  { label: "Explore Services", href: "/customer", icon: "layers" },
  { label: "My Bookings", href: "/customer/bookings", icon: "jobs" },
  { label: "Shop Products", href: "/customer/products", icon: "orders" },
  { label: "My Orders", href: "/customer/orders", icon: "package" },
  { label: "Quotations & Invoices", href: "/customer/billing", icon: "invoice" },
];



async function CustomerShellGate({ children }: { children: ReactNode }) {
  const session = await getSession();

  if (!session) {
    redirect("/login?next=/customer");
  }

  if (session.role !== "customer") {
    redirect("/");
  }

  return (
    <PortalShell
      portalTitle="ServiceHub"
      portalSubtitle="Customer Portal"
      userName={session.name}
      userEmail={session.email}
      userRoleLabel="Customer"
      navItems={CUSTOMER_NAV}
    >
      {children}
    </PortalShell>
  );
}

export default function CustomerLayout({ children }: { children: ReactNode }) {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center bg-zinc-50 text-sm text-zinc-500">
          Loading Customer Portal...
        </div>
      }
    >
      <CustomerShellGate>{children}</CustomerShellGate>
    </Suspense>
  );
}
