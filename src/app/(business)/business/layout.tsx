import { Suspense, type ReactNode } from "react";
import { redirect } from "next/navigation";
import { connectDB } from "@/lib/db";
import { getSession } from "@/lib/auth";
import { Business } from "@/models/Business";
import "@/models/Sector";
import { BusinessPortalShell } from "@/components/business/BusinessPortalShell";
import type { SwitcherBusinessItem } from "@/components/business/BusinessSwitcher";

async function BusinessShellGate({ children }: { children: ReactNode }) {
  const session = await getSession();

  if (!session) {
    redirect("/login?next=/business");
  }

  if (session.role !== "business_owner") {
    redirect("/");
  }

  await connectDB();

  const docs = await Business.find({ ownerId: session.userId })
    .populate("sectorId", "name")
    .select(
      "name slug kyc.status isActive suspensionReason suspendedAt sectorId"
    )
    .sort({ createdAt: -1 })
    .lean();

  const businesses: SwitcherBusinessItem[] = docs.map((b) => {
    const sector = b.sectorId as unknown as { name?: string } | null;
    return {
      id: b._id.toString(),
      name: b.name,
      sectorName: sector?.name ?? "Business",
      kycStatus: b.kyc.status,
      isActive: b.isActive,
      suspensionReason: b.suspensionReason || "",
      suspendedAt: b.suspendedAt ? new Date(b.suspendedAt).toISOString() : null,
    };
  });

  return (
    <BusinessPortalShell
      userName={session.name}
      userEmail={session.email}
      businesses={businesses}
    >
      {children}
    </BusinessPortalShell>
  );
}

export default function BusinessLayout({ children }: { children: ReactNode }) {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center bg-zinc-50 text-sm text-zinc-500">
          Loading Business Hub...
        </div>
      }
    >
      <BusinessShellGate>{children}</BusinessShellGate>
    </Suspense>
  );
}
