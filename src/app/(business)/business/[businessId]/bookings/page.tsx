"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import {
  AlertCircle,
  Briefcase,
  Calendar,
  CheckCircle2,
  Clock,
  Download,
  FileSpreadsheet,
  FileText,
  Loader2,
  Lock,
  MapPin,
  Phone,
  Send,
  XCircle,
} from "lucide-react";
import {
  AnimatedDropdown,
  type DropdownOption,
} from "@/components/ui/AnimatedDropdown";
import type { BookingDispatchGate } from "@/lib/booking-gates";

interface BookingRow {
  id: string;
  bookingNumber: string;
  serviceSnapshot: { title: string; pricingType: string; basePrice: number };
  scheduledDate: string;
  scheduledSlot: string;
  address: { line1: string; city: string; state: string; pincode: string };
  customerNotes: string;
  pricing: {
    totalAmount: number;
    technicianPayoutAmount: number;
    businessNetAmount: number;
  };
  status: string;
  offerStatus: string;
  offerDeclineReason: string;
  technicianProfileId: string | null;
  customer: { name: string; email: string; phone: string };
  technician: { name: string; phone: string } | null;
  crmCustomerId: string | null;
  linkedQuotation: { id: string; quoteNumber: string; status: string } | null;
  linkedInvoice: { id: string; invoiceNumber: string; status: string } | null;
  dispatchGate?: BookingDispatchGate;
}

interface TechOption {
  profileId: string;
  name: string;
  designation: string;
  availabilityStatus: string;
  payoutType: string;
  payoutValue: number;
}

const STATUS_OPTIONS: DropdownOption[] = [
  { value: "all", label: "All Bookings" },
  { value: "pending", label: "Pending Confirmation" },
  { value: "confirmed", label: "Confirmed (Unassigned)" },
  { value: "offer_sent", label: "Offer Sent to Tech" },
  { value: "assigned", label: "Assigned" },
  { value: "en_route", label: "En Route" },
  { value: "in_progress", label: "In Progress" },
  { value: "completed", label: "Completed" },
  { value: "cancelled", label: "Cancelled" },
];

const STATUS_STYLES: Record<string, string> = {
  pending: "bg-amber-100 text-amber-800",
  confirmed: "bg-blue-100 text-blue-700",
  offer_sent: "bg-indigo-100 text-indigo-700",
  assigned: "bg-sky-100 text-sky-700",
  en_route: "bg-purple-100 text-purple-700",
  in_progress: "bg-cyan-100 text-cyan-800",
  completed: "bg-emerald-100 text-emerald-700",
  cancelled: "bg-red-100 text-red-700",
};

function getGateForRow(b: BookingRow): BookingDispatchGate {
  if (b.dispatchGate) return b.dispatchGate;

  const pt = (b.serviceSnapshot?.pricingType || "").toLowerCase();
  const isQuoteBased = pt === "quote" || pt === "quote_based";
  if (!isQuoteBased) {
    return {
      isQuoteBased: false,
      canApprove: true,
      canAssignTechnician: true,
      state: "not_required",
      reason: "",
      quoteId: b.linkedQuotation?.id ?? null,
      quoteNumber: b.linkedQuotation?.quoteNumber ?? null,
      quoteStatus: b.linkedQuotation?.status ?? null,
    };
  }

  const q = b.linkedQuotation;
  if (!q) {
    return {
      isQuoteBased: true,
      canApprove: false,
      canAssignTechnician: false,
      state: "not_sent",
      reason:
        "This is a quote-based service. Send a quotation to the customer and wait for their approval before confirming or assigning a technician.",
      quoteId: null,
      quoteNumber: null,
      quoteStatus: "not_sent",
    };
  }

  if (q.status === "approved" || q.status === "converted") {
    return {
      isQuoteBased: true,
      canApprove: true,
      canAssignTechnician: true,
      state: "approved",
      reason: "",
      quoteId: q.id,
      quoteNumber: q.quoteNumber,
      quoteStatus: q.status,
    };
  }

  return {
    isQuoteBased: true,
    canApprove: false,
    canAssignTechnician: false,
    state:
      q.status === "draft" ||
      q.status === "rejected" ||
      q.status === "revision_requested" ||
      q.status === "expired"
        ? q.status
        : "sent",
    reason: `Quotation ${q.quoteNumber} is currently "${q.status.replace(
      /_/g,
      " "
    )}". Customer approval is required before confirming the booking or assigning a technician.`,
    quoteId: q.id,
    quoteNumber: q.quoteNumber,
    quoteStatus: q.status,
  };
}

