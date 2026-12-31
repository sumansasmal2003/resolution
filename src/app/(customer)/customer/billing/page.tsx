"use client";

import { useCallback, useEffect, useState } from "react";
import {
  AlertCircle,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  FileText,
  Loader2,
  MessageSquare,
  XCircle,
} from "lucide-react";

interface CustomerQuote {
  id: string;
  quoteNumber: string;
  title: string;
  businessName: string;
  businessPhone: string;
  lineItems: Array<{
    description: string;
    quantity: number;
    unitPrice: number;
    taxRate: number;
    lineTotal: number;
  }>;
  subtotal: number;
  discountAmount: number;
  taxTotal: number;
  grandTotal: number;
  validUntil: string;
  status: string;
  customerFeedback: string;
}

interface CustomerInvoice {
  id: string;
  invoiceNumber: string;
  title: string;
  businessName: string;
  grandTotal: number;
  amountPaid: number;
  balanceDue: number;
  dueDate: string;
  status: string;
}

export default function CustomerBillingPage() {
  const [quotations, setQuotations] = useState<CustomerQuote[]>([]);
  const [invoices, setInvoices] = useState<CustomerInvoice[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [feedbackTarget, setFeedbackTarget] = useState<{
    quoteId: string;
    decision: "rejected" | "revision_requested";
  } | null>(null);
  const [feedbackText, setFeedbackText] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const loadBilling = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const res = await fetch("/api/v1/customer/billing");
      const json = await res.json();
      if (!res.ok || !json.success) {
        setError(json.message || "Failed to load billing records.");
        return;
      }
      setQuotations(json.data.quotations);
      setInvoices(json.data.invoices);
    } catch {
      setError("Network error while loading billing.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadBilling();
  }, [loadBilling]);

  async function respondToQuote(
    quoteId: string,
    decision: "approved" | "rejected" | "revision_requested",
    feedback = ""
  ) {
    setBusyId(quoteId);
    setError("");
    setNotice("");
    try {
      const res = await fetch(`/api/v1/customer/quotations/${quoteId}/respond`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ decision, feedback }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        setError(json.message || "Could not submit response.");
        return;
      }
      setNotice(json.data.message);
      setFeedbackTarget(null);
      setFeedbackText("");
      await loadBilling();
    } finally {
      setBusyId(null);
    }
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center py-20 text-sm text-zinc-500">
        <Loader2 className="mr-2 h-4 w-4 animate-spin" />
        Loading your quotations and invoices...
      </div>
    );
  }

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-zinc-950">
          Quotations & Invoices
        </h1>
        <p className="mt-1 text-sm text-zinc-500">
          Review itemized quotes from service providers, approve pricing, and download official PDF invoices.
        </p>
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

      {/* Quotations Section */}
      <section className="space-y-4">
        <h2 className="flex items-center gap-2 text-base font-bold text-zinc-950">
          <FileSpreadsheet className="h-4 w-4 text-blue-600" />
          Quotations ({quotations.length})
        </h2>

        {quotations.length === 0 ? (
          <div className="rounded-xl border border-dashed border-zinc-300 bg-white p-8 text-center text-sm text-zinc-500">
            No quotations received yet.
          </div>
        ) : (
          quotations.map((q) => {
            const isBusy = busyId === q.id;
            const canRespond =
              q.status === "sent" || q.status === "revision_requested";
            const isFeedbackOpen = feedbackTarget?.quoteId === q.id;

            return (
              <div
                key={q.id}
                className="rounded-2xl border border-zinc-200 bg-white p-5"
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-xs font-bold text-zinc-500">
                        {q.quoteNumber}
                      </span>
                      <span className="rounded bg-blue-50 px-2 py-0.5 text-[11px] font-semibold uppercase text-blue-700">
                        {q.status.replace(/_/g, " ")}
                      </span>
                    </div>
                    <h3 className="mt-1 text-base font-bold text-zinc-950">
                      {q.title}
                    </h3>
                    <p className="mt-0.5 text-xs text-zinc-500">
                      From <strong className="text-zinc-800">{q.businessName}</strong> · Valid until {q.validUntil}
                    </p>
                  </div>

                  <p className="text-lg font-extrabold text-zinc-950">
                    ₹{q.grandTotal.toLocaleString("en-IN")}
                  </p>
                </div>

                {/* Compact Itemized Breakdown */}
                <div className="mt-4 overflow-x-auto rounded-lg border border-zinc-100 bg-zinc-50">
                  <table className="w-full text-left text-xs">
                    <thead className="border-b border-zinc-200 text-[11px] uppercase text-zinc-500">
                      <tr>
                        <th className="px-3 py-2">Item</th>
                        <th className="px-3 py-2 text-right">Qty</th>
                        <th className="px-3 py-2 text-right">Rate</th>
                        <th className="px-3 py-2 text-right">Tax</th>
                        <th className="px-3 py-2 text-right">Total</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-zinc-100">
                      {q.lineItems.map((item, idx) => (
                        <tr key={idx}>
                          <td className="px-3 py-2 font-medium text-zinc-900">
                            {item.description}
                          </td>
                          <td className="px-3 py-2 text-right text-zinc-600">
                            {item.quantity}
                          </td>
                          <td className="px-3 py-2 text-right text-zinc-600">
                            ₹{item.unitPrice.toLocaleString("en-IN")}
                          </td>
                          <td className="px-3 py-2 text-right text-zinc-500">
                            {item.taxRate}%
                          </td>
                          <td className="px-3 py-2 text-right font-semibold text-zinc-900">
                            ₹{item.lineTotal.toLocaleString("en-IN")}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                {isFeedbackOpen && feedbackTarget && (
                  <div className="mt-4 rounded-xl border border-amber-200 bg-amber-50/70 p-3.5">
                    <label className="mb-1.5 block text-xs font-semibold text-amber-950">
                      {feedbackTarget.decision === "revision_requested"
                        ? "What would you like revised?"
                        : "Reason for declining"}
                    </label>
                    <input
                      type="text"
                      value={feedbackText}
                      onChange={(e) => setFeedbackText(e.target.value)}
                      placeholder="Write a brief note to the business..."
                      className="w-full rounded-lg border border-amber-200 bg-white px-3 py-2 text-xs focus:outline-none"
                    />
                    <div className="mt-2.5 flex justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          setFeedbackTarget(null);
                          setFeedbackText("");
                        }}
                        className="rounded-lg border border-zinc-200 bg-white px-3 py-1.5 text-xs font-semibold text-zinc-700"
                      >
                        Cancel
                      </button>
                      <button
                        type="button"
                        disabled={isBusy || feedbackText.trim().length < 3}
                        onClick={() =>
                          respondToQuote(
                            q.id,
                            feedbackTarget.decision,
                            feedbackText
                          )
                        }
                        className="rounded-lg bg-amber-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-amber-700 disabled:opacity-60"
                      >
                        Submit Feedback
                      </button>
                    </div>
                  </div>
                )}

                <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-zinc-100 pt-3">
                  <a
                    href={`/api/v1/documents/quotation/${q.id}/pdf`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-200 bg-white px-3 py-1.5 text-xs font-semibold text-zinc-700 hover:bg-zinc-50"
                  >
                    <Download className="h-3.5 w-3.5" />
                    Download PDF
                  </a>

                  {canRespond && !isFeedbackOpen && (
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => {
                          setFeedbackTarget({
                            quoteId: q.id,
                            decision: "rejected",
                          });
                          setFeedbackText("");
                        }}
                        className="inline-flex items-center gap-1 rounded-lg border border-red-200 px-3 py-1.5 text-xs font-semibold text-red-600 hover:bg-red-50"
                      >
                        <XCircle className="h-3.5 w-3.5" />
                        Decline
                      </button>
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => {
                          setFeedbackTarget({
                            quoteId: q.id,
                            decision: "revision_requested",
                          });
                          setFeedbackText("");
                        }}
                        className="inline-flex items-center gap-1 rounded-lg border border-amber-200 bg-amber-50 px-3 py-1.5 text-xs font-semibold text-amber-800 hover:bg-amber-100"
                      >
                        <MessageSquare className="h-3.5 w-3.5" />
                        Request Revision
                      </button>
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => respondToQuote(q.id, "approved")}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-4 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-60"
                      >
                        {isBusy ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <CheckCircle2 className="h-3.5 w-3.5" />
                        )}
                        Approve Quotation
                      </button>
                    </div>
                  )}
                </div>
              </div>
            );
          })
        )}
      </section>

      {/* Invoices Section */}
      <section className="space-y-4">
        <h2 className="flex items-center gap-2 text-base font-bold text-zinc-950">
          <FileText className="h-4 w-4 text-blue-600" />
          Invoices ({invoices.length})
        </h2>

        {invoices.length === 0 ? (
          <div className="rounded-xl border border-dashed border-zinc-300 bg-white p-8 text-center text-sm text-zinc-500">
            No invoices issued yet.
          </div>
        ) : (
          <div className="grid gap-4 md:grid-cols-2">
            {invoices.map((inv) => (
              <div
                key={inv.id}
                className="flex flex-col justify-between rounded-2xl border border-zinc-200 bg-white p-5"
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-xs font-bold text-zinc-500">
                      {inv.invoiceNumber}
                    </span>
                    <span
                      className={`rounded px-2 py-0.5 text-[11px] font-semibold uppercase ${
                        inv.status === "paid"
                          ? "bg-emerald-100 text-emerald-700"
                          : inv.status === "partial"
                          ? "bg-blue-100 text-blue-700"
                          : "bg-amber-100 text-amber-800"
                      }`}
                    >
                      {inv.status}
                    </span>
                  </div>
                  <h3 className="mt-1.5 text-base font-bold text-zinc-950">
                    {inv.title}
                  </h3>
                  <p className="mt-0.5 text-xs text-zinc-500">
                    {inv.businessName} · Due {inv.dueDate}
                  </p>
                </div>

                <div className="mt-4 flex items-center justify-between border-t border-zinc-100 pt-3">
                  <div>
                    <p className="text-base font-extrabold text-zinc-950">
                      ₹{inv.grandTotal.toLocaleString("en-IN")}
                    </p>
                    <p className="text-[11px] text-zinc-500">
                      Balance Due: ₹{inv.balanceDue.toLocaleString("en-IN")}
                    </p>
                  </div>
                  <a
                    href={`/api/v1/documents/invoice/${inv.id}/pdf`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-blue-700"
                  >
                    <Download className="h-3.5 w-3.5" />
                    Download PDF
                  </a>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
