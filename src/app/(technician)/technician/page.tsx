"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  AlertCircle,
  ArrowRight,
  Briefcase,
  Building2,
  Calendar,
  CheckCircle2,
  KeyRound,
  Loader2,
  MapPin,
  Power,
  Wallet,
  XCircle,
} from "lucide-react";

interface OverviewResponse {
  technician: {
    name: string;
    email: string;
    phone: string;
    mustChangePassword: boolean;
    availabilityStatus: "available" | "on_job" | "offline";
  };
  stats: {
    pendingOffersCount: number;
    activeJobsCount: number;
    completedJobsCount: number;
    totalWalletBalance: number;
  };
  affiliations: Array<{
    profileId: string;
    businessName: string;
    businessCity: string;
    designation: string;
    payoutType: string;
    payoutValue: number;
    walletBalance: number;
  }>;
}

interface OfferItem {
  id: string;
  bookingNumber: string;
  serviceSnapshot: { title: string; durationMins: number };
  scheduledDate: string;
  scheduledSlot: string;
  estimatedPayout: number;
  business: { name: string };
  address: { city: string; state: string; pincode: string };
}

export default function TechnicianDashboardPage() {
  const [overview, setOverview] = useState<OverviewResponse | null>(null);
  const [offers, setOffers] = useState<OfferItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [toggling, setToggling] = useState(false);
  const [busyOfferId, setBusyOfferId] = useState<string | null>(null);
  const [decliningId, setDecliningId] = useState<string | null>(null);
  const [declineReason, setDeclineReason] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const loadAll = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const [ovRes, ofRes] = await Promise.all([
        fetch("/api/v1/technician/overview"),
        fetch("/api/v1/technician/jobs?tab=offers"),
      ]);
      const [ovJson, ofJson] = await Promise.all([ovRes.json(), ofRes.json()]);

      if (!ovRes.ok || !ovJson.success) {
        setError(ovJson.message || "Failed to load dashboard.");
        return;
      }
      setOverview(ovJson.data);
      if (ofRes.ok && ofJson.success) {
        setOffers(ofJson.data.jobs);
      }
    } catch {
      setError("Network error while loading dashboard.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  async function toggleAvailability() {
    if (!overview || overview.technician.availabilityStatus === "on_job") return;
    setToggling(true);
    setError("");
    setNotice("");
    const nextStatus =
      overview.technician.availabilityStatus === "available"
        ? "offline"
        : "available";

    try {
      const res = await fetch("/api/v1/technician/availability", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: nextStatus }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        setError(json.message || "Could not update status.");
        return;
      }
      setNotice(`You are now marked ${nextStatus}.`);
      await loadAll();
    } finally {
      setToggling(false);
    }
  }

  async function respondToOffer(
    bookingId: string,
    decision: "accept" | "decline",
    reason = ""
  ) {
    setBusyOfferId(bookingId);
    setError("");
    setNotice("");
    try {
      const res = await fetch(`/api/v1/technician/jobs/${bookingId}/respond`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ decision, reason }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        setError(json.message || "Could not process offer.");
        return;
      }
      setNotice(json.data.message);
      setDecliningId(null);
      setDeclineReason("");
      await loadAll();
    } finally {
      setBusyOfferId(null);
    }
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center py-20 text-sm text-zinc-500">
        <Loader2 className="mr-2 h-4 w-4 animate-spin" />
        Loading your workspace...
      </div>
    );
  }

  if (!overview) {
    return (
      <div className="rounded-xl border border-red-200 bg-red-50 p-5 text-sm text-red-700">
        {error || "Unable to load technician overview."}
      </div>
    );
  }

  const avail = overview.technician.availabilityStatus;

  return (
    <div className="space-y-6">
      {/* Header + Availability Toggle */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-zinc-950">
            Welcome, {overview.technician.name}
          </h1>
          <p className="mt-1 text-sm text-zinc-500">
            Review service offers, execute assigned jobs, and monitor your payouts.
          </p>
        </div>

        <button
          type="button"
          disabled={toggling || avail === "on_job"}
          onClick={toggleAvailability}
          className={`inline-flex items-center gap-2 rounded-xl border px-4 py-2.5 text-xs font-bold uppercase tracking-wide transition-colors disabled:opacity-60 ${
            avail === "available"
              ? "border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100"
              : avail === "on_job"
              ? "border-blue-200 bg-blue-50 text-blue-700"
              : "border-zinc-300 bg-white text-zinc-600 hover:bg-zinc-100"
          }`}
        >
          <Power className="h-4 w-4" />
          {toggling
            ? "Updating..."
            : avail === "on_job"
            ? "Currently On Job"
            : avail === "available"
            ? "Online · Available"
            : "Offline (Click to Go Online)"}
        </button>
      </div>

      {/* First-Login Password Reminder */}
      {overview.technician.mustChangePassword && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-blue-200 bg-blue-50 p-4 text-sm text-blue-900">
          <div className="flex items-center gap-2.5">
            <KeyRound className="h-4 w-4 shrink-0 text-blue-600" />
            <span>
              You are using a temporary emailed password. Update it to secure your account.
            </span>
          </div>
          <Link
            href="/technician/settings"
            className="rounded-lg bg-blue-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-blue-700"
          >
            Update Password
          </Link>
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

      {/* KPI Cards */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-xl border border-zinc-200 bg-white p-5">
          <p className="text-xs font-semibold uppercase tracking-wide text-zinc-500">
            Pending Offers
          </p>
          <p className="mt-2 text-3xl font-bold text-zinc-950">
            {overview.stats.pendingOffersCount}
          </p>
        </div>

        <div className="rounded-xl border border-zinc-200 bg-white p-5">
          <div className="flex items-center justify-between">
            <p className="text-xs font-semibold uppercase tracking-wide text-zinc-500">
              Active Jobs
            </p>
            <Briefcase className="h-4 w-4 text-blue-600" />
          </div>
          <p className="mt-2 text-3xl font-bold text-zinc-950">
            {overview.stats.activeJobsCount}
          </p>
          <Link
            href="/technician/jobs"
            className="mt-1 inline-flex items-center gap-1 text-xs font-semibold text-blue-600 hover:text-blue-700"
          >
            Open execution board <ArrowRight className="h-3 w-3" />
          </Link>
        </div>

        <div className="rounded-xl border border-zinc-200 bg-white p-5">
          <p className="text-xs font-semibold uppercase tracking-wide text-zinc-500">
            Completed Jobs
          </p>
          <p className="mt-2 text-3xl font-bold text-zinc-950">
            {overview.stats.completedJobsCount}
          </p>
        </div>

        <div className="rounded-xl border border-zinc-200 bg-white p-5">
          <div className="flex items-center justify-between">
            <p className="text-xs font-semibold uppercase tracking-wide text-zinc-500">
              Wallet Balance
            </p>
            <Wallet className="h-4 w-4 text-emerald-600" />
          </div>
          <p className="mt-2 text-3xl font-bold text-zinc-950">
            ₹{overview.stats.totalWalletBalance.toLocaleString("en-IN")}
          </p>
          <Link
            href="/technician/earnings"
            className="mt-1 inline-flex items-center gap-1 text-xs font-semibold text-emerald-700 hover:text-emerald-800"
          >
            View ledger <ArrowRight className="h-3 w-3" />
          </Link>
        </div>
      </div>

      {/* Pending Offers Inbox */}
      <div className="rounded-2xl border border-zinc-200 bg-white">
        <div className="flex items-center justify-between border-b border-zinc-200 px-5 py-4">
          <div>
            <h2 className="text-base font-bold text-zinc-950">
              Incoming Job Offers ({offers.length})
            </h2>
            <p className="text-xs text-zinc-500">
              Accept an offer to unlock full customer address, contact number, and direct chat.
            </p>
          </div>
        </div>

        {offers.length === 0 ? (
          <div className="p-10 text-center text-sm text-zinc-500">
            No pending job offers right now. Stay online to receive new dispatches.
          </div>
        ) : (
          <div className="divide-y divide-zinc-100">
            {offers.map((offer) => {
              const isBusy = busyOfferId === offer.id;
              const isDeclining = decliningId === offer.id;

              return (
                <div key={offer.id} className="p-5">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono text-xs font-bold text-zinc-500">
                          {offer.bookingNumber}
                        </span>
                        <span className="rounded bg-blue-50 px-2 py-0.5 text-[11px] font-semibold text-blue-700">
                          {offer.business.name}
                        </span>
                      </div>
                      <h3 className="mt-1 text-base font-bold text-zinc-950">
                        {offer.serviceSnapshot.title}
                      </h3>
                      <div className="mt-2 flex flex-wrap gap-4 text-xs text-zinc-600">
                        <span className="inline-flex items-center gap-1">
                          <Calendar className="h-3.5 w-3.5 text-blue-600" />
                          {offer.scheduledDate} · {offer.scheduledSlot}
                        </span>
                        <span className="inline-flex items-center gap-1">
                          <MapPin className="h-3.5 w-3.5 text-zinc-400" />
                          {offer.address.city}, {offer.address.state} (
                          {offer.address.pincode})
                        </span>
                      </div>
                    </div>

                    <div className="text-right">
                      <span className="block text-[11px] font-semibold uppercase text-zinc-400">
                        Est. Payout
                      </span>
                      <span className="text-xl font-extrabold text-emerald-700">
                        ₹{offer.estimatedPayout.toLocaleString("en-IN")}
                      </span>
                    </div>
                  </div>

                  {isDeclining && (
                    <div className="mt-4 rounded-xl border border-red-200 bg-red-50/50 p-3.5">
                      <label className="mb-1.5 block text-xs font-semibold text-red-900">
                        Reason for declining (shared with {offer.business.name})
                      </label>
                      <input
                        type="text"
                        value={declineReason}
                        onChange={(e) => setDeclineReason(e.target.value)}
                        placeholder="e.g., Already booked in another zone during this slot"
                        className="w-full rounded-lg border border-red-200 bg-white px-3 py-2 text-xs focus:border-red-500 focus:outline-none"
                      />
                      <div className="mt-2.5 flex justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            setDecliningId(null);
                            setDeclineReason("");
                          }}
                          className="rounded-lg border border-zinc-200 bg-white px-3 py-1.5 text-xs font-semibold text-zinc-700"
                        >
                          Cancel
                        </button>
                        <button
                          type="button"
                          disabled={isBusy || declineReason.trim().length < 3}
                          onClick={() =>
                            respondToOffer(offer.id, "decline", declineReason)
                          }
                          className="rounded-lg bg-red-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-red-700 disabled:opacity-60"
                        >
                          Confirm Decline
                        </button>
                      </div>
                    </div>
                  )}

                  {!isDeclining && (
                    <div className="mt-4 flex flex-wrap items-center justify-end gap-2">
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => {
                          setDecliningId(offer.id);
                          setDeclineReason("");
                        }}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-red-200 bg-white px-3.5 py-2 text-xs font-semibold text-red-600 hover:bg-red-50"
                      >
                        <XCircle className="h-4 w-4" />
                        Decline
                      </button>
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => respondToOffer(offer.id, "accept")}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-60"
                      >
                        {isBusy ? (
                          <Loader2 className="h-4 w-4 animate-spin" />
                        ) : (
                          <CheckCircle2 className="h-4 w-4" />
                        )}
                        Accept Job Offer
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Affiliated Businesses */}
      <div className="rounded-2xl border border-zinc-200 bg-white p-5">
        <h2 className="mb-3 flex items-center gap-2 text-sm font-bold text-zinc-950">
          <Building2 className="h-4 w-4 text-blue-600" />
          Affiliated Businesses
        </h2>
        <div className="grid gap-3 sm:grid-cols-2">
          {overview.affiliations.map((aff) => (
            <div
              key={aff.profileId}
              className="rounded-xl border border-zinc-200 bg-zinc-50 p-4 text-xs"
            >
              <p className="text-sm font-bold text-zinc-950">
                {aff.businessName}
              </p>
              <p className="mt-0.5 text-zinc-500">
                {aff.designation} · {aff.businessCity}
              </p>
              <p className="mt-2 font-semibold text-zinc-700">
                Payout:{" "}
                {aff.payoutType === "commission_percent"
                  ? `${aff.payoutValue}% per job`
                  : `₹${aff.payoutValue} (${aff.payoutType.replace(/_/g, " ")})`}
              </p>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
