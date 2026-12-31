"use client";

import { useCallback, useEffect, useState } from "react";
import {
  AlertCircle,
  Briefcase,
  Calendar,
  CheckCircle2,
  KeyRound,
  Loader2,
  Lock,
  MapPin,
  MessageSquare,
  Navigation,
  Phone,
  Play,
} from "lucide-react";
import { AnimatedDropdown } from "@/components/ui/AnimatedDropdown";
import { BookingChatBox } from "@/components/bookings/BookingChatBox";

interface TechJob {
  id: string;
  bookingNumber: string;
  serviceSnapshot: { title: string; pricingType: string; durationMins: number };
  scheduledDate: string;
  scheduledSlot: string;
  status: string;
  offerStatus: string;
  estimatedPayout: number;
  totalJobAmount: number;
  technicianNotes: string;
  customerNotes: string;
  startGate: {
    canStart: boolean;
    reason: string;
    quoteNumber: string | null;
    quoteStatus: string | null;
  };
  business: { name: string; contactPhone: string };
  customer: { name: string; phone: string };
  address: { line1: string; city: string; state: string; pincode: string };
}

const TAB_OPTIONS = [
  { value: "active", label: "Active Assigned Jobs" },
  { value: "offers", label: "Pending Offers" },
  { value: "completed", label: "Completed History" },
  { value: "all", label: "All Jobs" },
];

