"use client";

import {
  Suspense,
  useCallback,
  useEffect,
  useState,
  type FormEvent,
} from "react";
import Link from "next/link";
import { useParams, useSearchParams } from "next/navigation";
import { AnimatePresence, motion } from "framer-motion";
import {
  AlertCircle,
  ArrowRightLeft,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  FileText,
  IndianRupee,
  Link2,
  Loader2,
  Mail,
  Plus,
  Trash2,
  X,
  XCircle,
} from "lucide-react";
import {
  AnimatedDropdown,
  type DropdownOption,
} from "@/components/ui/AnimatedDropdown";

interface CrmOption {
  id: string;
  name: string;
  email: string;
  companyName: string;
}

interface CatalogServiceOption {
  id: string;
  title: string;
  basePrice: number;
  pricingType: string;
}

interface QuotationRow {
  id: string;
  quoteNumber: string;
  bookingId?: string | null;
  title: string;
  customerSnapshot: { name: string; email: string; phone: string };
  subtotal: number;
  discountAmount: number;
  taxTotal: number;
  grandTotal: number;
  validUntil: string;
  status: string;
  customerFeedback: string;
  createdAt: string;
}

interface InvoiceRow {
  id: string;
  invoiceNumber: string;
  sourceType: string;
  title: string;
  customerSnapshot: { name: string; email: string; phone: string };
  grandTotal: number;
  amountPaid: number;
  balanceDue: number;
  dueDate: string;
  status: string;
  createdAt: string;
}

interface LineItemDraft {
  description: string;
  itemType: "service" | "product" | "labor" | "other";
  quantity: string;
  unitPrice: string;
  taxRate: string;
}

const ITEM_TYPE_OPTIONS: DropdownOption[] = [
  { value: "service", label: "Service" },
  { value: "product", label: "Product / Part" },
  { value: "labor", label: "Labor" },
  { value: "other", label: "Other" },
];

const PAYMENT_METHOD_OPTIONS: DropdownOption[] = [
  { value: "upi", label: "UPI" },
  { value: "bank_transfer", label: "Bank Transfer (NEFT/IMPS)" },
  { value: "cash", label: "Cash" },
  { value: "card", label: "Card" },
  { value: "online", label: "Online Gateway" },
];

function addDaysIso(days: number): string {
  const d = new Date();
  d.setDate(d.getDate() + days);
  return d.toISOString().slice(0, 10);
}

function createBlankLineItem(): LineItemDraft {
  return {
    description: "",
    itemType: "service",
    quantity: "1",
    unitPrice: "0",
    taxRate: "18",
  };
}

