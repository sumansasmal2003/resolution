"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import {
  AlertCircle,
  CheckCircle2,
  Clock,
  CreditCard,
  Loader2,
  Wallet,
} from "lucide-react";
import {
  AnimatedDropdown,
  type DropdownOption,
} from "@/components/ui/AnimatedDropdown";

interface WalletItem {
  profileId: string;
  businessName: string;
  walletBalance: number;
  bankName: string;
  accountNumberMasked: string;
  ifscCode: string;
  upiId: string;
  preferredMethod: "bank_transfer" | "upi";
}

interface PayoutItem {
  id: string;
  payoutNumber: string;
  businessName: string;
  amount: number;
  method: string;
  status: "pending" | "approved" | "paid" | "rejected";
  transactionReference: string;
  rejectionReason: string;
  paidAt: string | null;
  createdAt: string;
}

const METHOD_OPTIONS: DropdownOption[] = [
  { value: "bank_transfer", label: "Bank Account Transfer" },
  { value: "upi", label: "UPI Transfer" },
];

export default function DeliveryEarningsPage() {
  const [summary, setSummary] = useState({
    totalAvailable: 0,
    pendingWithdrawal: 0,
    totalPaidOut: 0,
  });
  const [wallets, setWallets] = useState<WalletItem[]>([]);
  const [payouts, setPayouts] = useState<PayoutItem[]>([]);
  const [loading, setLoading] = useState(true);

  const [selectedProfileId, setSelectedProfileId] = useState("");
  const [amount, setAmount] = useState("");
  const [method, setMethod] = useState("bank_transfer");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const loadPayouts = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const res = await fetch("/api/v1/delivery/payouts", { cache: "no-store" });
      const json = await res.json();
      if (!res.ok || !json.success) {
        setError(json.message || "Could not load earnings.");
        return;
      }
      setSummary(json.data.summary);
      const list: WalletItem[] = json.data.wallets || [];
      setWallets(list);
      setPayouts(json.data.payouts || []);
      if (list.length > 0 && !selectedProfileId) {
        setSelectedProfileId(list[0].profileId);
        setMethod(list[0].preferredMethod || "bank_transfer");
      }
    } catch {
      setError("Network error while loading earnings.");
    } finally {
      setLoading(false);
    }
  }, [selectedProfileId]);

  useEffect(() => {
    loadPayouts();
  }, [loadPayouts]);

  async function handleWithdraw(e: FormEvent) {
    e.preventDefault();
    setError("");
    setNotice("");
    setSubmitting(true);
    try {
      const res = await fetch("/api/v1/delivery/payouts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          profileId: selectedProfileId,
          amount: Number(amount),
          method,
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        setError(json.message || "Could not submit withdrawal request.");
        return;
      }
      setNotice(json.data.message);
      setAmount("");
      await loadPayouts();
    } catch {
      setError("Network error while requesting payout.");
    } finally {
      setSubmitting(false);
    }
  }

  const walletOptions: DropdownOption[] = wallets.map((w) => ({
    value: w.profileId,
    label: `${w.businessName} — ₹${w.walletBalance.toLocaleString("en-IN")} available`,
  }));

  const selectedWallet = wallets.find((w) => w.profileId === selectedProfileId);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-zinc-950">
          Earnings &amp; Payouts
        </h1>
        <p className="mt-1 text-sm text-zinc-500">
          Withdraw completed delivery earnings directly to your verified bank
          account or UPI ID.
        </p>
      </div>

      {/* KPI Cards */}
      <div className="grid gap-4 sm:grid-cols-3">
        {[
          {
            label: "Available Balance",
            value: `₹${summary.totalAvailable.toLocaleString("en-IN")}`,
            icon: Wallet,
            tone: "bg-emerald-50 text-emerald-600",
          },
          {
            label: "Pending Settlement",
            value: `₹${summary.pendingWithdrawal.toLocaleString("en-IN")}`,
            icon: Clock,
            tone: "bg-amber-50 text-amber-600",
          },
          {
            label: "Total Paid Out",
            value: `₹${summary.totalPaidOut.toLocaleString("en-IN")}`,
            icon: CreditCard,
            tone: "bg-blue-50 text-blue-600",
          },
        ].map((card) => {
          const Icon = card.icon;
          return (
            <div
              key={card.label}
              className="rounded-2xl border border-zinc-200 bg-white p-5"
            >
              <div className="flex items-center justify-between">
                <p className="text-xs font-semibold text-zinc-500">
                  {card.label}
                </p>
                <span
                  className={`flex h-9 w-9 items-center justify-center rounded-xl ${card.tone}`}
                >
                  <Icon className="h-4 w-4" />
                </span>
              </div>
              <p className="mt-3 text-3xl font-extrabold tracking-tight text-zinc-950">
                {card.value}
              </p>
            </div>
          );
        })}
      </div>

      {error && (
        <div className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 p-3.5 text-xs font-medium text-red-700">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {notice && (
        <div className="flex items-start gap-2 rounded-xl border border-emerald-200 bg-emerald-50 p-3.5 text-xs font-medium text-emerald-800">
          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
          <span>{notice}</span>
        </div>
      )}

      {loading ? (
        <div className="flex items-center justify-center py-20 text-sm text-zinc-500">
          <Loader2 className="mr-2 h-4 w-4 animate-spin text-blue-600" />
          Loading wallet details...
        </div>
      ) : (
        <div className="grid gap-6 lg:grid-cols-12">
          {/* Withdrawal Form */}
          <form
            onSubmit={handleWithdraw}
            className="space-y-4 rounded-2xl border border-zinc-200 bg-white p-6 lg:col-span-5"
          >
            <h2 className="text-sm font-bold text-zinc-950">
              Request Withdrawal
            </h2>

            <div>
              <label className="mb-1.5 block text-xs font-semibold text-zinc-700">
                Select Business Wallet
              </label>
              <AnimatedDropdown
                options={walletOptions}
                value={selectedProfileId}
                onChange={setSelectedProfileId}
              />
            </div>

            {selectedWallet && (
              <div className="rounded-xl border border-zinc-200 bg-slate-50/70 p-3 text-xs text-zinc-600">
                <p className="font-semibold text-zinc-900">
                  {selectedWallet.bankName} ({selectedWallet.accountNumberMasked})
                </p>
                <p className="mt-0.5 font-mono text-[11px]">
                  IFSC: {selectedWallet.ifscCode}
                  {selectedWallet.upiId ? ` · UPI: ${selectedWallet.upiId}` : ""}
                </p>
              </div>
            )}

            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1.5 block text-xs font-semibold text-zinc-700">
                  Amount (₹) *
                </label>
                <input
                  type="number"
                  min={100}
                  step="1"
                  required
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                  placeholder="Min ₹100"
                  className="w-full rounded-xl border border-zinc-300 bg-white px-3.5 py-2.5 text-sm text-zinc-950 focus:border-blue-600 focus:outline-none"
                />
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-semibold text-zinc-700">
                  Payout Method
                </label>
                <AnimatedDropdown
                  options={METHOD_OPTIONS}
                  value={method}
                  onChange={setMethod}
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={submitting || !selectedProfileId}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-blue-600 px-4 py-3 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-60"
            >
              {submitting && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              Submit Payout Request
            </button>
          </form>

          {/* Payout History */}
          <div className="rounded-2xl border border-zinc-200 bg-white p-6 lg:col-span-7">
            <h2 className="text-sm font-bold text-zinc-950">Payout History</h2>
            {payouts.length === 0 ? (
              <p className="mt-6 text-center text-xs text-zinc-500">
                No withdrawal requests submitted yet.
              </p>
            ) : (
              <div className="mt-4 space-y-3">
                {payouts.map((p) => (
                  <div
                    key={p.id}
                    className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-zinc-100 bg-slate-50/70 p-4 text-xs"
                  >
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-mono font-bold text-zinc-950">
                          {p.payoutNumber}
                        </span>
                        <span className="rounded-full bg-white px-2 py-0.5 text-[10px] font-bold uppercase text-zinc-700 ring-1 ring-zinc-200">
                          {p.status}
                        </span>
                      </div>
                      <p className="mt-1 text-zinc-500">
                        {p.businessName} · {p.method.replace(/_/g, " ")} ·{" "}
                        {new Date(p.createdAt).toLocaleDateString()}
                      </p>
                      {p.transactionReference && (
                        <p className="mt-0.5 font-mono text-[11px] text-emerald-700">
                          UTR: {p.transactionReference}
                        </p>
                      )}
                      {p.rejectionReason && (
                        <p className="mt-0.5 text-[11px] text-red-600">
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
            )}
          </div>
        </div>
      )}
    </div>
  );
}
