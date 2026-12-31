"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import {
  AlertCircle,
  ArrowUpRight,
  CheckCircle2,
  Clock,
  Landmark,
  Loader2,
  Wallet,
} from "lucide-react";
import {
  AnimatedDropdown,
  type DropdownOption,
} from "@/components/ui/AnimatedDropdown";

interface EarningsData {
  summary: {
    totalWalletBalance: number;
    upcomingEarnings: number;
    totalJobsCompleted: number;
  };
  byBusiness: Array<{
    profileId: string;
    businessName: string;
    designation: string;
    payoutType: string;
    payoutValue: number;
    walletBalance: number;
    totalJobsCompleted: number;
  }>;
  ledger: Array<{
    id: string;
    bookingNumber: string;
    serviceTitle: string;
    businessName: string;
    completedAt: string;
    payoutAmount: number;
    jobTotal: number;
  }>;
}

interface TechPayoutData {
  summary: {
    totalAvailable: number;
    pendingWithdrawal: number;
    totalPaidOut: number;
  };
  wallets: Array<{
    profileId: string;
    businessName: string;
    walletBalance: number;
  }>;
  payouts: Array<{
    id: string;
    payoutNumber: string;
    businessName: string;
    amount: number;
    method: "upi" | "bank_transfer";
    payoutDetails: { upiId: string; bankName: string; accountNumber: string };
    status: "pending" | "approved" | "paid" | "rejected";
    transactionReference: string;
    rejectionReason: string;
    createdAt: string;
  }>;
}

const METHOD_OPTIONS: DropdownOption[] = [
  { value: "upi", label: "UPI Instant Transfer" },
  { value: "bank_transfer", label: "Bank Transfer (NEFT / IMPS)" },
];

const STATUS_STYLE: Record<string, string> = {
  pending: "bg-amber-100 text-amber-800",
  approved: "bg-blue-100 text-blue-700",
  paid: "bg-emerald-100 text-emerald-700",
  rejected: "bg-red-100 text-red-700",
};

