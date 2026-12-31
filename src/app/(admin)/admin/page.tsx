"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  AlertCircle,
  ArrowRight,
  Briefcase,
  Building2,
  Clock,
  IndianRupee,
  Layers,
  Loader2,
  Lock,
  Package,
  RefreshCw,
  ShieldCheck,
  Star,
  Users,
  Wallet,
} from "lucide-react";

interface OverviewData {
  actor: {
    name: string;
    role: string;
    permissions: string[];
  };
  metrics: {
    customersCount: number;
    ownersCount: number;
    techniciansCount: number;
    suspendedUsersCount: number;
    totalBusinesses: number;
    pendingKycCount: number;
    suspendedBusinessesCount: number;
    activeServicesCount: number;
    activeProductsCount: number;
    activeBookingsCount: number;
    openOrdersCount: number;
    publishedReviewsCount: number;
    pendingPayoutsCount: number;
    pendingPayoutsAmount: number;
    totalGmv: number;
    totalCommission: number;
  };
  recentLogs: Array<{
    id: string;
    actorName: string;
    actorRole: string;
    action: string;
    summary: string;
    createdAt: string;
  }>;
}

export default function AdminOverviewPage() {
  const [data, setData] = useState<OverviewData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const loadOverview = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const res = await fetch("/api/v1/admin/overview", { cache: "no-store" });
      const json = await res.json();
      if (!res.ok || !json.success) {
        setError(json.message || "Failed to load admin overview.");
        return;
      }
      setData(json.data);
    } catch {
      setError("Network error while loading platform overview.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadOverview();
  }, [loadOverview]);

  if (loading) {
    return (
      <div className="flex items-center justify-center py-20 text-sm text-zinc-500">
        <Loader2 className="mr-2 h-4 w-4 animate-spin" />
        Loading platform overview...
      </div>
    );
  }

  if (!data) {
    return (
      <div className="flex items-start gap-2.5 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
        <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
        <span>{error || "Unable to load admin metrics."}</span>
      </div>
    );
  }

  const { metrics, actor, recentLogs } = data;
  const totalPortalUsers =
    metrics.customersCount + metrics.ownersCount + metrics.techniciansCount;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-zinc-950">
            Platform Control Center
          </h1>
          <p className="mt-1 text-sm text-zinc-500">
            Signed in as <strong className="text-zinc-800">{actor.name}</strong>{" "}
            ({actor.role.replace("_", " ").toUpperCase()}). Manage governance
            across all portals.
          </p>
        </div>

        <button
          type="button"
          onClick={loadOverview}
          className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-200 bg-white px-3.5 py-2 text-xs font-semibold text-zinc-700 hover:bg-zinc-50"
        >
          <RefreshCw className="h-3.5 w-3.5" />
          Refresh Metrics
        </button>
      </div>

      {/* Privacy Boundary Notice */}
      <div className="flex items-start gap-2.5 rounded-xl border border-blue-200 bg-blue-50/70 p-3.5 text-xs text-blue-900">
        <Lock className="mt-0.5 h-4 w-4 shrink-0 text-blue-600" />
        <span>
          <strong>Data Isolation Active:</strong> Admin controls cover platform
          users, KYC, storefronts, commissions, disputes, moderation, and
          payouts. Private business CRM directories, offline quotations, manual
          invoices, and private booking chats remain strictly accessible only to
          their owning business.
        </span>
      </div>

      {/* Primary KPI Grid */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Link
          href="/admin/payouts"
          className="rounded-xl border border-zinc-200 bg-white p-5 transition-colors hover:border-blue-300"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wide text-zinc-500">
              Platform GMV
            </span>
            <IndianRupee className="h-4 w-4 text-blue-600" />
          </div>
          <p className="mt-2.5 text-2xl font-extrabold text-zinc-950">
            ₹{metrics.totalGmv.toLocaleString("en-IN")}
          </p>
          <p className="mt-1 text-xs font-medium text-emerald-700">
            Commission: ₹{metrics.totalCommission.toLocaleString("en-IN")}
          </p>
        </Link>

        <Link
          href="/admin/businesses"
          className="rounded-xl border border-zinc-200 bg-white p-5 transition-colors hover:border-blue-300"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wide text-zinc-500">
              Pending KYC Queue
            </span>
            <ShieldCheck className="h-4 w-4 text-amber-600" />
          </div>
          <p className="mt-2.5 text-2xl font-extrabold text-zinc-950">
            {metrics.pendingKycCount}
          </p>
          <p className="mt-1 text-xs text-zinc-500">
            {metrics.totalBusinesses} businesses ·{" "}
            {metrics.suspendedBusinessesCount} suspended
          </p>
        </Link>

        <Link
          href="/admin/payouts"
          className="rounded-xl border border-zinc-200 bg-white p-5 transition-colors hover:border-blue-300"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wide text-zinc-500">
              Open Payouts
            </span>
            <Wallet className="h-4 w-4 text-emerald-600" />
          </div>
          <p className="mt-2.5 text-2xl font-extrabold text-zinc-950">
            ₹{metrics.pendingPayoutsAmount.toLocaleString("en-IN")}
          </p>
          <p className="mt-1 text-xs text-zinc-500">
            {metrics.pendingPayoutsCount} request
            {metrics.pendingPayoutsCount === 1 ? "" : "s"} awaiting settlement
          </p>
        </Link>

        <Link
          href="/admin/users"
          className="rounded-xl border border-zinc-200 bg-white p-5 transition-colors hover:border-blue-300"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wide text-zinc-500">
              Portal Accounts
            </span>
            <Users className="h-4 w-4 text-blue-600" />
          </div>
          <p className="mt-2.5 text-2xl font-extrabold text-zinc-950">
            {totalPortalUsers}
          </p>
          <p className="mt-1 text-xs text-zinc-500">
            {metrics.customersCount} cust · {metrics.ownersCount} biz ·{" "}
            {metrics.techniciansCount} tech
            {metrics.suspendedUsersCount > 0 && (
              <span className="ml-1 font-semibold text-red-600">
                ({metrics.suspendedUsersCount} suspended)
              </span>
            )}
          </p>
        </Link>
      </div>

      {/* Operational Health Strip */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Link
          href="/admin/operations"
          className="flex items-center justify-between rounded-xl border border-zinc-200 bg-white p-4 hover:border-blue-300"
        >
          <div>
            <p className="text-xs font-semibold text-zinc-500">
              Active Bookings
            </p>
            <p className="mt-1 text-xl font-bold text-zinc-950">
              {metrics.activeBookingsCount}
            </p>
          </div>
          <Briefcase className="h-5 w-5 text-blue-600" />
        </Link>

        <Link
          href="/admin/operations"
          className="flex items-center justify-between rounded-xl border border-zinc-200 bg-white p-4 hover:border-blue-300"
        >
          <div>
            <p className="text-xs font-semibold text-zinc-500">
              Open Product Orders
            </p>
            <p className="mt-1 text-xl font-bold text-zinc-950">
              {metrics.openOrdersCount}
            </p>
          </div>
          <Package className="h-5 w-5 text-indigo-600" />
        </Link>

        <Link
          href="/admin/moderation"
          className="flex items-center justify-between rounded-xl border border-zinc-200 bg-white p-4 hover:border-blue-300"
        >
          <div>
            <p className="text-xs font-semibold text-zinc-500">
              Live Catalog Listings
            </p>
            <p className="mt-1 text-xl font-bold text-zinc-950">
              {metrics.activeServicesCount + metrics.activeProductsCount}
            </p>
            <p className="text-[11px] text-zinc-400">
              {metrics.activeServicesCount} services ·{" "}
              {metrics.activeProductsCount} products
            </p>
          </div>
          <Layers className="h-5 w-5 text-emerald-600" />
        </Link>

        <Link
          href="/admin/moderation"
          className="flex items-center justify-between rounded-xl border border-zinc-200 bg-white p-4 hover:border-blue-300"
        >
          <div>
            <p className="text-xs font-semibold text-zinc-500">
              Published Reviews
            </p>
            <p className="mt-1 text-xl font-bold text-zinc-950">
              {metrics.publishedReviewsCount}
            </p>
          </div>
          <Star className="h-5 w-5 text-amber-500" />
        </Link>
      </div>

      {/* Quick Action Modules & Recent Audit Trail */}
      <div className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-3 rounded-xl border border-zinc-200 bg-white p-5">
          <h2 className="text-sm font-bold text-zinc-950">
            Governance Shortcuts
          </h2>
          <div className="space-y-2 text-xs">
            {[
              {
                href: "/admin/users",
                label: "Suspend / Reactivate Users & Technicians",
                icon: Users,
              },
              {
                href: "/admin/businesses",
                label: "Verify KYC, Storefronts & Commission %",
                icon: Building2,
              },
              {
                href: "/admin/operations",
                label: "Intervene in Stuck Bookings & Orders",
                icon: Briefcase,
              },
              {
                href: "/admin/moderation",
                label: "Moderate Services, Products & Reviews",
                icon: Star,
              },
              {
                href: "/admin/payouts",
                label: "Approve & Settle Bank/UPI Payouts",
                icon: Wallet,
              },
            ].map((item) => {
              const Icon = item.icon;
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className="flex items-center justify-between rounded-lg border border-zinc-200 px-3.5 py-2.5 font-semibold text-zinc-700 transition-colors hover:border-blue-300 hover:bg-blue-50/40 hover:text-blue-700"
                >
                  <span className="flex items-center gap-2">
                    <Icon className="h-4 w-4 text-blue-600" />
                    {item.label}
                  </span>
                  <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              );
            })}
          </div>
        </div>

        <div className="rounded-xl border border-zinc-200 bg-white p-5 lg:col-span-2">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="flex items-center gap-2 text-sm font-bold text-zinc-950">
              <Clock className="h-4 w-4 text-blue-600" />
              Recent Admin Audit Activity
            </h2>
            <Link
              href="/admin/audit-logs"
              className="text-xs font-semibold text-blue-600 hover:text-blue-700"
            >
              View full log →
            </Link>
          </div>

          {recentLogs.length === 0 ? (
            <p className="py-8 text-center text-xs text-zinc-400">
              No governance actions logged yet.
            </p>
          ) : (
            <div className="divide-y divide-zinc-100 text-xs">
              {recentLogs.map((log) => (
                <div
                  key={log.id}
                  className="flex flex-wrap items-start justify-between gap-2 py-2.5"
                >
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="rounded bg-zinc-100 px-1.5 py-0.5 font-mono text-[10px] font-bold text-zinc-700">
                        {log.action}
                      </span>
                      <span className="font-semibold text-zinc-900">
                        {log.actorName}
                      </span>
                    </div>
                    <p className="mt-1 text-zinc-600">{log.summary}</p>
                  </div>
                  <span className="shrink-0 text-[11px] text-zinc-400">
                    {new Date(log.createdAt).toLocaleString()}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
