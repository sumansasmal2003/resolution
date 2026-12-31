"use client";

import { useCallback, useEffect, useState } from "react";
import {
  AlertCircle,
  BarChart3,
  Building2,
  CheckCircle2,
  Clock,
  IndianRupee,
  Landmark,
  Loader2,
  Smartphone,
  Wallet,
  Wrench,
  XCircle,
} from "lucide-react";
import {
  AnimatedDropdown,
  type DropdownOption,
} from "@/components/ui/AnimatedDropdown";

interface AnalyticsData {
  serviceGmv: number;
  orderGmv: number;
  totalGmv: number;
  serviceCommission: number;
  orderCommission: number;
  totalPlatformRevenue: number;
  completedBookingsCount: number;
  deliveredOrdersCount: number;
  heldWalletLiability: number;
  heldBusinessWallets: number;
  heldTechWallets: number;
  pendingPayoutsCount: number;
  pendingPayoutsAmount: number;
  totalPaidOutAmount: number;
  totalPaidOutCount: number;
  sectorRevenue: Array<{
    sectorName: string;
    gmv: number;
    commission: number;
    transactions: number;
  }>;
}

interface AdminPayoutRow {
  id: string;
  payoutNumber: string;
  recipientType: "business" | "technician";
  recipientName: string;
  recipientEmail: string;
  businessName: string;
  requestedBy: string;
  requestedByPhone: string;
  amount: number;
  method: "upi" | "bank_transfer";
  payoutDetails: {
    accountHolderName: string;
    upiId: string;
    bankName: string;
    accountNumber: string;
    ifscCode: string;
  };
  status: "pending" | "approved" | "paid" | "rejected";
  transactionReference: string;
  rejectionReason: string;
  processedByName: string | null;
  paidAt: string | null;
  createdAt: string;
}

const STATUS_FILTER: DropdownOption[] = [
  { value: "all", label: "All Statuses" },
  { value: "pending", label: "Pending Review" },
  { value: "approved", label: "Approved (Ready to Pay)" },
  { value: "paid", label: "Paid / Settled" },
  { value: "rejected", label: "Rejected & Refunded" },
];

const RECIPIENT_FILTER: DropdownOption[] = [
  { value: "all", label: "All Recipients" },
  { value: "business", label: "Businesses Only" },
  { value: "technician", label: "Technicians Only" },
];

const STATUS_BADGE: Record<string, string> = {
  pending: "bg-amber-100 text-amber-800",
  approved: "bg-blue-100 text-blue-700",
  paid: "bg-emerald-100 text-emerald-700",
  rejected: "bg-red-100 text-red-700",
};

