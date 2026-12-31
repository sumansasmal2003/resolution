"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import { useParams } from "next/navigation";
import {
  AlertCircle,
  ArrowUpRight,
  Building2,
  CheckCircle2,
  Clock,
  Landmark,
  Loader2,
  ReceiptText,
  Smartphone,
  Wallet,
} from "lucide-react";
import {
  AnimatedDropdown,
  type DropdownOption,
} from "@/components/ui/AnimatedDropdown";

interface BusinessPayoutItem {
  id: string;
  payoutNumber: string;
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
  paidAt: string | null;
  createdAt: string;
}

interface CreditLedgerEntry {
  id: string;
  sourceType: "booking" | "order";
  reference: string;
  description: string;
  grossAmount: number;
  commissionAmount: number;
  netAmount: number;
  settledAt: string;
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

export default function BusinessPayoutsPage() {
  const params = useParams<{ businessId: string }>();
  const businessId = params.businessId;

  const [tab, setTab] = useState<"payouts" | "ledger">("payouts");
  const [summary, setSummary] = useState({
    walletBalance: 0,
    pendingWithdrawal: 0,
    totalPaidOut: 0,
    kycStatus: "pending",
  });
  const [payouts, setPayouts] = useState<BusinessPayoutItem[]>([]);
  const [creditLedger, setCreditLedger] = useState<CreditLedgerEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  // Withdrawal Form State
  const [amount, setAmount] = useState("");
  const [method, setMethod] = useState<"upi" | "bank_transfer">("upi");
  const [accountHolderName, setAccountHolderName] = useState("");
  const [upiId, setUpiId] = useState("");
  const [bankName, setBankName] = useState("");
  const [accountNumber, setAccountNumber] = useState("");
  const [ifscCode, setIfscCode] = useState("");

  const loadData = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const res = await fetch(`/api/v1/business/${businessId}/payouts`, {
        cache: "no-store",
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        setError(json.message || "Failed to load wallet and payouts.");
        return;
      }
      setSummary(json.data.summary);
      setPayouts(json.data.payouts);
      setCreditLedger(json.data.creditLedger);
    } catch {
      setError("Network error while loading payout ledger.");
    } finally {
      setLoading(false);
    }
  }, [businessId]);

  useEffect(() => {
    if (businessId) loadData();
  }, [businessId, loadData]);

  async function handleWithdrawSubmit(e: FormEvent) {
    e.preventDefault();
    setError("");
    setNotice("");
    setSubmitting(true);

    try {
      const res = await fetch(`/api/v1/business/${businessId}/payouts`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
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
        setError(firstFieldErr || json.message || "Could not submit payout.");
        return;
      }

      setNotice(json.data.message);
      setAmount("");
      await loadData();
    } catch {
      setError("Network error while submitting withdrawal request.");
    } finally {
      setSubmitting(false);
    }
  }

  const canWithdraw =
    summary.kycStatus === "approved" && summary.walletBalance >= 100;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-zinc-950">
          Wallet & Payouts Ledger
        </h1>
        <p className="mt-1 text-sm text-zinc-500">
          Track net earnings from completed services and delivered product
          orders, and withdraw funds to your UPI or bank account.
        </p>
      </div>

      {/* Wallet KPIs */}
      <div className="grid gap-4 sm:grid-cols-3">
        <div className="rounded-xl border border-zinc-200 bg-white p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wide text-zinc-500">
              Available Wallet Balance
            </span>
            <Wallet className="h-4 w-4 text-emerald-600" />
          </div>
          <p className="mt-2.5 text-3xl font-extrabold text-zinc-950">
            ₹{summary.walletBalance.toLocaleString("en-IN")}
          </p>
          <p className="mt-1 text-xs text-zinc-500">
            Minimum withdrawal: ₹100
          </p>
        </div>

        <div className="rounded-xl border border-zinc-200 bg-white p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wide text-zinc-500">
              In-Flight Withdrawals
            </span>
            <Clock className="h-4 w-4 text-amber-600" />
          </div>
          <p className="mt-2.5 text-3xl font-extrabold text-amber-700">
            ₹{summary.pendingWithdrawal.toLocaleString("en-IN")}
          </p>
          <p className="mt-1 text-xs text-zinc-500">
            Awaiting admin transfer
          </p>
        </div>

        <div className="rounded-xl border border-zinc-200 bg-white p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wide text-zinc-500">
              Total Settled Payouts
            </span>
            <CheckCircle2 className="h-4 w-4 text-blue-600" />
          </div>
          <p className="mt-2.5 text-3xl font-extrabold text-blue-700">
            ₹{summary.totalPaidOut.toLocaleString("en-IN")}
          </p>
          <p className="mt-1 text-xs text-zinc-500">
            Transferred to your bank/UPI
          </p>
        </div>
      </div>

      {summary.kycStatus !== "approved" && (
        <div className="rounded-xl border border-amber-200 bg-amber-50 p-3.5 text-xs text-amber-900">
          <strong>KYC Required:</strong> Payout withdrawals unlock automatically
          once Admin approves your Business KYC.
        </div>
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

      {/* Request Withdrawal Form */}
      <form
        onSubmit={handleWithdrawSubmit}
        className="rounded-xl border border-zinc-200 bg-white p-5 sm:p-6"
      >
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <h2 className="flex items-center gap-2 text-base font-bold text-zinc-950">
            <ArrowUpRight className="h-4 w-4 text-blue-600" />
            Request Payout Withdrawal
          </h2>
          {summary.walletBalance >= 100 && (
            <button
              type="button"
              onClick={() => setAmount(String(summary.walletBalance))}
              className="rounded-md bg-blue-50 px-2.5 py-1 text-xs font-semibold text-blue-700 hover:bg-blue-100"
            >
              Withdraw Max (₹{summary.walletBalance.toLocaleString("en-IN")})
            </button>
          )}
        </div>

        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <div>
            <label className="mb-1.5 block text-xs font-semibold text-zinc-700">
              Withdrawal Amount (₹) *
            </label>
            <input
              type="number"
              step="any"
              min="100"
              max={summary.walletBalance || undefined}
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
              Transfer Method *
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
              placeholder="Legal name / business account name"
              className="w-full rounded-lg border border-zinc-300 px-3 py-2.5 text-sm focus:border-blue-600 focus:outline-none disabled:bg-zinc-50"
            />
          </div>

          {method === "upi" ? (
            <div className="sm:col-span-2 lg:col-span-3">
              <label className="mb-1.5 block text-xs font-semibold text-zinc-700">
                UPI ID *
              </label>
              <input
                type="text"
                required
                disabled={!canWithdraw}
                value={upiId}
                onChange={(e) => setUpiId(e.target.value)}
                placeholder="e.g., businessname@okhdfcbank"
                className="w-full rounded-lg border border-zinc-300 px-3 py-2.5 font-mono text-sm focus:border-blue-600 focus:outline-none disabled:bg-zinc-50 sm:max-w-md"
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
                  placeholder="e.g., State Bank of India"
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
                  placeholder="Account number"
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

        <div className="mt-5 flex justify-end">
          <button
            type="submit"
            disabled={!canWithdraw || submitting}
            className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
            Submit Withdrawal Request
          </button>
        </div>
      </form>

      {/* Tabs */}
      <div className="flex gap-2 border-b border-zinc-200 pb-3">
        <button
          type="button"
          onClick={() => setTab("payouts")}
          className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold ${
            tab === "payouts"
              ? "bg-blue-600 text-white"
              : "border border-zinc-200 bg-white text-zinc-600 hover:bg-zinc-50"
          }`}
        >
          <Landmark className="h-3.5 w-3.5" />
          Withdrawal History ({payouts.length})
        </button>
        <button
          type="button"
          onClick={() => setTab("ledger")}
          className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold ${
            tab === "ledger"
              ? "bg-blue-600 text-white"
              : "border border-zinc-200 bg-white text-zinc-600 hover:bg-zinc-50"
          }`}
        >
          <ReceiptText className="h-3.5 w-3.5" />
          Earnings Credit Ledger ({creditLedger.length})
        </button>
      </div>

      {loading ? (
        <div className="flex items-center justify-center py-14 text-sm text-zinc-500">
          <Loader2 className="mr-2 h-4 w-4 animate-spin" />
          Loading ledger...
        </div>
      ) : tab === "payouts" ? (
        payouts.length === 0 ? (
          <div className="rounded-xl border border-dashed border-zinc-300 bg-white p-10 text-center text-sm text-zinc-500">
            No payout requests submitted yet.
          </div>
        ) : (
          <div className="space-y-3">
            {payouts.map((p) => (
              <div
                key={p.id}
                className="rounded-xl border border-zinc-200 bg-white p-4 sm:p-5"
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-xs font-bold text-zinc-600">
                        {p.payoutNumber}
                      </span>
                      <span
                        className={`rounded px-2 py-0.5 text-[11px] font-semibold uppercase ${
                          STATUS_STYLE[p.status] ?? "bg-zinc-100 text-zinc-700"
                        }`}
                      >
                        {p.status}
                      </span>
                    </div>
                    <p className="mt-1.5 flex items-center gap-1.5 text-xs text-zinc-600">
                      {p.method === "upi" ? (
                        <>
                          <Smartphone className="h-3.5 w-3.5 text-blue-600" />
                          UPI: <span className="font-mono">{p.payoutDetails.upiId}</span>
                        </>
                      ) : (
                        <>
                          <Building2 className="h-3.5 w-3.5 text-blue-600" />
                          {p.payoutDetails.bankName} · A/C{" "}
                          <span className="font-mono">
                            ••••{p.payoutDetails.accountNumber.slice(-4)}
                          </span>{" "}
                          ({p.payoutDetails.ifscCode})
                        </>
                      )}
                    </p>
                    <p className="mt-1 text-[11px] text-zinc-400">
                      Requested {new Date(p.createdAt).toLocaleString()}
                      {p.paidAt
                        ? ` · Settled ${new Date(p.paidAt).toLocaleString()}`
                        : ""}
                    </p>
                  </div>

                  <div className="text-right">
                    <p className="text-lg font-extrabold text-zinc-950">
                      ₹{p.amount.toLocaleString("en-IN")}
                    </p>
                    {p.transactionReference && (
                      <p className="mt-0.5 font-mono text-[11px] font-semibold text-emerald-700">
                        UTR: {p.transactionReference}
                      </p>
                    )}
                  </div>
                </div>

                {p.rejectionReason && (
                  <p className="mt-3 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
                    <strong>Rejected & Refunded:</strong> {p.rejectionReason}
                  </p>
                )}
              </div>
            ))}
          </div>
        )
      ) : creditLedger.length === 0 ? (
        <div className="rounded-xl border border-dashed border-zinc-300 bg-white p-10 text-center text-sm text-zinc-500">
          Completed service bookings and delivered orders will credit here automatically.
        </div>
      ) : (
        <div className="overflow-hidden rounded-xl border border-zinc-200 bg-white">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-zinc-200 bg-zinc-50 text-xs font-semibold uppercase tracking-wide text-zinc-500">
                <tr>
                  <th className="px-4 py-3">Date</th>
                  <th className="px-4 py-3">Reference</th>
                  <th className="px-4 py-3">Description</th>
                  <th className="px-4 py-3 text-right">Gross</th>
                  <th className="px-4 py-3 text-right">Platform Fee</th>
                  <th className="px-4 py-3 text-right">Net Credit</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-100 text-xs">
                {creditLedger.map((row) => (
                  <tr key={row.id} className="hover:bg-zinc-50/70">
                    <td className="whitespace-nowrap px-4 py-3 text-zinc-500">
                      {new Date(row.settledAt).toLocaleDateString()}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 font-mono font-semibold text-zinc-700">
                      {row.reference}
                    </td>
                    <td className="px-4 py-3 font-medium text-zinc-900">
                      {row.description}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 text-right text-zinc-600">
                      ₹{row.grossAmount.toLocaleString("en-IN")}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 text-right text-red-600">
                      -₹{row.commissionAmount.toLocaleString("en-IN")}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 text-right font-bold text-emerald-700">
                      +₹{row.netAmount.toLocaleString("en-IN")}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
