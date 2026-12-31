import { Suspense, type ReactNode } from "react";
import { redirect } from "next/navigation";
import { connectDB } from "@/lib/db";
import { getSession } from "@/lib/auth";
import { User } from "@/models/User";
import { PortalShell, type NavItem } from "@/components/layout/PortalShell";

async function AdminShellGate({ children }: { children: ReactNode }) {
  const session = await getSession();

  if (!session) {
    redirect("/login?next=/admin");
  }

  if (session.role !== "super_admin" && session.role !== "admin") {
    redirect("/");
  }

  await connectDB();
  const liveUser = await User.findById(session.userId)
    .select("name email role permissions status")
    .lean();

  if (
    !liveUser ||
    liveUser.status !== "active" ||
    (liveUser.role !== "super_admin" && liveUser.role !== "admin")
  ) {
    redirect("/login?next=/admin");
  }

  const isSuper = liveUser.role === "super_admin";
  const perms = new Set(liveUser.permissions || []);
  const can = (p: string) => isSuper || perms.has(p as never);

  const navItems: NavItem[] = [
    { label: "Control Overview", href: "/admin", icon: "dashboard" },
    { label: "Financial Ledger", href: "/admin/ledger", icon: "ledger" },
  ];

  if (can("manage_moderation") || can("manage_disputes")) {
    navItems.push({
      label: "Users & Technicians",
      href: "/admin/users",
      icon: "users",
    });
  }

  if (can("manage_kyc") || can("manage_moderation")) {
    navItems.push({
      label: "Businesses & KYC",
      href: "/admin/businesses",
      icon: "building",
    });
  }

  if (can("manage_disputes")) {
    navItems.push({
      label: "Operations & Disputes",
      href: "/admin/operations",
      icon: "jobs",
    });
  }

  if (can("manage_moderation")) {
    navItems.push({
      label: "Catalog & Reviews",
      href: "/admin/moderation",
      icon: "star",
    });
  }

  if (can("manage_sectors")) {
    navItems.push({
      label: "Sectors & Rates",
      href: "/admin/sectors",
      icon: "layers",
    });
  }

  if (can("manage_payouts")) {
    navItems.push({
      label: "Payouts & Finance",
      href: "/admin/payouts",
      icon: "wallet",
    });
  }

  if (isSuper) {
    navItems.push({
      label: "Admin Team",
      href: "/admin/admins",
      icon: "settings",
    });
  }

  navItems.push({
    label: "Audit Logs",
    href: "/admin/audit-logs",
    icon: "invoice",
  });

  return (
    <PortalShell
      portalTitle="Admin Console"
      portalSubtitle="Platform Governance"
      userName={liveUser.name}
      userEmail={liveUser.email}
      userRoleLabel={isSuper ? "Super Admin" : "Admin"}
      navItems={navItems}
    >
      {children}
    </PortalShell>
  );
}

export default function AdminLayout({ children }: { children: ReactNode }) {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center bg-zinc-50 text-sm text-zinc-500">
          Loading Admin Console...
        </div>
      }
    >
      <AdminShellGate>{children}</AdminShellGate>
    </Suspense>
  );
}