export default function AdminPayoutsFinancePage() {
  const [statusFilter, setStatusFilter] = useState("all");
  const [recipientFilter, setRecipientFilter] = useState("all");
  const [analytics, setAnalytics] = useState<AnalyticsData | null>(null);
  const [payouts, setPayouts] = useState<AdminPayoutRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  // Per-row inline inputs for UTR settlement & rejection
  const [utrInputs, setUtrInputs] = useState<Record<string, string>>({});
  const [rejectingId, setRejectingId] = useState<string | null>(null);
  const [rejectReason, setRejectReason] = useState("");

  const loadData = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const params = new URLSearchParams();
      if (statusFilter !== "all") params.set("status", statusFilter);
      if (recipientFilter !== "all") {
        params.set("recipientType", recipientFilter);
      }

      const res = await fetch(`/api/v1/admin/payouts?${params.toString()}`, {
        cache: "no-store",
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        setError(json.message || "Failed to load payouts and finance data.");
        return;
      }
      setAnalytics(json.data.analytics);
      setPayouts(json.data.payouts);
    } catch {
      setError("Network error while loading platform finance console.");
    } finally {
      setLoading(false);
    }
  }, [statusFilter, recipientFilter]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  async function processPayout(
    payoutId: string,
    action: "approve" | "mark_paid" | "reject"
  ) {
    setBusyId(payoutId);
    setError("");
    setNotice("");

    try {
      const res = await fetch(`/api/v1/admin/payouts/${payoutId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action,
          transactionReference:
            action === "mark_paid" ? (utrInputs[payoutId] || "").trim() : "",
          rejectionReason: action === "reject" ? rejectReason.trim() : "",
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        setError(json.message || "Could not process payout.");
        return;
      }

      setNotice(json.data.message);
      setRejectingId(null);
      setRejectReason("");
      setUtrInputs((prev) => ({ ...prev, [payoutId]: "" }));
      await loadData();
    } catch {
      setError("Network error while updating payout request.");
    } finally {
      setBusyId(null);
    }
  }

  const maxSectorGmv = Math.max(
    1,
    ...(analytics?.sectorRevenue.map((s) => s.gmv) ?? [1])
  );

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-zinc-950">
          Platform Finance & Payouts Queue
        </h1>
        <p className="mt-1 text-sm text-zinc-500">
          Monitor marketplace GMV, commission revenue, held wallet liabilities,
          and approve or settle Business and Technician withdrawals.
        </p>
      </div>

      {/* Platform Financial KPIs */}
      {analytics && (
        <>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div className="rounded-xl border border-zinc-200 bg-white p-5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold uppercase tracking-wide text-zinc-500">
                  Total Platform GMV
                </span>
                <IndianRupee className="h-4 w-4 text-blue-600" />
              </div>
              <p className="mt-2 text-2xl font-extrabold text-zinc-950">
                ₹{analytics.totalGmv.toLocaleString("en-IN")}
              </p>
              <p className="mt-1 text-[11px] text-zinc-500">
                Services: ₹{analytics.serviceGmv.toLocaleString("en-IN")} (
                {analytics.completedBookingsCount}) · Orders: ₹
                {analytics.orderGmv.toLocaleString("en-IN")} (
                {analytics.deliveredOrdersCount})
              </p>
            </div>

            <div className="rounded-xl border border-zinc-200 bg-white p-5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold uppercase tracking-wide text-zinc-500">
                  Platform Commission
                </span>
                <BarChart3 className="h-4 w-4 text-emerald-600" />
              </div>
              <p className="mt-2 text-2xl font-extrabold text-emerald-700">
                ₹{analytics.totalPlatformRevenue.toLocaleString("en-IN")}
              </p>
              <p className="mt-1 text-[11px] text-zinc-500">
                Services: ₹{analytics.serviceCommission.toLocaleString("en-IN")}{" "}
                · Products: ₹{analytics.orderCommission.toLocaleString("en-IN")}
              </p>
            </div>

            <div className="rounded-xl border border-zinc-200 bg-white p-5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold uppercase tracking-wide text-zinc-500">
                  Held Wallet Liability
                </span>
                <Wallet className="h-4 w-4 text-zinc-600" />
              </div>
              <p className="mt-2 text-2xl font-extrabold text-zinc-950">
                ₹{analytics.heldWalletLiability.toLocaleString("en-IN")}
              </p>
              <p className="mt-1 text-[11px] text-zinc-500">
                Businesses: ₹
                {analytics.heldBusinessWallets.toLocaleString("en-IN")} · Techs:
                ₹{analytics.heldTechWallets.toLocaleString("en-IN")}
              </p>
            </div>

            <div className="rounded-xl border border-zinc-200 bg-white p-5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold uppercase tracking-wide text-zinc-500">
                  Open Payout Queue
                </span>
                <Clock className="h-4 w-4 text-amber-600" />
              </div>
              <p className="mt-2 text-2xl font-extrabold text-amber-700">
                ₹{analytics.pendingPayoutsAmount.toLocaleString("en-IN")}
              </p>
              <p className="mt-1 text-[11px] text-zinc-500">
                {analytics.pendingPayoutsCount} open · Settled: ₹
                {analytics.totalPaidOutAmount.toLocaleString("en-IN")} (
                {analytics.totalPaidOutCount})
              </p>
            </div>
          </div>

          {/* Sector Revenue Breakdown */}
          {analytics.sectorRevenue.length > 0 && (
            <div className="rounded-xl border border-zinc-200 bg-white p-5">
              <h2 className="mb-4 flex items-center gap-2 text-sm font-bold text-zinc-950">
                <BarChart3 className="h-4 w-4 text-blue-600" />
                GMV & Commission by Sector
              </h2>
              <div className="space-y-3">
                {analytics.sectorRevenue.map((sec) => {
                  const pct = Math.max(
                    4,
                    Math.round((sec.gmv / maxSectorGmv) * 100)
                  );
                  return (
                    <div key={sec.sectorName} className="space-y-1 text-xs">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="font-semibold text-zinc-900">
                          {sec.sectorName}{" "}
                          <span className="font-normal text-zinc-400">
                            ({sec.transactions} settled)
                          </span>
                        </span>
                        <span className="text-zinc-600">
                          GMV{" "}
                          <strong className="text-zinc-950">
                            ₹{sec.gmv.toLocaleString("en-IN")}
                          </strong>{" "}
                          · Fee{" "}
                          <strong className="text-emerald-700">
                            ₹{sec.commission.toLocaleString("en-IN")}
                          </strong>
                        </span>
                      </div>
                      <div className="h-2 overflow-hidden rounded-full bg-zinc-100">
                        <div
                          className="h-full rounded-full bg-blue-600"
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </>
      )}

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

      {/* Payout Queue Filter Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-base font-bold text-zinc-950">
          Withdrawal Requests ({payouts.length})
        </h2>
        <div className="flex flex-wrap items-center gap-3">
          <div className="w-48">
            <AnimatedDropdown
              options={RECIPIENT_FILTER}
              value={recipientFilter}
              onChange={setRecipientFilter}
            />
          </div>
          <div className="w-52">
            <AnimatedDropdown
              options={STATUS_FILTER}
              value={statusFilter}
              onChange={setStatusFilter}
            />
          </div>
        </div>
      </div>

      {/* Payout Requests List */}
      {loading ? (
        <div className="flex items-center justify-center py-16 text-sm text-zinc-500">
          <Loader2 className="mr-2 h-4 w-4 animate-spin" />
          Loading payout queue...
        </div>
      ) : payouts.length === 0 ? (
        <div className="rounded-xl border border-dashed border-zinc-300 bg-white p-12 text-center">
          <Landmark className="mx-auto mb-3 h-8 w-8 text-zinc-300" />
          <p className="text-sm font-medium text-zinc-700">
            No payout requests match this filter.
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {payouts.map((p) => {
            const isBusy = busyId === p.id;
            const isFinal = p.status === "paid" || p.status === "rejected";
            const isRejectOpen = rejectingId === p.id;
            const utrVal = utrInputs[p.id] ?? "";

            return (
              <div
                key={p.id}
                className="rounded-xl border border-zinc-200 bg-white p-5"
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-xs font-bold text-zinc-600">
                        {p.payoutNumber}
                      </span>
                      <span
                        className={`rounded px-2 py-0.5 text-[11px] font-semibold uppercase ${
                          STATUS_BADGE[p.status] ?? "bg-zinc-100 text-zinc-700"
                        }`}
                      >
                        {p.status}
                      </span>
                      <span className="inline-flex items-center gap-1 rounded bg-zinc-100 px-2 py-0.5 text-[10px] font-semibold uppercase text-zinc-700">
                        {p.recipientType === "business" ? (
                          <Building2 className="h-3 w-3" />
                        ) : (
                          <Wrench className="h-3 w-3" />
                        )}
                        {p.recipientType}
                      </span>
                    </div>

                    <h3 className="mt-1.5 text-base font-bold text-zinc-950">
                      {p.recipientName}
                      {p.recipientType === "technician" && (
                        <span className="ml-1.5 text-xs font-normal text-zinc-500">
                          (via {p.businessName})
                        </span>
                      )}
                    </h3>
                    <p className="mt-0.5 text-xs text-zinc-500">
                      {p.recipientEmail}
                      {p.requestedByPhone ? ` · ${p.requestedByPhone}` : ""} ·
                      Requested {new Date(p.createdAt).toLocaleString()}
                    </p>
                  </div>

                  <div className="text-right">
                    <p className="text-xl font-extrabold text-zinc-950">
                      ₹{p.amount.toLocaleString("en-IN")}
                    </p>
                    {p.transactionReference && (
                      <p className="mt-0.5 font-mono text-xs font-semibold text-emerald-700">
                        UTR: {p.transactionReference}
                      </p>
                    )}
                  </div>
                </div>

                {/* Beneficiary Transfer Details */}
                <div className="mt-4 rounded-lg border border-zinc-100 bg-zinc-50 p-3.5 text-xs">
                  <p className="font-semibold text-zinc-500">
                    Beneficiary Details ({p.payoutDetails.accountHolderName})
                  </p>
                  {p.method === "upi" ? (
                    <p className="mt-1 flex items-center gap-1.5 font-mono font-semibold text-zinc-900">
                      <Smartphone className="h-3.5 w-3.5 text-blue-600" />
                      UPI ID: {p.payoutDetails.upiId}
                    </p>
                  ) : (
                    <p className="mt-1 flex flex-wrap items-center gap-x-4 gap-y-1 text-zinc-800">
                      <span>
                        <strong>Bank:</strong> {p.payoutDetails.bankName}
                      </span>
                      <span className="font-mono">
                        <strong>A/C:</strong> {p.payoutDetails.accountNumber}
                      </span>
                      <span className="font-mono">
                        <strong>IFSC:</strong> {p.payoutDetails.ifscCode}
                      </span>
                    </p>
                  )}
                </div>

                {p.rejectionReason && (
                  <p className="mt-3 text-xs text-red-600">
                    <strong>Rejection Reason (Refunded):</strong>{" "}
                    {p.rejectionReason}
                  </p>
                )}

                {/* Inline Rejection Form */}
                {isRejectOpen && (
                  <div className="mt-4 rounded-xl border border-red-200 bg-red-50/70 p-3.5">
                    <label className="mb-1.5 block text-xs font-semibold text-red-900">
                      Rejection reason (full amount will be refunded to wallet)
                    </label>
                    <input
                      type="text"
                      value={rejectReason}
                      onChange={(e) => setRejectReason(e.target.value)}
                      placeholder="e.g., IFSC code mismatch / invalid UPI handle"
                      className="w-full rounded-lg border border-red-200 bg-white px-3 py-2 text-xs focus:outline-none"
                    />
                    <div className="mt-2.5 flex justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          setRejectingId(null);
                          setRejectReason("");
                        }}
                        className="rounded-lg border border-zinc-200 bg-white px-3 py-1.5 text-xs font-semibold text-zinc-700"
                      >
                        Cancel
                      </button>
                      <button
                        type="button"
                        disabled={isBusy || rejectReason.trim().length < 4}
                        onClick={() => processPayout(p.id, "reject")}
                        className="rounded-lg bg-red-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-red-700 disabled:opacity-60"
                      >
                        Confirm Reject & Refund
                      </button>
                    </div>
                  </div>
                )}

                {/* Admin Action Controls */}
                {!isFinal && !isRejectOpen && (
                  <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-zinc-100 pt-4">
                    <div className="flex flex-wrap items-center gap-2">
                      {p.status === "pending" && (
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => processPayout(p.id, "approve")}
                          className="rounded-lg border border-blue-200 bg-blue-50 px-3.5 py-2 text-xs font-semibold text-blue-700 hover:bg-blue-100 disabled:opacity-60"
                        >
                          Approve Request
                        </button>
                      )}

                      <input
                        type="text"
                        value={utrVal}
                        onChange={(e) =>
                          setUtrInputs((prev) => ({
                            ...prev,
                            [p.id]: e.target.value,
                          }))
                        }
                        placeholder="Enter Bank UTR / UPI Ref ID"
                        className="w-56 rounded-lg border border-zinc-300 bg-white px-3 py-2 font-mono text-xs focus:border-emerald-600 focus:outline-none"
                      />

                      <button
                        type="button"
                        disabled={isBusy || utrVal.trim().length < 4}
                        onClick={() => processPayout(p.id, "mark_paid")}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-60"
                      >
                        {isBusy ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <CheckCircle2 className="h-3.5 w-3.5" />
                        )}
                        Mark Paid
                      </button>
                    </div>

                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => {
                        setRejectingId(p.id);
                        setRejectReason("");
                      }}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-red-200 px-3 py-2 text-xs font-semibold text-red-600 hover:bg-red-50"
                    >
                      <XCircle className="h-3.5 w-3.5" />
                      Reject & Refund
                    </button>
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
