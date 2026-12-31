"use client";

import { useCallback, useEffect, useState } from "react";
import {
  AlertCircle,
  Ban,
  Building2,
  CheckCircle2,
  Loader2,
  MapPin,
  Percent,
  Power,
  Search,
  ShieldCheck,
  Star,
  XCircle,
} from "lucide-react";
import {
  AnimatedDropdown,
  type DropdownOption,
} from "@/components/ui/AnimatedDropdown";

interface AdminBusinessRow {
  id: string;
  name: string;
  slug: string;
  contactEmail: string;
  contactPhone: string;
  city: string;
  state: string;
  servicePincodes: string[];
  isActive: boolean;
  kyc: {
    status: "pending" | "approved" | "rejected";
    gstNumber: string;
    panNumber: string;
    tradeLicenseNumber: string;
    rejectionReason: string;
  };
  commissionOverride: number | null;
  sectorDefaultCommission: number;
  effectiveCommission: number;
  ratingAvg: number;
  ratingCount: number;
  sectorName: string;
  owner: { name: string; email: string; status: string };
  counts: { services: number; products: number; technicians: number };
  createdAt: string;
}

const KYC_FILTER: DropdownOption[] = [
  { value: "all", label: "All KYC Statuses" },
  { value: "pending", label: "Pending Review" },
  { value: "approved", label: "Approved" },
  { value: "rejected", label: "Rejected" },
];

const ACTIVE_FILTER: DropdownOption[] = [
  { value: "all", label: "All Storefronts" },
  { value: "active", label: "Active Only" },
  { value: "suspended", label: "Suspended Only" },
];

