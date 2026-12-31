"use client";

import { useCallback, useEffect, useState } from "react";
import {
  AlertCircle,
  Ban,
  Building2,
  CheckCircle2,
  Loader2,
  Mail,
  Phone,
  Search,
  Star,
  UserCheck,
  Users,
  Wrench,
} from "lucide-react";
import {
  AnimatedDropdown,
  type DropdownOption,
} from "@/components/ui/AnimatedDropdown";

interface AdminUserRow {
  id: string;
  name: string;
  email: string;
  phone: string;
  portal: "customer" | "business" | "technician";
  role: string;
  status: "active" | "suspended" | "pending";
  isEmailVerified: boolean;
  lastLoginAt: string | null;
  createdAt: string;
  customerStats: { bookingsCount: number; ordersCount: number } | null;
  ownerStats: { businessesCount: number } | null;
  technicianProfiles: Array<{
    profileId: string;
    businessName: string;
    designation: string;
    availabilityStatus: string;
    totalJobsCompleted: number;
    ratingAvg: number;
    isActive: boolean;
  }>;
}

const PORTAL_FILTER: DropdownOption[] = [
  { value: "all", label: "All Portals" },
  { value: "customer", label: "Customers" },
  { value: "business", label: "Business Owners" },
  { value: "technician", label: "Technicians" },
];

const STATUS_FILTER: DropdownOption[] = [
  { value: "all", label: "All Statuses" },
  { value: "active", label: "Active" },
  { value: "suspended", label: "Suspended" },
];

const PORTAL_BADGE: Record<string, string> = {
  customer: "bg-blue-50 text-blue-700",
  business: "bg-indigo-50 text-indigo-700",
  technician: "bg-emerald-50 text-emerald-700",
};