export default function TechnicianJobsPage() {
  const [tab, setTab] = useState("active");
  const [jobs, setJobs] = useState<TechJob[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [openChatId, setOpenChatId] = useState<string | null>(null);
  const [otpInputs, setOtpInputs] = useState<Record<string, string>>({});
  const [notesInputs, setNotesInputs] = useState<Record<string, string>>({});
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const loadJobs = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const res = await fetch(`/api/v1/technician/jobs?tab=${tab}`, {
        cache: "no-store",
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        setError(json.message || "Failed to load jobs.");
        return;
      }
      setJobs(json.data.jobs);
    } catch {
      setError("Network error while loading jobs.");
    } finally {
      setLoading(false);
    }
  }, [tab]);

  useEffect(() => {
    loadJobs();
  }, [loadJobs]);

  async function runProgress(
    bookingId: string,
    action: "mark_en_route" | "start_job" | "complete_job"
  ) {
    setBusyId(bookingId);
    setError("");
    setNotice("");

    try {
      const res = await fetch(
        `/api/v1/technician/jobs/${bookingId}/progress`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            action,
            otp: otpInputs[bookingId] || "",
            technicianNotes: notesInputs[bookingId] || "",
          }),
        }
      );
      const json = await res.json();
      if (!res.ok || !json.success) {
        setError(json.message || "Could not update job status.");
        return;
      }

      setNotice(json.data.message);
      setOtpInputs((prev) => ({ ...prev, [bookingId]: "" }));
      await loadJobs();
    } catch {
      setError("Network error while updating job.");
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-zinc-950">
            My Jobs & Field Execution
          </h1>
          <p className="mt-1 text-sm text-zinc-500">
            Navigate to sites, verify arrival and sign-off with customer OTPs,
            and communicate directly.
          </p>
        </div>

        <div className="w-56">
          <AnimatedDropdown
            options={TAB_OPTIONS}
            value={tab}
            onChange={setTab}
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
          Loading jobs...
        </div>
      ) : jobs.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-zinc-300 bg-white p-12 text-center">
          <Briefcase className="mx-auto mb-3 h-8 w-8 text-zinc-300" />
          <p className="text-sm font-semibold text-zinc-700">
            No jobs in this view.
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {jobs.map((job) => {
            const isBusy = busyId === job.id;
            const chatOpen = openChatId === job.id;
            const canChat = job.offerStatus === "accepted";
            const otpVal = otpInputs[job.id] || "";
            const notesVal = notesInputs[job.id] || "";
            const startAllowed = job.startGate?.canStart ?? true;

            return (
              <div
                key={job.id}
                className="rounded-2xl border border-zinc-200 bg-white p-5 sm:p-6"
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-xs font-bold text-zinc-500">
                        {job.bookingNumber}
                      </span>
                      <span className="rounded bg-blue-50 px-2 py-0.5 text-[11px] font-semibold uppercase text-blue-700">
                        {job.status.replace(/_/g, " ")}
                      </span>
                      {job.startGate?.quoteNumber && (
                        <span
                          className={`rounded px-2 py-0.5 text-[11px] font-semibold uppercase ${
                            startAllowed
                              ? "bg-emerald-100 text-emerald-700"
                              : "bg-amber-100 text-amber-800"
                          }`}
                        >
                          {job.startGate.quoteNumber}:{" "}
                          {(job.startGate.quoteStatus || "").replace(/_/g, " ")}
                        </span>
                      )}
                      <span className="text-xs text-zinc-400">
                        via {job.business.name}
                      </span>
                    </div>
                    <h3 className="mt-1.5 text-lg font-bold text-zinc-950">
                      {job.serviceSnapshot.title}
                    </h3>
                  </div>

                  <div className="text-right">
                    <p className="text-xs text-zinc-400">Your Payout</p>
                    <p className="text-lg font-extrabold text-emerald-700">
                      ₹{job.estimatedPayout.toLocaleString("en-IN")}
                    </p>
                  </div>
                </div>

                {/* Customer & Location Details */}
                <div className="mt-4 grid gap-3 rounded-xl bg-zinc-50 p-4 text-xs sm:grid-cols-3">
                  <div>
                    <p className="font-semibold text-zinc-500">Customer</p>
                    <p className="mt-1 font-semibold text-zinc-900">
                      {job.customer.name}
                    </p>
                    {job.customer.phone && (
                      <a
                        href={`tel:${job.customer.phone}`}
                        className="mt-1 inline-flex items-center gap-1 font-semibold text-blue-600 hover:underline"
                      >
                        <Phone className="h-3 w-3" />
                        {job.customer.phone}
                      </a>
                    )}
                  </div>

                  <div>
                    <p className="font-semibold text-zinc-500">Scheduled Slot</p>
                    <p className="mt-1 flex items-center gap-1 font-medium text-zinc-900">
                      <Calendar className="h-3.5 w-3.5 text-blue-600" />
                      {job.scheduledDate} · {job.scheduledSlot}
                    </p>
                  </div>

                  <div>
                    <p className="font-semibold text-zinc-500">Location</p>
                    <p className="mt-1 flex items-start gap-1 text-zinc-800">
                      <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-zinc-400" />
                      <span>
                        {job.address.line1}, {job.address.city} (
                        {job.address.pincode})
                      </span>
                    </p>
                  </div>
                </div>

                {job.customerNotes && (
                  <p className="mt-3 text-xs text-zinc-600">
                    <strong className="text-zinc-800">
                      Customer Instructions:
                    </strong>{" "}
                    {job.customerNotes}
                  </p>
                )}

                {/* Execution Controls (Start Gate Aware) */}
                {(job.status === "assigned" || job.status === "en_route") && (
                  <div
                    className={`mt-4 rounded-xl border p-4 ${
                      startAllowed
                        ? "border-blue-200 bg-blue-50/50"
                        : "border-amber-200 bg-amber-50/70"
                    }`}
                  >
                    {!startAllowed ? (
                      <div className="space-y-3">
                        <div className="flex items-start gap-2.5 text-xs text-amber-950">
                          <Lock className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
                          <div>
                            <p className="font-bold">
                              Service Start Locked — Awaiting Quotation Approval
                            </p>
                            <p className="mt-1 leading-relaxed text-amber-800">
                              {job.startGate.reason}
                            </p>
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center gap-2.5">
                          {job.status === "assigned" && (
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() =>
                                runProgress(job.id, "mark_en_route")
                              }
                              className="inline-flex items-center gap-1.5 rounded-lg border border-amber-300 bg-white px-3.5 py-2 text-xs font-semibold text-amber-900 hover:bg-amber-50"
                            >
                              <Navigation className="h-3.5 w-3.5" />
                              Mark En Route (Site Inspection)
                            </button>
                          )}
                          <span className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-200 bg-zinc-100 px-3 py-2 text-xs font-semibold text-zinc-500">
                            <Lock className="h-3.5 w-3.5" />
                            Start OTP unlocks after customer approves quotation
                          </span>
                        </div>
                      </div>
                    ) : (
                      <>
                        <p className="flex items-center gap-1.5 text-xs font-bold text-blue-950">
                          <KeyRound className="h-4 w-4 text-blue-600" />
                          Arrival & Start Job Verification
                        </p>
                        <div className="mt-3 flex flex-wrap items-center gap-2.5">
                          {job.status === "assigned" && (
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() =>
                                runProgress(job.id, "mark_en_route")
                              }
                              className="inline-flex items-center gap-1.5 rounded-lg border border-blue-300 bg-white px-3.5 py-2 text-xs font-semibold text-blue-700 hover:bg-blue-50"
                            >
                              <Navigation className="h-3.5 w-3.5" />
                              Mark En Route
                            </button>
                          )}

                          <input
                            type="text"
                            inputMode="numeric"
                            maxLength={4}
                            value={otpVal}
                            onChange={(e) =>
                              setOtpInputs((prev) => ({
                                ...prev,
                                [job.id]: e.target.value
                                  .replace(/\D/g, "")
                                  .slice(0, 4),
                              }))
                            }
                            placeholder="4-digit Start OTP"
                            className="w-40 rounded-lg border border-zinc-300 bg-white px-3 py-2 text-center font-mono text-sm font-bold tracking-widest focus:border-blue-600 focus:outline-none"
                          />

                          <button
                            type="button"
                            disabled={isBusy || otpVal.length !== 4}
                            onClick={() => runProgress(job.id, "start_job")}
                            className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-60"
                          >
                            {isBusy ? (
                              <Loader2 className="h-3.5 w-3.5 animate-spin" />
                            ) : (
                              <Play className="h-3.5 w-3.5" />
                            )}
                            Verify Start OTP & Begin Work
                          </button>
                        </div>
                      </>
                    )}
                  </div>
                )}

                {job.status === "in_progress" && (
                  <div className="mt-4 space-y-3 rounded-xl border border-emerald-200 bg-emerald-50/50 p-4">
                    <p className="flex items-center gap-1.5 text-xs font-bold text-emerald-950">
                      <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                      Complete Work & Collect Completion OTP
                    </p>
                    <textarea
                      rows={2}
                      value={notesVal}
                      onChange={(e) =>
                        setNotesInputs((prev) => ({
                          ...prev,
                          [job.id]: e.target.value,
                        }))
                      }
                      placeholder="Optional work summary (e.g., cleaned indoor filter & outdoor coil, verified cooling at 16°C)..."
                      className="w-full rounded-lg border border-emerald-200 bg-white px-3 py-2 text-xs focus:border-emerald-500 focus:outline-none"
                    />
                    <div className="flex flex-wrap items-center gap-2.5">
                      <input
                        type="text"
                        inputMode="numeric"
                        maxLength={4}
                        value={otpVal}
                        onChange={(e) =>
                          setOtpInputs((prev) => ({
                            ...prev,
                            [job.id]: e.target.value
                              .replace(/\D/g, "")
                              .slice(0, 4),
                          }))
                        }
                        placeholder="4-digit Complete OTP"
                        className="w-44 rounded-lg border border-zinc-300 bg-white px-3 py-2 text-center font-mono text-sm font-bold tracking-widest focus:border-emerald-600 focus:outline-none"
                      />
                      <button
                        type="button"
                        disabled={isBusy || otpVal.length !== 4}
                        onClick={() => runProgress(job.id, "complete_job")}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-60"
                      >
                        {isBusy ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <CheckCircle2 className="h-3.5 w-3.5" />
                        )}
                        Verify & Complete Job
                      </button>
                    </div>
                  </div>
                )}

                {job.status === "completed" && job.technicianNotes && (
                  <p className="mt-3 text-xs text-zinc-600">
                    <strong className="text-zinc-800">Completion Notes:</strong>{" "}
                    {job.technicianNotes}
                  </p>
                )}

                {/* Chat Toggle */}
                {canChat && (
                  <div className="mt-4 border-t border-zinc-100 pt-4">
                    <button
                      type="button"
                      onClick={() => setOpenChatId(chatOpen ? null : job.id)}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-200 bg-white px-3.5 py-2 text-xs font-semibold text-zinc-700 hover:bg-zinc-50"
                    >
                      <MessageSquare className="h-3.5 w-3.5 text-blue-600" />
                      {chatOpen ? "Hide Customer Chat" : "Chat with Customer"}
                    </button>

                    {chatOpen && (
                      <div className="mt-3">
                        <BookingChatBox
                          bookingId={job.id}
                          title={`Customer Chat · ${job.bookingNumber}`}
                        />
                      </div>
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
