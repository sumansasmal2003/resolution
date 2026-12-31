"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  FileText,
  Loader2,
  Package,
  Settings,
  UserPlus,
  Wallet,
  Wrench,
} from "lucide-react";

interface WorkspaceData {
  business: {
    id: string;
    name: string;
    slug: string;
    description: string;
    contactEmail: string;
    contactPhone: string;
    address: { line1: string; city: string; state: string; pincode: string };
    servicePincodes: string[];
    kyc: { status: "pending" | "approved" | "rejected"; rejectionReason?: string };
    commissionRate: number;
    walletBalance: number;
    sector: { name: string } | null;
  };
  stats: {
    totalTechnicians: number;
    availableTechnicians: number;
    activeServices: number;
    activeBookings: number;
    activeProducts: number;
    pendingOrders: number;
    openQuotations: number;
    pendingInvoices: number;
  };
}

export default function BusinessWorkspaceOverviewPage() {
  const params = useParams<{ businessId: string }>();
  const businessId = params.businessId;

  const [data, setData] = useState<WorkspaceData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    async function load() {
      setLoading(true);
      setError("");
      try {
        const res = await fetch(`/api/v1/business/${businessId}`);
        const json = await res.json();
        if (!res.ok || !json.success) {
          setError(json.message || "Unable to load business workspace.");
          return;
        }
        setData(json.data);
      } catch {
        setError("Network error while loading workspace.");
      } finally {
        setLoading(false);
      }
    }
    if (businessId) load();
  }, [businessId]);

  if (loading) {
    return (
      <div className="flex items-center justify-center py-20 text-sm text-zinc-500">
        <Loader2 className="mr-2 h-4 w-4 animate-spin" />
        Loading business workspace...
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="rounded-xl border border-red-200 bg-red-50 p-5 text-sm text-red-700">
        {error || "Workspace unavailable."}
      </div>
    );
  }

  const { business, stats } = data;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-2xl font-bold tracking-tight text-zinc-950">
              {business.name}
            </h1>
            <span className="rounded-md bg-blue-50 px-2.5 py-0.5 text-xs font-semibold text-blue-700">
              {business.sector?.name}
            </span>
          </div>
          <p className="mt-1 text-sm text-zinc-500">
            {business.address.line1}, {business.address.city}, {business.address.state} ·{" "}
            Platform Commission: <strong className="text-zinc-800">{business.commissionRate}%</strong>
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Link
            href={`/business/${business.id}/technicians`}
            className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-blue-700"
          >
            <UserPlus className="h-4 w-4" />
            Onboard Technician
          </Link>
          <Link
            href={`/business/${business.id}/settings`}
            className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-200 bg-white px-3.5 py-2 text-xs font-semibold text-zinc-700 hover:bg-zinc-50"
          >
            <Settings className="h-4 w-4" />
            Settings
          </Link>
        </div>
      </div>

      {/* KYC Status Banner */}
      {business.kyc.status === "pending" && (
        <div className="flex items-start gap-3 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
          <Clock className="mt-0.5 h-5 w-5 shrink-0 text-amber-600" />
          <div>
            <p className="font-semibold">KYC Verification Pending</p>
            <p className="mt-0.5 text-xs text-amber-800">
              An admin is reviewing your business submission. You can onboard technicians and configure your workspace now; public marketplace visibility unlocks upon approval.
            </p>
          </div>
        </div>
      )}

      {business.kyc.status === "approved" && (
        <div className="flex items-center gap-2.5 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
          <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
          <span>
            <strong>Verified Business:</strong> KYC approved and ready for live operations.
          </span>
        </div>
      )}

      {business.kyc.status === "rejected" && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-800">
          <div className="flex items-start gap-3">
            <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-red-600" />
            <div>
              <p className="font-semibold">KYC Verification Rejected</p>
              <p className="mt-0.5 text-xs">
                {business.kyc.rejectionReason || "Please review your business details and resubmit."}
              </p>
            </div>
          </div>
          <Link
            href={`/business/${business.id}/settings`}
            className="rounded-lg bg-red-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-red-700"
          >
            Fix & Resubmit KYC
          </Link>
        </div>
      )}

            {/* Workspace KPIs */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Link
          href={`/business/${business.id}/technicians`}
          className="rounded-xl border border-zinc-200 bg-white p-5 transition-colors hover:border-blue-300"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wide text-zinc-500">
              Active Technicians
            </span>
            <Wrench className="h-4 w-4 text-blue-600" />
          </div>
          <p className="mt-3 text-3xl font-bold text-zinc-950">
            {stats.totalTechnicians}
          </p>
          <p className="mt-1 text-xs text-zinc-500">
            {stats.availableTechnicians} currently available
          </p>
        </Link>

        <Link
          href={`/business/${business.id}/bookings`}
          className="rounded-xl border border-zinc-200 bg-white p-5 transition-colors hover:border-blue-300"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wide text-zinc-500">
              Services & Bookings
            </span>
            <CheckCircle2 className="h-4 w-4 text-blue-600" />
          </div>
          <p className="mt-3 text-3xl font-bold text-zinc-950">
            {stats.activeServices}
          </p>
          <p className="mt-1 text-xs text-zinc-500">
            {stats.activeBookings} active booking
            {stats.activeBookings === 1 ? "" : "s"}
          </p>
        </Link>

        <Link
          href={`/business/${business.id}/products`}
          className="rounded-xl border border-zinc-200 bg-white p-5 transition-colors hover:border-blue-300"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wide text-zinc-500">
              Products & Orders
            </span>
            <Package className="h-4 w-4 text-blue-600" />
          </div>
          <p className="mt-3 text-3xl font-bold text-zinc-950">
            {stats.activeProducts}
          </p>
          <p className="mt-1 text-xs text-zinc-500">
            {stats.pendingOrders} open order
            {stats.pendingOrders === 1 ? "" : "s"} · {stats.openQuotations} quote
            {stats.openQuotations === 1 ? "" : "s"}
          </p>
        </Link>

        <Link
          href={`/business/${business.id}/billing`}
          className="rounded-xl border border-zinc-200 bg-white p-5 transition-colors hover:border-blue-300"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wide text-zinc-500">
              Wallet Balance
            </span>
            <Wallet className="h-4 w-4 text-emerald-600" />
          </div>
          <p className="mt-3 text-3xl font-bold text-zinc-950">
            ₹{business.walletBalance.toLocaleString("en-IN")}
          </p>
          <p className="mt-1 text-xs text-zinc-500">
            {stats.pendingInvoices} unpaid invoice
            {stats.pendingInvoices === 1 ? "" : "s"}
          </p>
        </Link>
      </div>


      {/* Service Coverage */}
      <div className="rounded-xl border border-zinc-200 bg-white p-5">
        <div className="flex items-center justify-between">
          <h2 className="flex items-center gap-2 text-sm font-bold text-zinc-950">
            <FileText className="h-4 w-4 text-blue-600" />
            Serviceable Pincodes
          </h2>
          <Link
            href={`/business/${business.id}/settings`}
            className="text-xs font-semibold text-blue-600 hover:text-blue-700"
          >
            Edit coverage
          </Link>
        </div>
        <div className="mt-3 flex flex-wrap gap-2">
          {business.servicePincodes.map((pin) => (
            <span
              key={pin}
              className="rounded-lg border border-zinc-200 bg-zinc-50 px-2.5 py-1 font-mono text-xs font-medium text-zinc-700"
            >
              {pin}
            </span>
          ))}
        </div>
      </div>
    </div>
  );
}
