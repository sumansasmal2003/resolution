import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth";
import { PortalShell, type NavItem } from "@/components/layout/PortalShell";

const navItems: NavItem[] = [
  { label: "Dashboard", href: "/delivery", icon: "dashboard" },
  { label: "My Deliveries", href: "/delivery/orders", icon: "truck" },
  { label: "Earnings & Payouts", href: "/delivery/earnings", icon: "wallet" },
  { label: "Earnings Ledger", href: "/delivery/ledger", icon: "ledger" },
];

export default async function DeliveryPortalLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const session = await getSession();
  if (!session || session.role !== "delivery_partner") {
    redirect("/login?portal=delivery&next=/delivery");
  }

  return (
    <PortalShell
      portalTitle="Delivery Portal"
      portalSubtitle="Hyperlocal Fleet"
      userName={session.name}
      userEmail={session.email}
      userRoleLabel="Delivery"
      navItems={navItems}
    >
      {children}
    </PortalShell>
  );
}