function BusinessBillingContent() {
  const params = useParams<{ businessId: string }>();
  const searchParams = useSearchParams();
  const businessId = params.businessId;

  const [activeTab, setActiveTab] = useState<
    "quotations" | "invoices" | "builder"
  >("quotations");
  const [builderMode, setBuilderMode] = useState<"quotation" | "invoice">(
    "quotation"
  );

  const [customers, setCustomers] = useState<CrmOption[]>([]);
  const [catalogServices, setCatalogServices] = useState<CatalogServiceOption[]>(
    []
  );
  const [pickedServiceId, setPickedServiceId] = useState("");
  const [quotations, setQuotations] = useState<QuotationRow[]>([]);
  const [invoices, setInvoices] = useState<InvoiceRow[]>([]);
  const [invoiceSummary, setInvoiceSummary] = useState({
    totalBilled: 0,
    totalCollected: 0,
    totalOutstanding: 0,
  });

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  // Builder Form State
  const [linkedBookingId, setLinkedBookingId] = useState("");
  const [crmCustomerId, setCrmCustomerId] = useState("");
  const [docTitle, setDocTitle] = useState("");
  const [targetDate, setTargetDate] = useState(addDaysIso(7));
  const [discountAmount, setDiscountAmount] = useState("0");
  const [notes, setNotes] = useState("");
  const [terms, setTerms] = useState(
    "50% advance upon approval; balance due upon completion."
  );
  const [sendEmailNow, setSendEmailNow] = useState(true);
  const [lineItems, setLineItems] = useState<LineItemDraft[]>([
    createBlankLineItem(),
  ]);

  // Record Payment Modal State
  const [payModalInvoice, setPayModalInvoice] = useState<InvoiceRow | null>(
    null
  );
  const [payAmount, setPayAmount] = useState("");
  const [payMethod, setPayMethod] = useState("upi");
  const [payReference, setPayReference] = useState("");

  // Pre-fill Builder when navigated from Bookings Dispatch Board
  useEffect(() => {
    const tabParam = searchParams.get("tab");
    const modeParam = searchParams.get("mode");
    const custParam = searchParams.get("customerId");
    const titleParam = searchParams.get("title");
    const bkParam = searchParams.get("bookingId");

    if (tabParam === "builder") setActiveTab("builder");
    if (modeParam === "invoice" || modeParam === "quotation") {
      setBuilderMode(modeParam);
    }
    if (custParam) setCrmCustomerId(custParam);
    if (titleParam) setDocTitle(titleParam);
    if (bkParam) setLinkedBookingId(bkParam);
  }, [searchParams]);

  const loadAll = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const [custRes, svcRes, quoteRes, invRes] = await Promise.all([
        fetch(`/api/v1/business/${businessId}/customers`, { cache: "no-store" }),
        fetch(`/api/v1/business/${businessId}/services`, { cache: "no-store" }),
        fetch(`/api/v1/business/${businessId}/quotations`, {
          cache: "no-store",
        }),
        fetch(`/api/v1/business/${businessId}/invoices`, { cache: "no-store" }),
      ]);
      const [custJson, svcJson, quoteJson, invJson] = await Promise.all([
        custRes.json(),
        svcRes.json(),
        quoteRes.json(),
        invRes.json(),
      ]);

      if (custRes.ok && custJson.success) {
        setCustomers(custJson.data.customers);
      }
      if (svcRes.ok && svcJson.success) {
        setCatalogServices(svcJson.data.services);
      }
      if (quoteRes.ok && quoteJson.success) {
        setQuotations(quoteJson.data.quotations);
      }
      if (invRes.ok && invJson.success) {
        setInvoices(invJson.data.invoices);
        setInvoiceSummary(invJson.data.summary);
      }
    } catch {
      setError("Network error while loading billing data.");
    } finally {
      setLoading(false);
    }
  }, [businessId]);

  useEffect(() => {
    if (businessId) loadAll();
  }, [businessId, loadAll]);

  const customerOptions: DropdownOption[] = customers.map((c) => ({
    value: c.id,
    label: c.name,
    description: c.companyName ? `${c.companyName} · ${c.email}` : c.email,
  }));

  const serviceCatalogOptions: DropdownOption[] = catalogServices.map((s) => ({
    value: s.id,
    label: s.title,
    badge: s.pricingType === "quote" ? "Quote" : `₹${s.basePrice}`,
  }));

  function updateLineItem(
    index: number,
    field: keyof LineItemDraft,
    value: string
  ) {
    setLineItems((prev) =>
      prev.map((row, idx) => (idx === index ? { ...row, [field]: value } : row))
    );
  }

  function addLineItem() {
    setLineItems((prev) => [...prev, createBlankLineItem()]);
  }

  function removeLineItem(index: number) {
    setLineItems((prev) =>
      prev.length <= 1 ? prev : prev.filter((_, idx) => idx !== index)
    );
  }

  function handleInsertCatalogService(svcId: string) {
    const found = catalogServices.find((s) => s.id === svcId);
    if (!found) return;

    setLineItems((prev) => {
      const isSingleBlank = prev.length === 1 && !prev[0].description.trim();
      const nextRow: LineItemDraft = {
        description: found.title,
        itemType: "service",
        quantity: "1",
        unitPrice: String(found.basePrice || 0),
        taxRate: "18",
      };
      return isSingleBlank ? [nextRow] : [...prev, nextRow];
    });
    setPickedServiceId("");
  }

  // Live preview math
  const preview = lineItems.reduce(
    (acc, row) => {
      const qty = Math.max(0, Number(row.quantity) || 0);
      const rate = Math.max(0, Number(row.unitPrice) || 0);
      const taxPct = Math.min(28, Math.max(0, Number(row.taxRate) || 0));
      const base = qty * rate;
      const tax = (base * taxPct) / 100;
      acc.subtotal += base;
      acc.taxTotal += tax;
      return acc;
    },
    { subtotal: 0, taxTotal: 0 }
  );
  const safeDiscount = Math.min(
    Math.max(0, Number(discountAmount) || 0),
    preview.subtotal
  );
  const grandTotalPreview = Math.max(
    0,
    preview.subtotal - safeDiscount + preview.taxTotal
  );

  async function handleCreateDocument(e: FormEvent) {
    e.preventDefault();
    if (!crmCustomerId) {
      setError("Please select a CRM customer first.");
      return;
    }

    setError("");
    setNotice("");
    setSaving(true);

    const cleanItems = lineItems.map((row) => ({
      description: row.description.trim(),
      itemType: row.itemType,
      quantity: Number(row.quantity),
      unitPrice: Number(row.unitPrice),
      taxRate: Number(row.taxRate),
    }));

    try {
      const isQuote = builderMode === "quotation";
      const url = isQuote
        ? `/api/v1/business/${businessId}/quotations`
        : `/api/v1/business/${businessId}/invoices`;

      const payload = isQuote
        ? {
            crmCustomerId,
            bookingId: linkedBookingId || undefined,
            title: docTitle,
            lineItems: cleanItems,
            discountAmount: Number(discountAmount) || 0,
            validUntil: targetDate,
            notes,
            terms,
            sendNow: sendEmailNow,
          }
        : {
            crmCustomerId,
            title: docTitle,
            lineItems: cleanItems,
            discountAmount: Number(discountAmount) || 0,
            dueDate: targetDate,
            notes,
            terms,
            sendEmailNow,
          };

      const res = await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const json = await res.json();

      if (!res.ok || !json.success) {
        setError(json.message || "Could not create document.");
        return;
      }

      setNotice(json.data.message);
      setDocTitle("");
      setLinkedBookingId("");
      setDiscountAmount("0");
      setNotes("");
      setLineItems([createBlankLineItem()]);
      setActiveTab(isQuote ? "quotations" : "invoices");
      await loadAll();
    } catch {
      setError("Network error while creating billing document.");
    } finally {
      setSaving(false);
    }
  }

  async function runQuoteAction(
    quoteId: string,
    action: "send_email" | "convert_to_invoice"
  ) {
    setBusyId(quoteId);
    setError("");
    setNotice("");
    try {
      const res = await fetch(
        `/api/v1/business/${businessId}/quotations/${quoteId}`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ action }),
        }
      );
      const json = await res.json();
      if (!res.ok || !json.success) {
        setError(json.message || "Action failed.");
        return;
      }
      setNotice(json.data.message);
      if (action === "convert_to_invoice") {
        setActiveTab("invoices");
      }
      await loadAll();
    } catch {
      setError("Network error while updating quotation.");
    } finally {
      setBusyId(null);
    }
  }

  async function runInvoiceAction(
    invoiceId: string,
    payload: {
      action: "send_email" | "void" | "record_payment";
      amount?: number;
      method?: string;
      reference?: string;
    }
  ) {
    setBusyId(invoiceId);
    setError("");
    setNotice("");
    try {
      const res = await fetch(
        `/api/v1/business/${businessId}/invoices/${invoiceId}`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        }
      );
      const json = await res.json();
      if (!res.ok || !json.success) {
        setError(json.message || "Invoice action failed.");
        return;
      }
      setNotice(json.data.message);
      setPayModalInvoice(null);
      await loadAll();
    } catch {
      setError("Network error while updating invoice.");
    } finally {
      setBusyId(null);
    }
  }

  async function handleRecordPaymentSubmit(e: FormEvent) {
    e.preventDefault();
    if (!payModalInvoice) return;
    await runInvoiceAction(payModalInvoice.id, {
      action: "record_payment",
      amount: Number(payAmount),
      method: payMethod,
      reference: payReference,
    });
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-zinc-950">
            Quotations & Invoices
          </h1>
          <p className="mt-1 text-sm text-zinc-500">
            Send itemized quotations with PDF attachments, convert approvals
            into tax invoices, and track receivables.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => {
              setBuilderMode("quotation");
              setActiveTab("builder");
            }}
            className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-300 bg-white px-3.5 py-2 text-xs font-semibold text-zinc-800 hover:bg-zinc-50"
          >
            <Plus className="h-4 w-4 text-blue-600" />
            New Quotation
          </button>
          <button
            type="button"
            onClick={() => {
              setBuilderMode("invoice");
              setActiveTab("builder");
            }}
            className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-blue-700"
          >
            <Plus className="h-4 w-4" />
            New Invoice
          </button>
        </div>
      </div>

      {/* Summary KPIs */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-xl border border-zinc-200 bg-white p-4">
          <p className="text-xs font-semibold uppercase tracking-wide text-zinc-500">
            Total Billed
          </p>
          <p className="mt-2 text-2xl font-extrabold text-zinc-950">
            ₹{invoiceSummary.totalBilled.toLocaleString("en-IN")}
          </p>
        </div>
        <div className="rounded-xl border border-zinc-200 bg-white p-4">
          <p className="text-xs font-semibold uppercase tracking-wide text-zinc-500">
            Collected
          </p>
          <p className="mt-2 text-2xl font-extrabold text-emerald-700">
            ₹{invoiceSummary.totalCollected.toLocaleString("en-IN")}
          </p>
        </div>
        <div className="rounded-xl border border-zinc-200 bg-white p-4">
          <p className="text-xs font-semibold uppercase tracking-wide text-zinc-500">
            Outstanding Due
          </p>
          <p className="mt-2 text-2xl font-extrabold text-amber-700">
            ₹{invoiceSummary.totalOutstanding.toLocaleString("en-IN")}
          </p>
        </div>
        <div className="rounded-xl border border-zinc-200 bg-white p-4">
          <p className="text-xs font-semibold uppercase tracking-wide text-zinc-500">
            Total Quotations
          </p>
          <p className="mt-2 text-2xl font-extrabold text-zinc-950">
            {quotations.length}
          </p>
        </div>
      </div>

      {/* Alerts */}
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

      {/* Workspace Tabs */}
      <div className="flex flex-wrap gap-2 border-b border-zinc-200 pb-3">
        {[
          {
            key: "quotations" as const,
            label: `Quotations (${quotations.length})`,
            icon: FileSpreadsheet,
          },
          {
            key: "invoices" as const,
            label: `Invoices (${invoices.length})`,
            icon: FileText,
          },
          {
            key: "builder" as const,
            label:
              builderMode === "quotation"
                ? "Create Quotation"
                : "Create Invoice",
            icon: Plus,
          },
        ].map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.key;
          return (
            <button
              key={tab.key}
              type="button"
              onClick={() => setActiveTab(tab.key)}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold transition-colors ${
                active
                  ? "bg-blue-600 text-white"
                  : "border border-zinc-200 bg-white text-zinc-600 hover:bg-zinc-100 hover:text-zinc-950"
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              {tab.label}
            </button>
          );
        })}
      </div>

      {/* TAB 1: QUOTATIONS LIST */}
      {activeTab === "quotations" && (
        <div className="space-y-4">
          {loading ? (
            <div className="flex items-center justify-center py-16 text-sm text-zinc-500">
              <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              Loading quotations...
            </div>
          ) : quotations.length === 0 ? (
            <div className="rounded-xl border border-dashed border-zinc-300 bg-white p-12 text-center">
              <FileSpreadsheet className="mx-auto mb-3 h-8 w-8 text-zinc-300" />
              <p className="text-sm font-medium text-zinc-700">
                No quotations created yet.
              </p>
            </div>
          ) : (
            quotations.map((q) => {
              const isBusy = busyId === q.id;
              return (
                <div
                  key={q.id}
                  className="rounded-xl border border-zinc-200 bg-white p-5"
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono text-xs font-bold text-zinc-500">
                          {q.quoteNumber}
                        </span>
                        <span
                          className={`rounded px-2 py-0.5 text-[11px] font-semibold uppercase ${
                            q.status === "approved" || q.status === "converted"
                              ? "bg-emerald-100 text-emerald-700"
                              : q.status === "rejected"
                              ? "bg-red-100 text-red-700"
                              : q.status === "revision_requested"
                              ? "bg-amber-100 text-amber-800"
                              : "bg-blue-50 text-blue-700"
                          }`}
                        >
                          {q.status.replace(/_/g, " ")}
                        </span>
                        {q.bookingId && (
                          <span className="inline-flex items-center gap-1 rounded bg-zinc-100 px-2 py-0.5 text-[10px] font-semibold text-zinc-600">
                            <Link2 className="h-3 w-3" />
                            Linked to Booking
                          </span>
                        )}
                      </div>
                      <h3 className="mt-1 text-base font-bold text-zinc-950">
                        {q.title}
                      </h3>
                      <p className="mt-0.5 text-xs text-zinc-500">
                        Client:{" "}
                        <strong className="text-zinc-800">
                          {q.customerSnapshot.name}
                        </strong>{" "}
                        ({q.customerSnapshot.email}) · Valid until{" "}
                        {q.validUntil}
                      </p>
                    </div>

                    <div className="text-right">
                      <p className="text-lg font-extrabold text-zinc-950">
                        ₹{q.grandTotal.toLocaleString("en-IN")}
                      </p>
                      <p className="text-[11px] text-zinc-400">
                        Tax: ₹{q.taxTotal.toLocaleString("en-IN")}
                      </p>
                    </div>
                  </div>

                  {q.customerFeedback && (
                    <div className="mt-3 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900">
                      <strong>Customer Feedback:</strong> {q.customerFeedback}
                    </div>
                  )}

                  <div className="mt-4 flex flex-wrap items-center justify-end gap-2 border-t border-zinc-100 pt-3">
                    <a
                      href={`/api/v1/documents/quotation/${q.id}/pdf`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-200 bg-white px-3 py-1.5 text-xs font-semibold text-zinc-700 hover:bg-zinc-50"
                    >
                      <Download className="h-3.5 w-3.5" />
                      Download PDF
                    </a>
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => runQuoteAction(q.id, "send_email")}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-200 bg-white px-3 py-1.5 text-xs font-semibold text-zinc-700 hover:bg-zinc-50 disabled:opacity-60"
                    >
                      <Mail className="h-3.5 w-3.5" />
                      Email PDF
                    </button>
                    {q.status !== "converted" && (
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() =>
                          runQuoteAction(q.id, "convert_to_invoice")
                        }
                        className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-60"
                      >
                        {isBusy ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <ArrowRightLeft className="h-3.5 w-3.5" />
                        )}
                        Convert to Invoice
                      </button>
                    )}
                  </div>
                </div>
              );
            })
          )}
        </div>
      )}

      {/* TAB 2: INVOICES LIST */}
      {activeTab === "invoices" && (
        <div className="space-y-4">
          {loading ? (
            <div className="flex items-center justify-center py-16 text-sm text-zinc-500">
              <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              Loading invoices...
            </div>
          ) : invoices.length === 0 ? (
            <div className="rounded-xl border border-dashed border-zinc-300 bg-white p-12 text-center">
              <FileText className="mx-auto mb-3 h-8 w-8 text-zinc-300" />
              <p className="text-sm font-medium text-zinc-700">
                No invoices generated yet.
              </p>
            </div>
          ) : (
            invoices.map((inv) => {
              const isBusy = busyId === inv.id;
              return (
                <div
                  key={inv.id}
                  className="rounded-xl border border-zinc-200 bg-white p-5"
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono text-xs font-bold text-zinc-500">
                          {inv.invoiceNumber}
                        </span>
                        <span
                          className={`rounded px-2 py-0.5 text-[11px] font-semibold uppercase ${
                            inv.status === "paid"
                              ? "bg-emerald-100 text-emerald-700"
                              : inv.status === "partial"
                              ? "bg-blue-100 text-blue-700"
                              : inv.status === "void"
                              ? "bg-zinc-200 text-zinc-600"
                              : "bg-amber-100 text-amber-800"
                          }`}
                        >
                          {inv.status}
                        </span>
                        <span className="rounded bg-zinc-100 px-2 py-0.5 text-[10px] font-medium uppercase text-zinc-500">
                          from {inv.sourceType}
                        </span>
                      </div>
                      <h3 className="mt-1 text-base font-bold text-zinc-950">
                        {inv.title}
                      </h3>
                      <p className="mt-0.5 text-xs text-zinc-500">
                        Client:{" "}
                        <strong className="text-zinc-800">
                          {inv.customerSnapshot.name}
                        </strong>{" "}
                        ({inv.customerSnapshot.email}) · Due {inv.dueDate}
                      </p>
                    </div>

                    <div className="text-right">
                      <p className="text-lg font-extrabold text-zinc-950">
                        ₹{inv.grandTotal.toLocaleString("en-IN")}
                      </p>
                      <p className="text-xs text-zinc-500">
                        Paid: ₹{inv.amountPaid.toLocaleString("en-IN")} · Due:{" "}
                        <strong
                          className={
                            inv.balanceDue > 0
                              ? "text-amber-700"
                              : "text-emerald-700"
                          }
                        >
                          ₹{inv.balanceDue.toLocaleString("en-IN")}
                        </strong>
                      </p>
                    </div>
                  </div>

                  <div className="mt-4 flex flex-wrap items-center justify-end gap-2 border-t border-zinc-100 pt-3">
                    <a
                      href={`/api/v1/documents/invoice/${inv.id}/pdf`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-200 bg-white px-3 py-1.5 text-xs font-semibold text-zinc-700 hover:bg-zinc-50"
                    >
                      <Download className="h-3.5 w-3.5" />
                      Download PDF
                    </a>
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() =>
                        runInvoiceAction(inv.id, { action: "send_email" })
                      }
                      className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-200 bg-white px-3 py-1.5 text-xs font-semibold text-zinc-700 hover:bg-zinc-50 disabled:opacity-60"
                    >
                      <Mail className="h-3.5 w-3.5" />
                      Email PDF
                    </button>
                    {inv.status !== "paid" && inv.status !== "void" && (
                      <>
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => {
                            setPayModalInvoice(inv);
                            setPayAmount(String(inv.balanceDue));
                            setPayReference("");
                          }}
                          className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700"
                        >
                          <IndianRupee className="h-3.5 w-3.5" />
                          Record Payment
                        </button>
                        {inv.amountPaid === 0 && (
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() =>
                              runInvoiceAction(inv.id, { action: "void" })
                            }
                            className="inline-flex items-center gap-1 rounded-lg border border-red-200 px-3 py-1.5 text-xs font-semibold text-red-600 hover:bg-red-50"
                          >
                            <XCircle className="h-3.5 w-3.5" />
                            Void
                          </button>
                        )}
                      </>
                    )}
                  </div>
                </div>
              );
            })
          )}
        </div>
      )}

      {/* TAB 3: DYNAMIC QUOTATION / INVOICE BUILDER */}
      {activeTab === "builder" && (
        <form
          onSubmit={handleCreateDocument}
          className="space-y-6 rounded-xl border border-zinc-200 bg-white p-5 sm:p-6"
        >
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-zinc-100 pb-4">
            <div className="flex flex-wrap items-center gap-2.5">
              <h2 className="text-base font-bold text-zinc-950">
                {builderMode === "quotation"
                  ? "Itemized Quotation Builder"
                  : "Tax Invoice Builder"}
              </h2>
              {builderMode === "quotation" && linkedBookingId && (
                <span className="inline-flex items-center gap-1.5 rounded-full border border-blue-200 bg-blue-50 px-2.5 py-0.5 text-[11px] font-semibold text-blue-700">
                  <Link2 className="h-3 w-3" />
                  Linked to Booking
                  <button
                    type="button"
                    onClick={() => setLinkedBookingId("")}
                    className="ml-0.5 rounded-full p-0.5 hover:bg-blue-100"
                    aria-label="Unlink booking"
                  >
                    <X className="h-3 w-3" />
                  </button>
                </span>
              )}
            </div>

            <div className="inline-flex rounded-lg bg-zinc-100 p-1">
              <button
                type="button"
                onClick={() => setBuilderMode("quotation")}
                className={`rounded-md px-3 py-1.5 text-xs font-semibold ${
                  builderMode === "quotation"
                    ? "bg-white text-zinc-950 shadow-xs"
                    : "text-zinc-600"
                }`}
              >
                Quotation
              </button>
              <button
                type="button"
                onClick={() => setBuilderMode("invoice")}
                className={`rounded-md px-3 py-1.5 text-xs font-semibold ${
                  builderMode === "invoice"
                    ? "bg-white text-zinc-950 shadow-xs"
                    : "text-zinc-600"
                }`}
              >
                Invoice
              </button>
            </div>
          </div>

          {customers.length === 0 && (
            <div className="rounded-xl border border-amber-200 bg-amber-50 p-3.5 text-xs text-amber-900">
              No CRM customers yet.{" "}
              <Link
                href={`/business/${businessId}/customers`}
                className="font-bold underline"
              >
                Add a customer in your CRM first →
              </Link>
            </div>
          )}

          <div className="grid gap-4 sm:grid-cols-3">
            <AnimatedDropdown
              label="Select Customer *"
              placeholder="Choose CRM client"
              options={customerOptions}
              value={crmCustomerId}
              onChange={setCrmCustomerId}
            />

            <div>
              <label className="mb-1.5 block text-sm font-medium text-zinc-800">
                Project / Subject Title *
              </label>
              <input
                type="text"
                required
                value={docTitle}
                onChange={(e) => setDocTitle(e.target.value)}
                placeholder="e.g., 3BHK Interior Painting & Putty"
                className="w-full rounded-lg border border-zinc-300 px-3.5 py-2.5 text-sm focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
              />
            </div>

            <div>
              <label className="mb-1.5 block text-sm font-medium text-zinc-800">
                {builderMode === "quotation" ? "Valid Until *" : "Due Date *"}
              </label>
              <input
                type="date"
                required
                value={targetDate}
                onChange={(e) => setTargetDate(e.target.value)}
                className="w-full rounded-lg border border-zinc-300 px-3.5 py-2.5 text-sm focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
              />
            </div>
          </div>

          {/* Line Items Editor */}
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-xs font-bold uppercase tracking-wide text-zinc-500">
                Line Items
              </h3>
              <div className="flex flex-wrap items-center gap-2">
                {serviceCatalogOptions.length > 0 && (
                  <div className="w-64">
                    <AnimatedDropdown
                      placeholder="+ Insert from Services Catalog"
                      options={serviceCatalogOptions}
                      value={pickedServiceId}
                      onChange={handleInsertCatalogService}
                    />
                  </div>
                )}
                <button
                  type="button"
                  onClick={addLineItem}
                  className="inline-flex items-center gap-1 rounded-lg border border-blue-200 bg-blue-50 px-3 py-2.5 text-xs font-semibold text-blue-700 hover:bg-blue-100"
                >
                  <Plus className="h-3.5 w-3.5" />
                  Add Line Item
                </button>
              </div>
            </div>

            <div className="space-y-3">
              {lineItems.map((row, idx) => (
                <div
                  key={idx}
                  className="grid items-end gap-3 rounded-xl border border-zinc-200 bg-zinc-50 p-3.5 sm:grid-cols-12"
                >
                  <div className="sm:col-span-4">
                    <label className="mb-1 block text-[11px] font-semibold text-zinc-600">
                      Description *
                    </label>
                    <input
                      type="text"
                      required
                      value={row.description}
                      onChange={(e) =>
                        updateLineItem(idx, "description", e.target.value)
                      }
                      placeholder="e.g., R32 AC Gas Refill (1.5 Ton)"
                      className="w-full rounded-lg border border-zinc-300 bg-white px-3 py-2.5 text-sm focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                    />
                  </div>

                  <div className="sm:col-span-2">
                    <label className="mb-1 block text-[11px] font-semibold text-zinc-600">
                      Type
                    </label>
                    <AnimatedDropdown
                      options={ITEM_TYPE_OPTIONS}
                      value={row.itemType}
                      onChange={(val) => updateLineItem(idx, "itemType", val)}
                    />
                  </div>

                  <div className="sm:col-span-1">
                    <label className="mb-1 block text-[11px] font-semibold text-zinc-600">
                      Qty
                    </label>
                    <input
                      type="number"
                      step="any"
                      min="0.01"
                      required
                      value={row.quantity}
                      onWheel={(e) => e.currentTarget.blur()}
                      onChange={(e) =>
                        updateLineItem(idx, "quantity", e.target.value)
                      }
                      className="w-full rounded-lg border border-zinc-300 bg-white px-2.5 py-2.5 text-sm focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                    />
                  </div>

                  <div className="sm:col-span-2">
                    <label className="mb-1 block text-[11px] font-semibold text-zinc-600">
                      Rate (₹)
                    </label>
                    <input
                      type="number"
                      min="0"
                      step="any"
                      required
                      value={row.unitPrice}
                      onWheel={(e) => e.currentTarget.blur()}
                      onChange={(e) =>
                        updateLineItem(idx, "unitPrice", e.target.value)
                      }
                      className="w-full rounded-lg border border-zinc-300 bg-white px-2.5 py-2.5 text-sm focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                    />
                  </div>

                  <div className="sm:col-span-2">
                    <label className="mb-1 block text-[11px] font-semibold text-zinc-600">
                      GST (%)
                    </label>
                    <input
                      type="number"
                      min="0"
                      max="28"
                      step="any"
                      value={row.taxRate}
                      onWheel={(e) => e.currentTarget.blur()}
                      onChange={(e) =>
                        updateLineItem(idx, "taxRate", e.target.value)
                      }
                      className="w-full rounded-lg border border-zinc-300 bg-white px-2.5 py-2.5 text-sm focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                    />
                  </div>

                  <div className="flex items-end justify-end sm:col-span-1">
                    <button
                      type="button"
                      disabled={lineItems.length <= 1}
                      onClick={() => removeLineItem(idx)}
                      className="rounded-lg border border-red-200 bg-white p-2.5 text-red-600 hover:bg-red-50 disabled:opacity-40"
                      aria-label="Remove item"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Discount, Notes & Live Summary */}
          <div className="grid gap-6 border-t border-zinc-100 pt-5 lg:grid-cols-2">
            <div className="space-y-3">
              <div>
                <label className="mb-1 block text-xs font-semibold text-zinc-700">
                  Discount Amount (₹)
                </label>
                <input
                  type="number"
                  min="0"
                  step="any"
                  value={discountAmount}
                  onWheel={(e) => e.currentTarget.blur()}
                  onChange={(e) => setDiscountAmount(e.target.value)}
                  className="w-44 rounded-lg border border-zinc-300 px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-zinc-700">
                  Notes (Optional)
                </label>
                <textarea
                  rows={2}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Material warranty details or site schedule..."
                  className="w-full rounded-lg border border-zinc-300 px-3 py-2 text-xs focus:border-blue-600 focus:outline-none"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-zinc-700">
                  Terms & Conditions
                </label>
                <textarea
                  rows={2}
                  value={terms}
                  onChange={(e) => setTerms(e.target.value)}
                  className="w-full rounded-lg border border-zinc-300 px-3 py-2 text-xs focus:border-blue-600 focus:outline-none"
                />
              </div>
              <label className="flex items-center gap-2 text-xs font-medium text-zinc-700">
                <input
                  type="checkbox"
                  checked={sendEmailNow}
                  onChange={(e) => setSendEmailNow(e.target.checked)}
                  className="h-4 w-4 rounded border-zinc-300 text-blue-600 focus:ring-blue-600"
                />
                Email PDF immediately to customer upon creation
              </label>
            </div>

            <div className="flex flex-col justify-between rounded-xl border border-zinc-200 bg-zinc-50 p-5">
              <div className="space-y-2 text-sm">
                <div className="flex justify-between text-zinc-600">
                  <span>Subtotal</span>
                  <span>
                    ₹
                    {preview.subtotal.toLocaleString("en-IN", {
                      minimumFractionDigits: 2,
                      maximumFractionDigits: 2,
                    })}
                  </span>
                </div>
                {safeDiscount > 0 && (
                  <div className="flex justify-between text-emerald-700">
                    <span>Discount</span>
                    <span>
                      -₹
                      {safeDiscount.toLocaleString("en-IN", {
                        minimumFractionDigits: 2,
                        maximumFractionDigits: 2,
                      })}
                    </span>
                  </div>
                )}
                <div className="flex justify-between text-zinc-600">
                  <span>Total Tax (GST)</span>
                  <span>
                    ₹
                    {preview.taxTotal.toLocaleString("en-IN", {
                      minimumFractionDigits: 2,
                      maximumFractionDigits: 2,
                    })}
                  </span>
                </div>
                <div className="flex justify-between border-t border-zinc-200 pt-3 text-base font-extrabold text-zinc-950">
                  <span>Grand Total</span>
                  <span>
                    ₹
                    {grandTotalPreview.toLocaleString("en-IN", {
                      minimumFractionDigits: 2,
                      maximumFractionDigits: 2,
                    })}
                  </span>
                </div>
              </div>

              <button
                type="submit"
                disabled={saving || customers.length === 0}
                className="mt-6 flex w-full items-center justify-center gap-2 rounded-lg bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-60"
              >
                {saving && <Loader2 className="h-4 w-4 animate-spin" />}
                {builderMode === "quotation"
                  ? sendEmailNow
                    ? "Create & Email Quotation PDF"
                    : "Save Draft Quotation"
                  : sendEmailNow
                  ? "Generate & Email Invoice PDF"
                  : "Generate Invoice"}
              </button>
            </div>
          </div>
        </form>
      )}

      {/* Record Payment Modal */}
      <AnimatePresence>
        {payModalInvoice && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setPayModalInvoice(null)}
              className="fixed inset-0 bg-zinc-950/50"
            />
            <motion.div
              initial={{ opacity: 0, scale: 0.96, y: 10 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.96, y: 10 }}
              className="relative z-10 w-full max-w-md rounded-2xl border border-zinc-200 bg-white p-6 shadow-xl"
            >
              <div className="flex items-start justify-between border-b border-zinc-100 pb-3">
                <div>
                  <h3 className="text-base font-bold text-zinc-950">
                    Record Payment · {payModalInvoice.invoiceNumber}
                  </h3>
                  <p className="text-xs text-zinc-500">
                    Balance Due: ₹
                    {payModalInvoice.balanceDue.toLocaleString("en-IN")}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setPayModalInvoice(null)}
                  className="rounded-lg p-1 text-zinc-400 hover:bg-zinc-100"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <form
                onSubmit={handleRecordPaymentSubmit}
                className="mt-4 space-y-4"
              >
                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-zinc-700">
                    Amount Received (₹) *
                  </label>
                  <input
                    type="number"
                    step="any"
                    min="0.01"
                    max={payModalInvoice.balanceDue}
                    required
                    value={payAmount}
                    onWheel={(e) => e.currentTarget.blur()}
                    onChange={(e) => setPayAmount(e.target.value)}
                    className="w-full rounded-lg border border-zinc-300 px-3.5 py-2.5 text-sm font-semibold focus:border-blue-600 focus:outline-none"
                  />
                </div>

                <AnimatedDropdown
                  label="Payment Method"
                  options={PAYMENT_METHOD_OPTIONS}
                  value={payMethod}
                  onChange={setPayMethod}
                />

                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-zinc-700">
                    Transaction Reference / UTR (Optional)
                  </label>
                  <input
                    type="text"
                    value={payReference}
                    onChange={(e) => setPayReference(e.target.value)}
                    placeholder="e.g., UPI/4239019823"
                    className="w-full rounded-lg border border-zinc-300 px-3.5 py-2.5 text-sm focus:border-blue-600 focus:outline-none"
                  />
                </div>

                <div className="flex justify-end gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setPayModalInvoice(null)}
                    className="rounded-lg border border-zinc-200 px-4 py-2 text-xs font-semibold text-zinc-700"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={busyId === payModalInvoice.id}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-60"
                  >
                    {busyId === payModalInvoice.id && (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    )}
                    Confirm Payment
                  </button>
                </div>
              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}

export default function BusinessBillingPage() {
  return (
    <Suspense
      fallback={
        <div className="flex items-center justify-center py-20 text-sm text-zinc-500">
          <Loader2 className="mr-2 h-4 w-4 animate-spin" />
          Loading billing workspace...
        </div>
      }
    >
      <BusinessBillingContent />
    </Suspense>
  );
}
