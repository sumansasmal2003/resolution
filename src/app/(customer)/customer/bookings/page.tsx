"use client";

import { Suspense, useCallback, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import Link from "next/link";
import {
  AlertCircle,
  Calendar,
  CheckCircle2,
  KeyRound,
  Loader2,
  MapPin,
  MessageSquare,
  Phone,
  Wrench,
  XCircle,
} from "lucide-react";
import { AnimatedDropdown } from "@/components/ui/AnimatedDropdown";
import { BookingChatBox } from "@/components/bookings/BookingChatBox";
import { Star } from "lucide-react";
import { ReviewModal, type ReviewTarget } from "@/components/reviews/ReviewModal";

interface CustomerBooking {
  id: string;
  bookingNumber: string;
  serviceSnapshot: { title: string; warrantyDays: number };
  scheduledDate: string;
  scheduledSlot: string;
  address: { line1: string; city: string; state: string; pincode: string };
  pricing: { serviceAmount: number; taxAmount: number; totalAmount: number };
  status: string;
  startOtp: string;
  completionOtp: string;
  technicianNotes: string;
  cancellationReason: string;
  business: { name: string; contactPhone: string } | null;
  technician: { name: string; phone: string } | null;
}

const FILTER_OPTIONS = [
  { value: "all", label: "All Bookings" },
  { value: "active", label: "Active Bookings" },
  { value: "completed", label: "Completed" },
  { value: "cancelled", label: "Cancelled" },
];

const STEPS = [
  { key: "pending", label: "Placed" },
  { key: "assigned", label: "Tech Assigned" },
  { key: "en_route", label: "En Route" },
  { key: "in_progress", label: "In Progress" },
  { key: "completed", label: "Completed" },
];

function getStepIndex(status: string): number {
  switch (status) {
    case "pending":
    case "confirmed":
    case "offer_sent":
      return 0;
    case "assigned":
      return 1;
    case "en_route":
      return 2;
    case "in_progress":
      return 3;
    case "completed":
      return 4;
    default:
      return -1;
  }
}

function CustomerBookingsContent() {
  const searchParams = useSearchParams();
  const createdBanner = searchParams.get("created");

  const [filter, setFilter] = useState("all");
  const [bookings, setBookings] = useState<CustomerBooking[]>([]);
  const [loading, setLoading] = useState(true);
  const [openChatId, setOpenChatId] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState(
    createdBanner ? `Booking ${createdBanner} confirmed! Track it below.` : ""
  );
    const [reviewsBySource, setReviewsBySource] = useState<
    Record<string, { businessRating: number; technicianRating: number | null; businessReply: string }>
  >({});
  const [reviewTarget, setReviewTarget] = useState<ReviewTarget | null>(null);


  const loadBookings = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
            const [res, revRes] = await Promise.all([
        fetch(`/api/v1/customer/bookings?status=${filter}`, { cache: "no-store" }),
        fetch("/api/v1/customer/reviews", { cache: "no-store" }),
      ]);
      const [json, revJson] = await Promise.all([res.json(), revRes.json()]);
      if (!res.ok || !json.success) {
        setError(json.message || "Failed to load bookings.");
        return;
      }
      setBookings(json.data.bookings);
      if (revRes.ok && revJson.success) {
        const map: Record<string, { businessRating: number; technicianRating: number | null; businessReply: string }> = {};
        for (const r of revJson.data.reviews) {
          if (r.sourceType === "booking") map[r.sourceId] = r;
        }
        setReviewsBySource(map);
      }
    } catch {
      setError("Network error while loading bookings.");
    } finally {
      setLoading(false);
    }
  }, [filter]);

  useEffect(() => {
    loadBookings();
  }, [loadBookings]);

  async function handleCancel(bookingId: string) {
    setBusyId(bookingId);
    setError("");
    setNotice("");
    try {
      const res = await fetch(`/api/v1/customer/bookings/${bookingId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "cancel",
          reason: "Cancelled by customer from portal.",
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        setError(json.message || "Could not cancel booking.");
        return;
      }
      setNotice("Booking cancelled.");
      await loadBookings();
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-zinc-950">
            My Service Bookings
          </h1>
          <p className="mt-1 text-sm text-zinc-500">
            Track live service progress, share Start/Completion OTPs with your technician, and chat directly.
          </p>
        </div>

        <div className="w-52">
          <AnimatedDropdown
            options={FILTER_OPTIONS}
            value={filter}
            onChange={setFilter}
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
        <div className="flex items-center justify-center py-20 text-sm text-zinc-500">
          <Loader2 className="mr-2 h-4 w-4 animate-spin" />
          Loading your bookings...
        </div>
      ) : bookings.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-zinc-300 bg-white p-12 text-center">
          <Calendar className="mx-auto mb-3 h-8 w-8 text-zinc-300" />
          <p className="text-sm font-semibold text-zinc-800">No bookings yet</p>
          <p className="mt-1 text-xs text-zinc-500">
            Explore verified services to schedule your first appointment.
          </p>
          <Link
            href="/customer"
            className="mt-5 inline-flex items-center rounded-lg bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700"
          >
            Browse Services
          </Link>
        </div>
      ) : (
        <div className="space-y-4">
          {bookings.map((b) => {
            const stepIdx = getStepIndex(b.status);
            const isCancelled = b.status === "cancelled";
            const canCancel =
              !isCancelled &&
              b.status !== "in_progress" &&
              b.status !== "completed";
            const chatOpen = openChatId === b.id;

            return (
              <div
                key={b.id}
                className="rounded-2xl border border-zinc-200 bg-white p-5 sm:p-6"
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-xs font-bold text-zinc-500">
                        {b.bookingNumber}
                      </span>
                      <span
                        className={`rounded px-2 py-0.5 text-[11px] font-semibold uppercase ${
                          isCancelled
                            ? "bg-red-100 text-red-700"
                            : b.status === "completed"
                            ? "bg-emerald-100 text-emerald-700"
                            : "bg-blue-100 text-blue-700"
                        }`}
                      >
                        {b.status.replace(/_/g, " ")}
                      </span>
                    </div>
                    <h3 className="mt-1.5 text-lg font-bold text-zinc-950">
                      {b.serviceSnapshot.title}
                    </h3>
                    <p className="mt-0.5 text-xs text-zinc-500">
                      Provider: <strong className="text-zinc-800">{b.business?.name}</strong>{" "}
                      ({b.business?.contactPhone})
                    </p>
                  </div>

                  <div className="text-right">
                    <p className="text-lg font-extrabold text-zinc-950">
                      ₹{b.pricing.totalAmount.toLocaleString("en-IN")}
                    </p>
                    {b.pricing.taxAmount > 0 && (
                      <p className="text-[11px] text-zinc-400">
                        incl. ₹{b.pricing.taxAmount} tax
                      </p>
                    )}
                  </div>
                </div>

                {/* Progress Stepper */}
                {!isCancelled && (
                  <div className="mt-5 grid grid-cols-5 gap-1.5">
                    {STEPS.map((step, idx) => {
                      const done = idx <= stepIdx;
                      return (
                        <div key={step.key} className="flex flex-col gap-1.5">
                          <div
                            className={`h-1.5 rounded-full ${
                              done ? "bg-blue-600" : "bg-zinc-200"
                            }`}
                          />
                          <span
                            className={`text-[10px] font-semibold ${
                              done ? "text-blue-700" : "text-zinc-400"
                            }`}
                          >
                            {step.label}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                )}

                {/* Details + OTP Cards */}
                <div className="mt-5 grid gap-3 rounded-xl bg-zinc-50 p-4 text-xs sm:grid-cols-3">
                  <div>
                    <p className="font-semibold text-zinc-500">Schedule & Location</p>
                    <p className="mt-1 flex items-center gap-1 font-medium text-zinc-900">
                      <Calendar className="h-3.5 w-3.5 text-blue-600" />
                      {b.scheduledDate} · {b.scheduledSlot}
                    </p>
                    <p className="mt-1 flex items-start gap-1 text-zinc-600">
                      <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-zinc-400" />
                      <span>
                        {b.address.line1}, {b.address.city} ({b.address.pincode})
                      </span>
                    </p>
                  </div>

                  <div>
                    <p className="font-semibold text-zinc-500">Assigned Technician</p>
                    {b.technician ? (
                      <>
                        <p className="mt-1 flex items-center gap-1.5 font-semibold text-zinc-900">
                          <Wrench className="h-3.5 w-3.5 text-blue-600" />
                          {b.technician.name}
                        </p>
                        <p className="mt-1 flex items-center gap-1.5 text-zinc-600">
                          <Phone className="h-3.5 w-3.5 text-zinc-400" />
                          {b.technician.phone}
                        </p>
                      </>
                    ) : (
                      <p className="mt-1 text-zinc-500">
                        Waiting for technician assignment...
                      </p>
                    )}
                  </div>

                  {/* Security OTP Box */}
                  {!isCancelled && b.status !== "completed" && (
                    <div className="rounded-lg border border-blue-200 bg-blue-50/70 p-3">
                      <p className="flex items-center gap-1 font-bold text-blue-900">
                        <KeyRound className="h-3.5 w-3.5" />
                        Verification OTPs
                      </p>
                      <div className="mt-2 flex items-center justify-between gap-2">
                        <div>
                          <span className="block text-[10px] uppercase text-blue-700">
                            Start OTP
                          </span>
                          <span className="font-mono text-base font-extrabold tracking-widest text-blue-950">
                            {b.startOtp}
                          </span>
                        </div>
                        <div className="text-right">
                          <span className="block text-[10px] uppercase text-blue-700">
                            Complete OTP
                          </span>
                          <span className="font-mono text-base font-extrabold tracking-widest text-blue-950">
                            {b.completionOtp}
                          </span>
                        </div>
                      </div>
                    </div>
                  )}
                </div>

                {b.technicianNotes && (
                  <p className="mt-3 text-xs text-zinc-600">
                    <strong className="text-zinc-800">Technician Summary:</strong>{" "}
                    {b.technicianNotes}
                  </p>
                )}

                {isCancelled && b.cancellationReason && (
                  <p className="mt-3 text-xs text-red-600">
                    <strong>Cancellation Reason:</strong> {b.cancellationReason}
                  </p>
                )}

                {/* Actions */}
                <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-zinc-100 pt-4">
                  <button
                    type="button"
                    onClick={() => setOpenChatId(chatOpen ? null : b.id)}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-200 bg-white px-3.5 py-2 text-xs font-semibold text-zinc-700 hover:bg-zinc-50"
                  >
                    <MessageSquare className="h-3.5 w-3.5 text-blue-600" />
                    {chatOpen ? "Hide Conversation" : "Chat with Provider / Tech"}
                  </button>

                                    {b.status === "completed" &&
                    (reviewsBySource[b.id] ? (
                      <span className="inline-flex items-center gap-1.5 rounded-lg border border-amber-200 bg-amber-50 px-3 py-1.5 text-xs font-semibold text-amber-800">
                        <Star className="h-3.5 w-3.5 fill-amber-400 text-amber-400" />
                        Rated {reviewsBySource[b.id].businessRating}★
                        {reviewsBySource[b.id].technicianRating
                          ? ` · Tech ${reviewsBySource[b.id].technicianRating}★`
                          : ""}
                      </span>
                    ) : (
                      <button
                        type="button"
                        onClick={() =>
                          setReviewTarget({
                            sourceType: "booking",
                            sourceId: b.id,
                            sourceNumber: b.bookingNumber,
                            title: b.serviceSnapshot.title,
                            businessName: b.business?.name || "Service Provider",
                            technicianName: b.technician?.name || null,
                          })
                        }
                        className="inline-flex items-center gap-1.5 rounded-lg bg-amber-500 px-3.5 py-2 text-xs font-semibold text-white hover:bg-amber-600"
                      >
                        <Star className="h-3.5 w-3.5" />
                        Rate Service & Technician
                      </button>
                    ))}

                  {canCancel && (
                    <button
                      type="button"
                      disabled={busyId === b.id}
                      onClick={() => handleCancel(b.id)}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-red-200 bg-white px-3.5 py-2 text-xs font-semibold text-red-600 hover:bg-red-50 disabled:opacity-60"
                    >
                      {busyId === b.id ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <XCircle className="h-3.5 w-3.5" />
                      )}
                      Cancel Booking
                    </button>
                  )}
                </div>

                {chatOpen && (
                  <div className="mt-4">
                    <BookingChatBox
                      bookingId={b.id}
                      title={`Chat · ${b.bookingNumber}`}
                    />
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
      <ReviewModal
        target={reviewTarget}
        onClose={() => setReviewTarget(null)}
        onSubmitted={(msg) => {
          setNotice(msg);
          loadBookings();
        }}
      />

    </div>
  );
}

export default function CustomerBookingsPage() {
  return (
    <Suspense
      fallback={
        <div className="flex items-center justify-center py-20 text-sm text-zinc-500">
          Loading bookings...
        </div>
      }
    >
      <CustomerBookingsContent />
    </Suspense>
  );
}