export default function AdminBusinessesPage() {
  const [kycStatus, setKycStatus] = useState("all");
  const [activeFilter, setActiveFilter] = useState("all");
  const [q, setQ] = useState("");
  const [businesses, setBusinesses] = useState<AdminBusinessRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  // Inline action states
  const [reasonPrompt, setReasonPrompt] = useState<{
    businessId: string;
    mode: "kyc_reject" | "suspend";
  } | null>(null);
  const [reasonText, setReasonText] = useState("");
  const [commissionDrafts, setCommissionDrafts] = useState<
    Record<string, string>
  >({});

  const loadBusinesses = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const params = new URLSearchParams();
      if (kycStatus !== "all") params.set("kycStatus", kycStatus);
      if (activeFilter !== "all") params.set("active", activeFilter);
      if (q.trim()) params.set("q", q.trim());

      const res = await fetch(
        `/api/v1/admin/businesses?${params.toString()}`,
        { cache: "no-store" }
      );
      const json = await res.json();
      if (!res.ok || !json.success) {
        setError(json.message || "Failed to load businesses.");
        return;
      }
      setBusinesses(json.data.businesses);
    } catch {
      setError("Network error while loading businesses.");
    } finally {
      setLoading(false);
    }
  }, [kycStatus, activeFilter, q]);

  useEffect(() => {
    const timer = setTimeout(loadBusinesses, 250);
    return () => clearTimeout(timer);
  }, [loadBusinesses]);

  async function runAction(
    businessId: string,
    payload: Record<string, unknown>
  ) {
    setBusyId(businessId);
    setError("");
    setNotice("");
    try {
      const res = await fetch(`/api/v1/admin/businesses/${businessId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        setError(json.message || "Action failed.");
        return;
      }
      setNotice(json.data.message);
      setReasonPrompt(null);
      setReasonText("");
      await loadBusinesses();
    } catch {
      setError("Network error while updating business.");
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-zinc-950">
          Businesses, KYC & Commission Control
        </h1>
        <p className="mt-1 text-sm text-zinc-500">
          Verify KYC registrations, suspend or activate storefronts, and set
          custom platform commission overrides without viewing private CRM or
          billing records.
        </p>
      </div>

      {/* Filters */}
      <div className="grid gap-3 rounded-xl border border-zinc-200 bg-white p-4 sm:grid-cols-3">
        <div className="relative">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-400" />
          <input
            type="text"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Search business name, email, city..."
            className="w-full rounded-lg border border-zinc-300 bg-white py-2.5 pl-9 pr-3 text-sm focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
          />
        </div>

        <AnimatedDropdown
          options={KYC_FILTER}
          value={kycStatus}
          onChange={setKycStatus}
        />

        <AnimatedDropdown
          options={ACTIVE_FILTER}
          value={activeFilter}
          onChange={setActiveFilter}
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
          Loading registered businesses...
        </div>
      ) : businesses.length === 0 ? (
        <div className="rounded-xl border border-dashed border-zinc-300 bg-white p-12 text-center">
          <Building2 className="mx-auto mb-3 h-8 w-8 text-zinc-300" />
          <p className="text-sm font-medium text-zinc-700">
            No businesses match your filters.
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {businesses.map((b) => {
            const isBusy = busyId === b.id;
            const isPromptOpen = reasonPrompt?.businessId === b.id;
            const commVal =
              commissionDrafts[b.id] ??
              (b.commissionOverride !== null
                ? String(b.commissionOverride)
                : "");

            return (
              <div
                key={b.id}
                className="rounded-2xl border border-zinc-200 bg-white p-5 sm:p-6"
              >
                {/* Header */}
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="text-lg font-bold text-zinc-950">
                        {b.name}
                      </h3>
                      <span className="rounded bg-blue-50 px-2 py-0.5 text-[11px] font-semibold text-blue-700">
                        {b.sectorName}
                      </span>
                      <span
                        className={`rounded px-2 py-0.5 text-[10px] font-bold uppercase ${
                          b.kyc.status === "approved"
                            ? "bg-emerald-100 text-emerald-700"
                            : b.kyc.status === "rejected"
                            ? "bg-red-100 text-red-700"
                            : "bg-amber-100 text-amber-800"
                        }`}
                      >
                        KYC: {b.kyc.status}
                      </span>
                      <span
                        className={`rounded px-2 py-0.5 text-[10px] font-bold uppercase ${
                          b.isActive
                            ? "bg-emerald-50 text-emerald-700"
                            : "bg-red-100 text-red-700"
                        }`}
                      >
                        {b.isActive ? "Storefront Live" : "Suspended"}
                      </span>
                    </div>

                    <p className="mt-1 text-xs text-zinc-500">
                      Owner: <strong className="text-zinc-800">{b.owner.name}</strong>{" "}
                      ({b.owner.email}) ·{" "}
                      <span className="inline-flex items-center gap-1">
                        <MapPin className="h-3 w-3" />
                        {b.city}, {b.state}
                      </span>
                    </p>
                  </div>

                  <div className="flex items-center gap-4 text-xs">
                    {b.ratingCount > 0 && (
                      <span className="inline-flex items-center gap-1 rounded-lg bg-amber-50 px-2.5 py-1 font-semibold text-amber-800">
                        <Star className="h-3.5 w-3.5 fill-amber-400 text-amber-400" />
                        {b.ratingAvg.toFixed(1)} ({b.ratingCount})
                      </span>
                    )}
                    <div className="text-right text-zinc-600">
                      <span className="font-semibold text-zinc-900">
                        {b.counts.services}
                      </span>{" "}
                      svc ·{" "}
                      <span className="font-semibold text-zinc-900">
                        {b.counts.products}
                      </span>{" "}
                      prod ·{" "}
                      <span className="font-semibold text-zinc-900">
                        {b.counts.technicians}
                      </span>{" "}
                      tech
                    </div>
                  </div>
                </div>

                {/* KYC Credentials + Commission Override Row */}
                <div className="mt-4 grid gap-3 rounded-xl bg-zinc-50 p-4 text-xs sm:grid-cols-2">
                  <div>
                    <p className="font-semibold text-zinc-500">
                      KYC Registration Identifiers
                    </p>
                    <div className="mt-1.5 flex flex-wrap gap-x-4 gap-y-1 font-mono text-zinc-800">
                      <span>GST: {b.kyc.gstNumber || "—"}</span>
                      <span>PAN: {b.kyc.panNumber || "—"}</span>
                      <span>License: {b.kyc.tradeLicenseNumber || "—"}</span>
                    </div>
                    {b.kyc.rejectionReason && (
                      <p className="mt-1.5 text-red-600">
                        Last Rejection: {b.kyc.rejectionReason}
                      </p>
                    )}
                  </div>

                  <div>
                    <p className="font-semibold text-zinc-500">
                      Platform Commission Rate (Effective:{" "}
                      <strong className="text-zinc-900">
                        {b.effectiveCommission}%
                      </strong>{" "}
                      · Sector Default: {b.sectorDefaultCommission}%)
                    </p>
                    <div className="mt-2 flex flex-wrap items-center gap-2">
                      <div className="relative w-28">
                        <input
                          type="number"
                          min="0"
                          max="50"
                          step="any"
                          value={commVal}
                          onWheel={(e) => e.currentTarget.blur()}
                          onChange={(e) =>
                            setCommissionDrafts((prev) => ({
                              ...prev,
                              [b.id]: e.target.value,
                            }))
                          }
                          placeholder={`${b.sectorDefaultCommission}`}
                          className="w-full rounded-lg border border-zinc-300 bg-white py-1.5 pl-2.5 pr-6 text-xs font-semibold focus:border-blue-600 focus:outline-none"
                        />
                        <Percent className="pointer-events-none absolute right-2 top-1/2 h-3 w-3 -translate-y-1/2 text-zinc-400" />
                      </div>
                      <button
                        type="button"
                        disabled={isBusy || commVal.trim() === ""}
                        onClick={() =>
                          runAction(b.id, {
                            action: "set_commission",
                            commissionOverride: Number(commVal),
                          })
                        }
                        className="rounded-lg bg-blue-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
                      >
                        Set Override
                      </button>
                      {b.commissionOverride !== null && (
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => {
                            setCommissionDrafts((prev) => ({
                              ...prev,
                              [b.id]: "",
                            }));
                            runAction(b.id, {
                              action: "set_commission",
                              commissionOverride: null,
                            });
                          }}
                          className="rounded-lg border border-zinc-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-zinc-600 hover:bg-zinc-100"
                        >
                          Reset Default
                        </button>
                      )}
                    </div>
                  </div>
                </div>

                {/* Inline Reason Prompt (KYC Reject / Storefront Suspend) */}
                {isPromptOpen && reasonPrompt && (
                  <div className="mt-4 rounded-xl border border-red-200 bg-red-50/70 p-3.5">
                    <label className="mb-1.5 block text-xs font-semibold text-red-900">
                      {reasonPrompt.mode === "kyc_reject"
                        ? "KYC rejection reason (emailed to business owner)"
                        : "Storefront suspension reason (emailed to business owner)"}
                    </label>
                    <input
                      type="text"
                      value={reasonText}
                      onChange={(e) => setReasonText(e.target.value)}
                      placeholder="Enter clear reason..."
                      className="w-full rounded-lg border border-red-200 bg-white px-3 py-2 text-xs focus:outline-none"
                    />
                    <div className="mt-2.5 flex justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          setReasonPrompt(null);
                          setReasonText("");
                        }}
                        className="rounded-lg border border-zinc-200 bg-white px-3 py-1.5 text-xs font-semibold text-zinc-700"
                      >
                        Cancel
                      </button>
                      <button
                        type="button"
                        disabled={isBusy || reasonText.trim().length < 4}
                        onClick={() =>
                          reasonPrompt.mode === "kyc_reject"
                            ? runAction(b.id, {
                                action: "kyc_decision",
                                decision: "rejected",
                                reason: reasonText.trim(),
                              })
                            : runAction(b.id, {
                                action: "toggle_active",
                                isActive: false,
                                reason: reasonText.trim(),
                              })
                        }
                        className="rounded-lg bg-red-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-red-700 disabled:opacity-60"
                      >
                        Confirm
                      </button>
                    </div>
                  </div>
                )}

                {/* Governance Action Controls */}
                {!isPromptOpen && (
                  <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-zinc-100 pt-4">
                    <div className="flex flex-wrap items-center gap-2">
                      {b.kyc.status !== "approved" && (
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() =>
                            runAction(b.id, {
                              action: "kyc_decision",
                              decision: "approved",
                            })
                          }
                          className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-60"
                        >
                          <ShieldCheck className="h-3.5 w-3.5" />
                          Approve KYC
                        </button>
                      )}
                      {b.kyc.status !== "rejected" && (
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => {
                            setReasonPrompt({
                              businessId: b.id,
                              mode: "kyc_reject",
                            });
                            setReasonText("");
                          }}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-amber-200 bg-amber-50 px-3.5 py-2 text-xs font-semibold text-amber-900 hover:bg-amber-100 disabled:opacity-60"
                        >
                          <XCircle className="h-3.5 w-3.5" />
                          Reject KYC
                        </button>
                      )}
                    </div>

                    {b.isActive ? (
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => {
                          setReasonPrompt({
                            businessId: b.id,
                            mode: "suspend",
                          });
                          setReasonText("");
                        }}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-red-200 bg-white px-3.5 py-2 text-xs font-semibold text-red-600 hover:bg-red-50 disabled:opacity-60"
                      >
                        <Ban className="h-3.5 w-3.5" />
                        Suspend Storefront
                      </button>
                    ) : (
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() =>
                          runAction(b.id, {
                            action: "toggle_active",
                            isActive: true,
                          })
                        }
                        className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-60"
                      >
                        <Power className="h-3.5 w-3.5" />
                        Reactivate Storefront
                      </button>
                    )}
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