export default function BusinessBookingsPage() {
  const params = useParams<{ businessId: string }>();
  const businessId = params.businessId;

  const [statusFilter, setStatusFilter] = useState("all");
  const [bookings, setBookings] = useState<BookingRow[]>([]);
  const [technicians, setTechnicians] = useState<TechOption[]>([]);
  const [selectedTechByBooking, setSelectedTechByBooking] = useState<
    Record<string, string>
  >({});
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const loadBookings = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const res = await fetch(
        `/api/v1/business/${businessId}/bookings?status=${statusFilter}`,
        { cache: "no-store" }
      );
      const json = await res.json();
      if (!res.ok || !json.success) {
        setError(json.message || "Failed to load bookings.");
        return;
      }
      setBookings(json.data.bookings);
      setTechnicians(json.data.technicians);
    } catch {
      setError("Network error while loading bookings.");
    } finally {
      setLoading(false);
    }
  }, [businessId, statusFilter]);

  useEffect(() => {
    if (businessId) loadBookings();
  }, [businessId, loadBookings]);

  const techDropdownOptions: DropdownOption[] = technicians.map((t) => ({
    value: t.profileId,
    label: t.name,
    description: `${t.designation} · ${
      t.payoutType === "commission_percent"
        ? `${t.payoutValue}%`
        : `₹${t.payoutValue}`
    }`,
    badge: t.availabilityStatus,
  }));

  async function generateBookingInvoice(bookingId: string) {
    setBusyId(bookingId);
    setError("");
    setNotice("");
    try {
      const res = await fetch(`/api/v1/business/${businessId}/invoices`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ bookingId, sendEmailNow: true }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        setError(json.message || "Could not generate invoice.");
        return;
      }
      setNotice(json.data.message);
      await loadBookings();
    } catch {
      setError("Network error while generating invoice.");
    } finally {
      setBusyId(null);
    }
  }

  async function dispatchAction(
    bookingId: string,
    payload: {
      action: "confirm" | "send_offer" | "cancel";
      technicianProfileId?: string;
    }
  ) {
    setBusyId(bookingId);
    setError("");
    setNotice("");
    try {
      const res = await fetch(
        `/api/v1/business/${businessId}/bookings/${bookingId}/dispatch`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        }
      );
      const json = await res.json();
      if (!res.ok || !json.success) {
        setError(json.message || "Dispatch action failed.");
        return;
      }
      setNotice(json.data.message);
      await loadBookings();
    } catch {
      setError("Network error during dispatch.");
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-zinc-950">
            Bookings &amp; Technician Dispatch
          </h1>
          <p className="mt-1 text-sm text-zinc-500">
            Confirm incoming customer bookings and dispatch job offers to your
            onboarded technicians. Quote-based bookings require customer
            quotation approval first.
          </p>
        </div>

        <div className="w-56">
          <AnimatedDropdown
            options={STATUS_OPTIONS}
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
          Loading bookings...
        </div>
      ) : bookings.length === 0 ? (
        <div className="rounded-xl border border-dashed border-zinc-300 bg-white p-12 text-center">
          <Briefcase className="mx-auto mb-3 h-8 w-8 text-zinc-300" />
          <p className="text-sm font-medium text-zinc-700">
            No bookings found for this filter.
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {bookings.map((b) => {
            const isBusy = busyId === b.id;
            const canDispatch =
              b.status === "pending" ||
              b.status === "confirmed" ||
              b.status === "offer_sent" ||
              b.status === "assigned";
            const chosenTech =
              selectedTechByBooking[b.id] ?? b.technicianProfileId ?? "";

            const gate = getGateForRow(b);
            const isQuoteLocked =
              gate.isQuoteBased &&
              (!gate.canApprove || !gate.canAssignTechnician);

            const needsNewOrRevisedQuote =
              gate.state === "not_sent" ||
              gate.state === "rejected" ||
              gate.state === "revision_requested" ||
              gate.state === "expired";

            const quoteBuilderHref = b.crmCustomerId
              ? `/business/${businessId}/billing?tab=builder&mode=quotation&customerId=${
                  b.crmCustomerId
                }&bookingId=${b.id}&title=${encodeURIComponent(
                  `${b.serviceSnapshot.title} (${b.bookingNumber})`
                )}`
              : `/business/${businessId}/billing?tab=builder&mode=quotation&bookingId=${
                  b.id
                }&title=${encodeURIComponent(
                  `${b.serviceSnapshot.title} (${b.bookingNumber})`
                )}`;

            return (
              <div
                key={b.id}
                className="rounded-xl border border-zinc-200 bg-white p-5"
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-xs font-bold text-zinc-500">
                        {b.bookingNumber}
                      </span>
                      <span
                        className={`rounded px-2 py-0.5 text-[11px] font-semibold uppercase ${
                          STATUS_STYLES[b.status] ?? "bg-zinc-100 text-zinc-700"
                        }`}
                      >
                        {b.status.replace(/_/g, " ")}
                      </span>
                      {gate.isQuoteBased && (
                        <span className="rounded bg-blue-50 px-2 py-0.5 text-[10px] font-bold uppercase text-blue-700">
                          Quote Based
                        </span>
                      )}
                    </div>
                    <h3 className="mt-1.5 text-base font-bold text-zinc-950">
                      {b.serviceSnapshot.title}
                    </h3>
                  </div>

                  <div className="text-right">
                    <p className="text-lg font-extrabold text-zinc-950">
                      ₹{b.pricing.totalAmount.toLocaleString("en-IN")}
                    </p>
                    {b.pricing.technicianPayoutAmount > 0 && (
                      <p className="text-[11px] text-zinc-500">
                        Tech payout: ₹{b.pricing.technicianPayoutAmount}
                      </p>
                    )}
                  </div>
                </div>

                <div className="mt-4 grid gap-3 rounded-lg bg-zinc-50 p-3.5 text-xs sm:grid-cols-3">
                  <div>
                    <p className="font-semibold text-zinc-500">Customer</p>
                    <p className="mt-0.5 font-semibold text-zinc-900">
                      {b.customer.name}
                    </p>
                    <p className="mt-0.5 flex items-center gap-1 text-zinc-600">
                      <Phone className="h-3 w-3" />
                      {b.customer.phone}
                    </p>
                  </div>
                  <div>
                    <p className="font-semibold text-zinc-500">Schedule</p>
                    <p className="mt-0.5 flex items-center gap-1 font-medium text-zinc-900">
                      <Calendar className="h-3 w-3 text-blue-600" />
                      {b.scheduledDate} · {b.scheduledSlot}
                    </p>
                  </div>
                  <div>
                    <p className="font-semibold text-zinc-500">
                      Service Address
                    </p>
                    <p className="mt-0.5 flex items-start gap-1 text-zinc-800">
                      <MapPin className="mt-0.5 h-3 w-3 shrink-0 text-zinc-400" />
                      <span>
                        {b.address.line1}, {b.address.city} ({b.address.pincode}
                        )
                      </span>
                    </p>
                  </div>
                </div>

                {b.customerNotes && (
                  <p className="mt-3 text-xs text-zinc-600">
                    <strong className="text-zinc-800">Customer Notes:</strong>{" "}
                    {b.customerNotes}
                  </p>
                )}

                {/* Quote-Based Gate Banner */}
                {b.status !== "cancelled" && gate.isQuoteBased && (
                  <div
                    className={`mt-3 flex flex-wrap items-center justify-between gap-3 rounded-lg border px-3.5 py-2.5 text-xs ${
                      !isQuoteLocked
                        ? "border-emerald-200 bg-emerald-50 text-emerald-900"
                        : gate.state === "rejected" ||
                          gate.state === "revision_requested" ||
                          gate.state === "expired"
                        ? "border-red-200 bg-red-50 text-red-900"
                        : "border-amber-200 bg-amber-50 text-amber-900"
                    }`}
                  >
                    <div className="flex min-w-0 flex-1 items-start gap-2">
                      {!isQuoteLocked ? (
                        <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                      ) : gate.state === "sent" ? (
                        <Clock className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
                      ) : (
                        <Lock className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" />
                      )}
                      <div className="min-w-0">
                        <p className="font-bold">
                          {gate.state === "approved" &&
                            `Quotation ${gate.quoteNumber} Approved — Ready to Confirm & Assign Technician`}
                          {gate.state === "not_sent" &&
                            "Quotation Required Before Approval & Technician Assignment"}
                          {gate.state === "draft" &&
                            `Draft Quotation ${gate.quoteNumber} Not Sent Yet`}
                          {gate.state === "sent" &&
                            `Quotation ${gate.quoteNumber} Sent — Waiting for Customer Approval`}
                          {gate.state === "revision_requested" &&
                            `Customer Requested Revision on ${gate.quoteNumber}`}
                          {gate.state === "rejected" &&
                            `Customer Rejected Quotation ${gate.quoteNumber}`}
                          {gate.state === "expired" &&
                            `Quotation ${gate.quoteNumber} Expired`}
                        </p>
                        <p className="mt-0.5 text-[11px] opacity-90">
                          {!isQuoteLocked
                            ? "Customer approved the quote and booking pricing has been synced."
                            : gate.reason}
                        </p>
                      </div>
                    </div>

                    {isQuoteLocked && needsNewOrRevisedQuote && (
                      <Link
                        href={quoteBuilderHref}
                        className="inline-flex shrink-0 items-center gap-1.5 rounded-lg bg-blue-600 px-3 py-1.5 text-[11px] font-semibold text-white hover:bg-blue-700"
                      >
                        <FileSpreadsheet className="h-3.5 w-3.5" />
                        {gate.state === "not_sent"
                          ? "Create & Send Quotation"
                          : "Send Revised Quotation"}
                      </Link>
                    )}

                    {isQuoteLocked && gate.state === "draft" && (
                      <Link
                        href={`/business/${businessId}/billing?tab=quotations`}
                        className="inline-flex shrink-0 items-center gap-1.5 rounded-lg bg-amber-600 px-3 py-1.5 text-[11px] font-semibold text-white hover:bg-amber-700"
                      >
                        <Send className="h-3.5 w-3.5" />
                        Send Draft Quote
                      </Link>
                    )}
                  </div>
                )}

                {b.offerStatus === "declined" && b.offerDeclineReason && (
                  <div className="mt-3 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900">
                    <strong>Previous technician declined:</strong>{" "}
                    {b.offerDeclineReason} — Select another technician below.
                  </div>
                )}

                {b.technician && b.offerStatus !== "declined" && (
                  <p className="mt-3 text-xs text-zinc-600">
                    <strong className="text-zinc-800">
                      Assigned Technician:
                    </strong>{" "}
                    {b.technician.name} ({b.technician.phone}) · Offer:{" "}
                    <span className="font-semibold uppercase">
                      {b.offerStatus}
                    </span>
                  </p>
                )}

                {/* Connected Billing Bar (Quotation / Invoice / PDF) */}
                {b.status !== "cancelled" && (
                  <div className="mt-4 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-zinc-200 bg-zinc-50 px-3.5 py-2.5 text-xs">
                    <div className="flex flex-wrap items-center gap-2">
                      {b.linkedQuotation ? (
                        <a
                          href={`/api/v1/documents/quotation/${b.linkedQuotation.id}/pdf`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 rounded-md bg-blue-50 px-2.5 py-1 font-semibold text-blue-700 hover:bg-blue-100"
                        >
                          <FileSpreadsheet className="h-3.5 w-3.5" />
                          {b.linkedQuotation.quoteNumber} (
                          {b.linkedQuotation.status.replace(/_/g, " ")})
                        </a>
                      ) : null}

                      {(!b.linkedQuotation || needsNewOrRevisedQuote) && (
                        <Link
                          href={quoteBuilderHref}
                          className="inline-flex items-center gap-1 rounded-md border border-blue-200 bg-white px-2.5 py-1 font-semibold text-blue-700 hover:bg-blue-50"
                        >
                          <FileSpreadsheet className="h-3.5 w-3.5" />
                          {b.linkedQuotation
                            ? "Revise Quotation"
                            : "Create Quotation"}
                        </Link>
                      )}

                      {b.linkedInvoice ? (
                        <a
                          href={`/api/v1/documents/invoice/${b.linkedInvoice.id}/pdf`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 rounded-md bg-emerald-50 px-2.5 py-1 font-semibold text-emerald-700 hover:bg-emerald-100"
                        >
                          <Download className="h-3.5 w-3.5" />
                          {b.linkedInvoice.invoiceNumber} PDF (
                          {b.linkedInvoice.status})
                        </a>
                      ) : (
                        <button
                          type="button"
                          disabled={isBusy || isQuoteLocked}
                          title={isQuoteLocked ? gate.reason : undefined}
                          onClick={() => generateBookingInvoice(b.id)}
                          className="inline-flex items-center gap-1 rounded-md border border-emerald-200 bg-white px-2.5 py-1 font-semibold text-emerald-700 hover:bg-emerald-50 disabled:cursor-not-allowed disabled:opacity-50"
                        >
                          <FileText className="h-3.5 w-3.5" />
                          Generate &amp; Email Invoice
                        </button>
                      )}
                    </div>

                    <span className="text-[11px] text-zinc-500">
                      Pricing: {b.serviceSnapshot.pricingType}
                    </span>
                  </div>
                )}

                {/* Dispatch Controls */}
                {canDispatch && (
                  <div className="mt-4 flex flex-wrap items-end justify-between gap-3 border-t border-zinc-100 pt-4">
                    <div className="flex flex-1 flex-wrap items-end gap-2">
                      <div className="min-w-[230px] flex-1 sm:max-w-xs">
                        <AnimatedDropdown
                          placeholder={
                            isQuoteLocked
                              ? "Locked until customer approves quotation"
                              : technicians.length === 0
                              ? "Onboard a technician first"
                              : "Select technician to dispatch"
                          }
                          options={techDropdownOptions}
                          value={chosenTech}
                          onChange={(val) =>
                            setSelectedTechByBooking((prev) => ({
                              ...prev,
                              [b.id]: val,
                            }))
                          }
                          disabled={technicians.length === 0 || isQuoteLocked}
                        />
                      </div>

                      <button
                        type="button"
                        disabled={isBusy || !chosenTech || isQuoteLocked}
                        title={isQuoteLocked ? gate.reason : undefined}
                        onClick={() =>
                          dispatchAction(b.id, {
                            action: "send_offer",
                            technicianProfileId: chosenTech,
                          })
                        }
                        className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3.5 py-2.5 text-xs font-semibold text-white hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50"
                      >
                        {isBusy ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : isQuoteLocked ? (
                          <Lock className="h-3.5 w-3.5" />
                        ) : (
                          <Send className="h-3.5 w-3.5" />
                        )}
                        Send Job Offer
                      </button>
                    </div>

                    <div className="flex items-center gap-2">
                      {b.status === "pending" && (
                        <button
                          type="button"
                          disabled={isBusy || isQuoteLocked}
                          title={isQuoteLocked ? gate.reason : undefined}
                          onClick={() =>
                            dispatchAction(b.id, { action: "confirm" })
                          }
                          className="inline-flex items-center gap-1 rounded-lg border border-blue-200 bg-blue-50 px-3 py-2 text-xs font-semibold text-blue-700 hover:bg-blue-100 disabled:cursor-not-allowed disabled:opacity-50"
                        >
                          {isQuoteLocked && <Lock className="h-3 w-3" />}
                          Confirm Only
                        </button>
                      )}
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() =>
                          dispatchAction(b.id, { action: "cancel" })
                        }
                        className="inline-flex items-center gap-1 rounded-lg border border-red-200 bg-white px-3 py-2 text-xs font-semibold text-red-600 hover:bg-red-50 disabled:opacity-60"
                      >
                        <XCircle className="h-3.5 w-3.5" />
                        Cancel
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