export default function AdminUsersPage() {
  const [portal, setPortal] = useState("all");
  const [status, setStatus] = useState("all");
  const [q, setQ] = useState("");
  const [users, setUsers] = useState<AdminUserRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [suspendingId, setSuspendingId] = useState<string | null>(null);
  const [suspendReason, setSuspendReason] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const loadUsers = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const params = new URLSearchParams();
      if (portal !== "all") params.set("portal", portal);
      if (status !== "all") params.set("status", status);
      if (q.trim()) params.set("q", q.trim());

      const res = await fetch(`/api/v1/admin/users?${params.toString()}`, {
        cache: "no-store",
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        setError(json.message || "Failed to load users.");
        return;
      }
      setUsers(json.data.users);
    } catch {
      setError("Network error while loading user accounts.");
    } finally {
      setLoading(false);
    }
  }, [portal, status, q]);

  useEffect(() => {
    const timer = setTimeout(loadUsers, 250);
    return () => clearTimeout(timer);
  }, [loadUsers]);

  async function updateUserStatus(
    userId: string,
    nextStatus: "active" | "suspended",
    reason = ""
  ) {
    setBusyId(userId);
    setError("");
    setNotice("");
    try {
      const res = await fetch(`/api/v1/admin/users/${userId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: nextStatus, reason }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        setError(json.message || "Could not update user status.");
        return;
      }
      setNotice(json.data.message);
      setSuspendingId(null);
      setSuspendReason("");
      await loadUsers();
    } catch {
      setError("Network error while updating account.");
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-zinc-950">
          Users & Technicians Control
        </h1>
        <p className="mt-1 text-sm text-zinc-500">
          Inspect, suspend, or reactivate Customers, Business Owners, and Field
          Technicians across all portals.
        </p>
      </div>

      {/* Filter Bar */}
      <div className="grid gap-3 rounded-xl border border-zinc-200 bg-white p-4 sm:grid-cols-3">
        <div className="relative">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-400" />
          <input
            type="text"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Search name, email, or phone..."
            className="w-full rounded-lg border border-zinc-300 bg-white py-2.5 pl-9 pr-3 text-sm focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
          />
        </div>

        <AnimatedDropdown
          options={PORTAL_FILTER}
          value={portal}
          onChange={setPortal}
        />

        <AnimatedDropdown
          options={STATUS_FILTER}
          value={status}
          onChange={setStatus}
        />
      </div>

      {error && (
        <div className="flex items-start gap-2.5 rounded-xl border border-red-200 bg-red-50 p-3.5 text-sm text-red-700">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {notice && (
        <div className="flex items-start gap-2.5 rounded-xl border border-emerald-200 bg-emerald-50 p-3.5 text-sm text-emerald-700">
          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{notice}</span>
        </div>
      )}

      {loading ? (
        <div className="flex items-center justify-center py-20 text-sm text-zinc-500">
          <Loader2 className="mr-2 h-4 w-4 animate-spin" />
          Loading portal users...
        </div>
      ) : users.length === 0 ? (
        <div className="rounded-xl border border-dashed border-zinc-300 bg-white p-12 text-center">
          <Users className="mx-auto mb-3 h-8 w-8 text-zinc-300" />
          <p className="text-sm font-medium text-zinc-700">
            No matching accounts found.
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {users.map((u) => {
            const isBusy = busyId === u.id;
            const isSuspending = suspendingId === u.id;

            return (
              <div
                key={u.id}
                className="rounded-xl border border-zinc-200 bg-white p-5"
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-base font-bold text-zinc-950">
                        {u.name}
                      </span>
                      <span
                        className={`rounded px-2 py-0.5 text-[10px] font-bold uppercase ${
                          PORTAL_BADGE[u.portal] ?? "bg-zinc-100 text-zinc-700"
                        }`}
                      >
                        {u.portal}
                      </span>
                      <span
                        className={`rounded px-2 py-0.5 text-[10px] font-bold uppercase ${
                          u.status === "active"
                            ? "bg-emerald-100 text-emerald-700"
                            : "bg-red-100 text-red-700"
                        }`}
                      >
                        {u.status}
                      </span>
                      {!u.isEmailVerified && (
                        <span className="rounded bg-amber-100 px-2 py-0.5 text-[10px] font-semibold text-amber-800">
                          Unverified Email
                        </span>
                      )}
                    </div>

                    <div className="mt-1.5 flex flex-wrap gap-x-4 gap-y-1 text-xs text-zinc-500">
                      <span className="inline-flex items-center gap-1">
                        <Mail className="h-3.5 w-3.5" />
                        {u.email}
                      </span>
                      {u.phone && (
                        <span className="inline-flex items-center gap-1">
                          <Phone className="h-3.5 w-3.5" />
                          {u.phone}
                        </span>
                      )}
                      <span>
                        Joined {new Date(u.createdAt).toLocaleDateString()}
                      </span>
                      {u.lastLoginAt && (
                        <span>
                          Last login{" "}
                          {new Date(u.lastLoginAt).toLocaleDateString()}
                        </span>
                      )}
                    </div>

                    {/* Portal-Specific Safe Summary */}
                    {u.customerStats && (
                      <p className="mt-2 text-xs text-zinc-600">
                        Marketplace activity:{" "}
                        <strong>{u.customerStats.bookingsCount}</strong> service
                        booking{u.customerStats.bookingsCount === 1 ? "" : "s"}{" "}
                        · <strong>{u.customerStats.ordersCount}</strong> product
                        order{u.customerStats.ordersCount === 1 ? "" : "s"}
                      </p>
                    )}

                    {u.ownerStats && (
                      <p className="mt-2 flex items-center gap-1.5 text-xs text-zinc-600">
                        <Building2 className="h-3.5 w-3.5 text-indigo-600" />
                        Owns <strong>{u.ownerStats.businessesCount}</strong>{" "}
                        registered business
                        {u.ownerStats.businessesCount === 1 ? "" : "es"}
                      </p>
                    )}

                    {u.technicianProfiles.length > 0 && (
                      <div className="mt-2.5 flex flex-wrap gap-2">
                        {u.technicianProfiles.map((tp) => (
                          <span
                            key={tp.profileId}
                            className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-200 bg-zinc-50 px-2.5 py-1 text-[11px] text-zinc-700"
                          >
                            <Wrench className="h-3 w-3 text-emerald-600" />
                            <strong>{tp.businessName}</strong> ({tp.designation})
                            · {tp.totalJobsCompleted} jobs
                            {tp.ratingAvg > 0 && (
                              <span className="inline-flex items-center gap-0.5 font-semibold text-amber-700">
                                <Star className="h-3 w-3 fill-amber-400 text-amber-400" />
                                {tp.ratingAvg.toFixed(1)}
                              </span>
                            )}
                            <span className="uppercase text-zinc-400">
                              [{tp.availabilityStatus}]
                            </span>
                          </span>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* Action Button */}
                  <div className="shrink-0">
                    {u.status === "active" ? (
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => {
                          setSuspendingId(u.id);
                          setSuspendReason("");
                        }}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-red-200 bg-white px-3.5 py-2 text-xs font-semibold text-red-600 hover:bg-red-50 disabled:opacity-60"
                      >
                        <Ban className="h-3.5 w-3.5" />
                        Suspend Account
                      </button>
                    ) : (
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => updateUserStatus(u.id, "active")}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-60"
                      >
                        {isBusy ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <UserCheck className="h-3.5 w-3.5" />
                        )}
                        Reactivate
                      </button>
                    )}
                  </div>
                </div>

                {/* Inline Suspend Reason Prompt */}
                {isSuspending && (
                  <div className="mt-4 rounded-xl border border-red-200 bg-red-50/70 p-3.5">
                    <label className="mb-1.5 block text-xs font-semibold text-red-900">
                      Suspension reason (emailed to {u.email} & logged in audit
                      trail)
                    </label>
                    <input
                      type="text"
                      value={suspendReason}
                      onChange={(e) => setSuspendReason(e.target.value)}
                      placeholder="e.g., Repeated policy violation / fraudulent bookings"
                      className="w-full rounded-lg border border-red-200 bg-white px-3 py-2 text-xs focus:outline-none"
                    />
                    <div className="mt-2.5 flex justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          setSuspendingId(null);
                          setSuspendReason("");
                        }}
                        className="rounded-lg border border-zinc-200 bg-white px-3 py-1.5 text-xs font-semibold text-zinc-700"
                      >
                        Cancel
                      </button>
                      <button
                        type="button"
                        disabled={isBusy || suspendReason.trim().length < 4}
                        onClick={() =>
                          updateUserStatus(
                            u.id,
                            "suspended",
                            suspendReason.trim()
                          )
                        }
                        className="rounded-lg bg-red-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-red-700 disabled:opacity-60"
                      >
                        Confirm Suspension
                      </button>
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