export default function TechnicianEarningsPage() {
  const [earnings, setEarnings] = useState<EarningsData | null>(null);
  const [payoutData, setPayoutData] = useState<TechPayoutData | null>(null);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  // Withdrawal Form State
  const [profileId, setProfileId] = useState("");
  const [amount, setAmount] = useState("");
  const [method, setMethod] = useState<"upi" | "bank_transfer">("upi");
  const [accountHolderName, setAccountHolderName] = useState("");
  const [upiId, setUpiId] = useState("");
  const [bankName, setBankName] = useState("");
  const [accountNumber, setAccountNumber] = useState("");
  const [ifscCode, setIfscCode] = useState("");

  const loadAll = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const [earnRes, payRes] = await Promise.all([
        fetch("/api/v1/technician/earnings", { cache: "no-store" }),
        fetch("/api/v1/technician/payouts", { cache: "no-store" }),
      ]);
      const [earnJson, payJson] = await Promise.all([
        earnRes.json(),
        payRes.json(),
      ]);

      if (earnRes.ok && earnJson.success) {
        setEarnings(earnJson.data);
      }
      if (payRes.ok && payJson.success) {
        setPayoutData(payJson.data);
        setProfileId((prev) => {
          if (prev) return prev;
          return payJson.data.wallets?.[0]?.profileId || "";
        });
      }
    } catch {
      setError("Network error while loading earnings.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const selectedWallet =
    payoutData?.wallets.find((w) => w.profileId === profileId) ?? null;

  const walletOptions: DropdownOption[] = (payoutData?.wallets ?? []).map(
    (w) => ({
      value: w.profileId,
      label: w.businessName,
      badge: `₹${w.walletBalance.toLocaleString("en-IN")}`,
    })
  );

  async function handleWithdraw(e: FormEvent) {
    e.preventDefault();
    if (!profileId) {
      setError("Select a wallet first.");
      return;
    }

    setError("");
    setNotice("");
    setSubmitting(true);

    try {
      const res = await fetch("/api/v1/technician/payouts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          profileId,
          amount: Number(amount),
          method,
          accountHolderName,
          upiId,
          bankName,
          accountNumber,
          ifscCode: ifscCode.toUpperCase(),
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        const firstFieldErr = json.errors
          ? Object.values(json.errors as Record<string, string[]>).flat()[0]
          : null;
        setError(firstFieldErr || json.message || "Could not request payout.");
        return;
      }

      setNotice(json.data.message);
      setAmount("");
      await loadAll();
    } catch {
      setError("Network error while requesting withdrawal.");
    } finally {
      setSubmitting(false);
    }
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center py-20 text-sm text-zinc-500">
        <Loader2 className="mr-2 h-4 w-4 animate-spin" />
        Loading earnings and payout ledger...
      </div>
    );
  }

  if (!earnings || !payoutData) {
    return (
      <div className="rounded-xl border border-red-200 bg-red-50 p-5 text-sm text-red-700">
        {error || "Could not load earnings data."}
      </div>
    );
  }

  const canWithdraw = (selectedWallet?.walletBalance ?? 0) >= 100;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-zinc-950">
          Earnings & Payout Ledger
        </h1>
        <p className="mt-1 text-sm text-zinc-500">
          Every completed job credits your wallet upon Completion OTP
          verification. Withdraw earnings anytime via UPI or bank transfer.
        </p>
      </div>

      {/* Summary KPIs */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-xl border border-zinc-200 bg-white p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wide text-zinc-500">
              Available Balance
            </span>
            <Wallet className="h-4 w-4 text-emerald-600" />
          </div>
          <p className="mt-2 text-2xl font-extrabold text-zinc-950">
            ₹{payoutData.summary.totalAvailable.toLocaleString("en-IN")}
          </p>
        </div>

        <div className="rounded-xl border border-zinc-200 bg-white p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wide text-zinc-500">
              Upcoming (Active Jobs)
            </span>
            <Clock className="h-4 w-4 text-blue-600" />
          </div>
          <p className="mt-2 text-2xl font-extrabold text-zinc-950">
            ₹{earnings.summary.upcomingEarnings.toLocaleString("en-IN")}
          </p>
        </div>

        <div className="rounded-xl border border-zinc-200 bg-white p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wide text-zinc-500">
              Pending Withdrawals
            </span>
            <Landmark className="h-4 w-4 text-amber-600" />
          </div>
          <p className="mt-2 text-2xl font-extrabold text-amber-700">
            ₹{payoutData.summary.pendingWithdrawal.toLocaleString("en-IN")}
          </p>
        </div>

        <div className="rounded-xl border border-zinc-200 bg-white p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wide text-zinc-500">
              Total Paid Out
            </span>
            <CheckCircle2 className="h-4 w-4 text-emerald-600" />
          </div>
          <p className="mt-2 text-2xl font-extrabold text-emerald-700">
            ₹{payoutData.summary.totalPaidOut.toLocaleString("en-IN")}
          </p>
        </div>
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

      {/* Withdrawal Form */}
      <form
        onSubmit={handleWithdraw}
        className="rounded-xl border border-zinc-200 bg-white p-5 sm:p-6"
      >
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <h2 className="flex items-center gap-2 text-base font-bold text-zinc-950">
            <ArrowUpRight className="h-4 w-4 text-blue-600" />
            Withdraw Earnings
          </h2>
          {selectedWallet && selectedWallet.walletBalance >= 100 && (
            <button
              type="button"
              onClick={() => setAmount(String(selectedWallet.walletBalance))}
              className="rounded-md bg-blue-50 px-2.5 py-1 text-xs font-semibold text-blue-700 hover:bg-blue-100"
            >
              Withdraw Max (₹
              {selectedWallet.walletBalance.toLocaleString("en-IN")})
            </button>
          )}
        </div>

        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <label className="mb-1.5 block text-xs font-semibold text-zinc-700">
              Source Wallet *
            </label>
            <AnimatedDropdown
              placeholder="Select business wallet"
              options={walletOptions}
              value={profileId}
              onChange={setProfileId}
            />
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-semibold text-zinc-700">
              Amount (₹) *
            </label>
            <input
              type="number"
              step="any"
              min="100"
              max={selectedWallet?.walletBalance || undefined}
              required
              disabled={!canWithdraw}
              value={amount}
              onWheel={(e) => e.currentTarget.blur()}
              onChange={(e) => setAmount(e.target.value)}
              placeholder="Min ₹100"
              className="w-full rounded-lg border border-zinc-300 px-3 py-2.5 text-sm font-semibold focus:border-blue-600 focus:outline-none disabled:bg-zinc-50"
            />
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-semibold text-zinc-700">
              Method *
            </label>
            <AnimatedDropdown
              options={METHOD_OPTIONS}
              value={method}
              onChange={(v) => setMethod(v as "upi" | "bank_transfer")}
            />
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-semibold text-zinc-700">
              Account Holder Name *
            </label>
            <input
              type="text"
              required
              disabled={!canWithdraw}
              value={accountHolderName}
              onChange={(e) => setAccountHolderName(e.target.value)}
              placeholder="Full legal name"
              className="w-full rounded-lg border border-zinc-300 px-3 py-2.5 text-sm focus:border-blue-600 focus:outline-none disabled:bg-zinc-50"
            />
          </div>

          {method === "upi" ? (
            <div className="sm:col-span-2">
              <label className="mb-1.5 block text-xs font-semibold text-zinc-700">
                UPI ID *
              </label>
              <input
                type="text"
                required
                disabled={!canWithdraw}
                value={upiId}
                onChange={(e) => setUpiId(e.target.value)}
                placeholder="yourname@ybl"
                className="w-full rounded-lg border border-zinc-300 px-3 py-2.5 font-mono text-sm focus:border-blue-600 focus:outline-none disabled:bg-zinc-50"
              />
            </div>
          ) : (
            <>
              <div>
                <label className="mb-1.5 block text-xs font-semibold text-zinc-700">
                  Bank Name *
                </label>
                <input
                  type="text"
                  required
                  disabled={!canWithdraw}
                  value={bankName}
                  onChange={(e) => setBankName(e.target.value)}
                  className="w-full rounded-lg border border-zinc-300 px-3 py-2.5 text-sm focus:border-blue-600 focus:outline-none disabled:bg-zinc-50"
                />
              </div>
              <div>
                <label className="mb-1.5 block text-xs font-semibold text-zinc-700">
                  Account Number *
                </label>
                <input
                  type="text"
                  required
                  disabled={!canWithdraw}
                  value={accountNumber}
                  onChange={(e) => setAccountNumber(e.target.value)}
                  className="w-full rounded-lg border border-zinc-300 px-3 py-2.5 font-mono text-sm focus:border-blue-600 focus:outline-none disabled:bg-zinc-50"
                />
              </div>
              <div>
                <label className="mb-1.5 block text-xs font-semibold text-zinc-700">
                  IFSC Code *
                </label>
                <input
                  type="text"
                  required
                  disabled={!canWithdraw}
                  value={ifscCode}
                  onChange={(e) => setIfscCode(e.target.value.toUpperCase())}
                  placeholder="SBIN0001234"
                  className="w-full rounded-lg border border-zinc-300 px-3 py-2.5 font-mono text-sm uppercase focus:border-blue-600 focus:outline-none disabled:bg-zinc-50"
                />
              </div>
            </>
          )}
        </div>

        <div className="mt-4 flex justify-end">
          <button
            type="submit"
            disabled={!canWithdraw || submitting}
            className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
            Request Payout
          </button>
        </div>
      </form>

      {/* Withdrawal Requests History */}
      {payoutData.payouts.length > 0 && (
        <div className="rounded-xl border border-zinc-200 bg-white">
          <div className="border-b border-zinc-200 px-5 py-4">
            <h2 className="text-sm font-bold text-zinc-950">
              Withdrawal Requests ({payoutData.payouts.length})
            </h2>
          </div>
          <div className="divide-y divide-zinc-100">
            {payoutData.payouts.map((p) => (
              <div
                key={p.id}
                className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5 text-xs"
              >
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono font-bold text-zinc-700">
                      {p.payoutNumber}
                    </span>
                    <span
                      className={`rounded px-2 py-0.5 text-[10px] font-semibold uppercase ${
                        STATUS_STYLE[p.status] ?? "bg-zinc-100 text-zinc-700"
                      }`}
                    >
                      {p.status}
                    </span>
                    <span className="text-zinc-500">via {p.businessName}</span>
                  </div>
                  <p className="mt-1 text-zinc-500">
                    {p.method === "upi"
                      ? `UPI: ${p.payoutDetails.upiId}`
                      : `${p.payoutDetails.bankName} (••••${p.payoutDetails.accountNumber.slice(-4)})`}
                    {p.transactionReference
                      ? ` · UTR: ${p.transactionReference}`
                      : ""}
                  </p>
                  {p.rejectionReason && (
                    <p className="mt-1 text-red-600">
                      Refunded: {p.rejectionReason}
                    </p>
                  )}
                </div>
                <span className="text-sm font-extrabold text-zinc-950">
                  ₹{p.amount.toLocaleString("en-IN")}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Completed Job Payouts Ledger */}
      <div className="overflow-hidden rounded-xl border border-zinc-200 bg-white">
        <div className="border-b border-zinc-200 px-5 py-4">
          <h2 className="text-sm font-bold text-zinc-950">
            Completed Job Credits ({earnings.ledger.length})
          </h2>
        </div>

        {earnings.ledger.length === 0 ? (
          <div className="p-10 text-center text-sm text-zinc-500">
            No completed jobs recorded yet.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-zinc-200 bg-zinc-50 text-xs font-semibold uppercase tracking-wide text-zinc-500">
                <tr>
                  <th className="px-4 py-3">Completed Date</th>
                  <th className="px-4 py-3">Booking</th>
                  <th className="px-4 py-3">Service</th>
                  <th className="px-4 py-3">Business</th>
                  <th className="px-4 py-3 text-right">Your Credit</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-100">
                {earnings.ledger.map((row) => (
                  <tr key={row.id} className="hover:bg-zinc-50/70">
                    <td className="whitespace-nowrap px-4 py-3 text-xs text-zinc-500">
                      {new Date(row.completedAt).toLocaleString()}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 font-mono text-xs font-semibold text-zinc-700">
                      {row.bookingNumber}
                    </td>
                    <td className="px-4 py-3 text-xs font-medium text-zinc-900">
                      {row.serviceTitle}
                    </td>
                    <td className="px-4 py-3 text-xs text-zinc-600">
                      {row.businessName}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 text-right font-bold text-emerald-700">
                      +₹{row.payoutAmount.toLocaleString("en-IN")}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
