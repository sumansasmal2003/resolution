"use client";

import { useCallback, useEffect, useState } from "react";
import {
  AlertCircle,
  Building2,
  CheckCircle2,
  Loader2,
  MapPin,
  XCircle,
} from "lucide-react";
import { AnimatedDropdown } from "@/components/ui/AnimatedDropdown";

interface KycBusiness {
  id: string;
  name: string;
  slug: string;
  description: string;
  contactEmail: string;
  contactPhone: string;
  address: {
    line1: string;
    city: string;
    state: string;
    pincode: string;
  };
  servicePincodes: string[];
  kyc: {
    gstNumber?: string;
    panNumber?: string;
    tradeLicenseNumber?: string;
    status: "pending" | "approved" | "rejected";
    rejectionReason?: string;
  };
  commissionOverride: number | null;
  createdAt: string;
  owner: { name: string; email: string; phone: string } | null;
  sector: { name: string; defaultCommissionRate: number } | null;
}

const STATUS_FILTER_OPTIONS = [
  { value: "pending", label: "Pending Review" },
  { value: "approved", label: "Approved Businesses" },
  { value: "rejected", label: "Rejected Submissions" },
  { value: "all", label: "All Businesses" },
];

export default function AdminKycQueuePage() {
  const [statusFilter, setStatusFilter] = useState("pending");
  const [businesses, setBusinesses] = useState<KycBusiness[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [rejectingId, setRejectingId] = useState<string | null>(null);
  const [rejectReason, setRejectReason] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const fetchBusinesses = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const res = await fetch(`/api/v1/admin/businesses?status=${statusFilter}`);
      const json = await res.json();
      if (!res.ok || !json.success) {
        setError(json.message || "Failed to load businesses.");
        return;
      }
      setBusinesses(json.data.businesses);
    } catch {
      setError("Network error while fetching KYC queue.");
    } finally {
      setLoading(false);
    }
  }, [statusFilter]);

  useEffect(() => {
    fetchBusinesses();
  }, [fetchBusinesses]);

  async function submitDecision(
    businessId: string,
    status: "approved" | "rejected",
    reason = ""
  ) {
    setBusyId(businessId);
    setError("");
    setNotice("");
    try {
      const res = await fetch(`/api/v1/admin/businesses/${businessId}/kyc`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status, rejectionReason: reason }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        setError(json.message || "Failed to update KYC status.");
        return;
      }
      setNotice(json.data.message);
      setRejectingId(null);
      setRejectReason("");
      await fetchBusinesses();
    } catch {
      setError("Network error while processing KYC decision.");
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-zinc-950">
            Business KYC Queue
          </h1>
          <p className="mt-1 text-sm text-zinc-500">
            Verify business registrations, GST/PAN credentials, and authorize marketplace access.
          </p>
        </div>

        <div className="w-56">
          <AnimatedDropdown
            options={STATUS_FILTER_OPTIONS}
            value={statusFilter}
            onChange={setStatusFilter}
          />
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

      {loading ? (
        <div className="flex items-center justify-center py-16 text-sm text-zinc-500">
          <Loader2 className="mr-2 h-4 w-4 animate-spin" />
          Loading KYC submissions...
        </div>
      ) : businesses.length === 0 ? (
        <div className="rounded-xl border border-dashed border-zinc-300 bg-white p-12 text-center">
          <Building2 className="mx-auto mb-3 h-8 w-8 text-zinc-300" />
          <p className="text-sm font-medium text-zinc-700">
            No businesses found in this status filter.
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {businesses.map((biz) => {
            const isBusy = busyId === biz.id;
            const isRejectOpen = rejectingId === biz.id;

            return (
              <div
                key={biz.id}
                className="rounded-xl border border-zinc-200 bg-white p-5 sm:p-6"
              >
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="text-lg font-bold text-zinc-950">
                        {biz.name}
                      </h3>
                      <span className="rounded-md bg-blue-50 px-2 py-0.5 text-xs font-semibold text-blue-700">
                        {biz.sector?.name || "Unknown Sector"}
                      </span>
                      <span
                        className={`rounded-md px-2 py-0.5 text-xs font-semibold uppercase ${
                          biz.kyc.status === "approved"
                            ? "bg-emerald-100 text-emerald-700"
                            : biz.kyc.status === "rejected"
                            ? "bg-red-100 text-red-700"
                            : "bg-amber-100 text-amber-800"
                        }`}
                      >
                        {biz.kyc.status}
                      </span>
                    </div>
                    <p className="mt-1 text-xs text-zinc-500">
                      Owner: <strong className="text-zinc-700">{biz.owner?.name}</strong> (
                      {biz.owner?.email}) · Business Contact: {biz.contactEmail} /{" "}
                      {biz.contactPhone}
                    </p>
                  </div>

                  <span className="text-xs text-zinc-400">
                    Submitted {new Date(biz.createdAt).toLocaleDateString()}
                  </span>
                </div>

                <div className="mt-4 grid gap-3 rounded-lg bg-zinc-50 p-4 text-xs sm:grid-cols-2 lg:grid-cols-4">
                  <div>
                    <span className="block font-semibold text-zinc-500">GST Number</span>
                    <span className="mt-0.5 block font-mono text-zinc-900">
                      {biz.kyc.gstNumber || "Not provided"}
                    </span>
                  </div>
                  <div>
                    <span className="block font-semibold text-zinc-500">PAN Number</span>
                    <span className="mt-0.5 block font-mono text-zinc-900">
                      {biz.kyc.panNumber || "Not provided"}
                    </span>
                  </div>
                  <div>
                    <span className="block font-semibold text-zinc-500">Trade License</span>
                    <span className="mt-0.5 block font-mono text-zinc-900">
                      {biz.kyc.tradeLicenseNumber || "Not provided"}
                    </span>
                  </div>
                  <div>
                    <span className="block font-semibold text-zinc-500">Location</span>
                    <span className="mt-0.5 flex items-center gap-1 text-zinc-900">
                      <MapPin className="h-3 w-3 shrink-0 text-zinc-400" />
                      {biz.address.city}, {biz.address.state} ({biz.address.pincode})
                    </span>
                  </div>
                </div>

                {biz.kyc.status === "rejected" && biz.kyc.rejectionReason && (
                  <div className="mt-3 rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-700">
                    <strong>Rejection Reason:</strong> {biz.kyc.rejectionReason}
                  </div>
                )}

                {isRejectOpen && (
                  <div className="mt-4 rounded-xl border border-red-200 bg-red-50/50 p-4">
                    <label className="mb-1.5 block text-xs font-semibold text-red-900">
                      Reason for rejection (sent to the business owner)
                    </label>
                    <textarea
                      rows={2}
                      value={rejectReason}
                      onChange={(e) => setRejectReason(e.target.value)}
                      placeholder="e.g., GST certificate mismatch or incomplete address proof."
                      className="w-full rounded-lg border border-red-200 bg-white px-3 py-2 text-sm focus:border-red-500 focus:outline-none"
                    />
                    <div className="mt-3 flex items-center justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          setRejectingId(null);
                          setRejectReason("");
                        }}
                        className="rounded-lg border border-zinc-200 bg-white px-3 py-1.5 text-xs font-semibold text-zinc-700 hover:bg-zinc-50"
                      >
                        Cancel
                      </button>
                      <button
                        type="button"
                        disabled={isBusy || rejectReason.trim().length < 5}
                        onClick={() => submitDecision(biz.id, "rejected", rejectReason)}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-red-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-red-700 disabled:opacity-60"
                      >
                        {isBusy && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                        Confirm Rejection
                      </button>
                    </div>
                  </div>
                )}

                <div className="mt-4 flex flex-wrap items-center justify-end gap-2 border-t border-zinc-100 pt-4">
                  {biz.kyc.status !== "rejected" && !isRejectOpen && (
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => {
                        setRejectingId(biz.id);
                        setRejectReason("");
                      }}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-red-200 bg-white px-3.5 py-2 text-xs font-semibold text-red-600 hover:bg-red-50 disabled:opacity-60"
                    >
                      <XCircle className="h-4 w-4" />
                      Reject
                    </button>
                  )}

                  {biz.kyc.status !== "approved" && (
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => submitDecision(biz.id, "approved")}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-60"
                    >
                      {isBusy ? (
                        <Loader2 className="h-4 w-4 animate-spin" />
                      ) : (
                        <CheckCircle2 className="h-4 w-4" />
                      )}
                      Approve Business
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
