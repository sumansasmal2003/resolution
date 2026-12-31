"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import {
  AlertCircle,
  Building2,
  CheckCircle2,
  FileText,
  Loader2,
  Mail,
  MapPin,
  Phone,
  Search,
  UserPlus,
  Users,
} from "lucide-react";

interface CrmCustomer {
  id: string;
  name: string;
  email: string;
  phone: string;
  companyName: string;
  gstNumber: string;
  address: {
    line1: string;
    city: string;
    state: string;
    pincode: string;
  };
  source: "marketplace" | "manual";
  tags: string[];
  notes: string;
  totalBilled: number;
  outstanding: number;
  invoiceCount: number;
  createdAt: string;
}

export default function BusinessCustomersPage() {
  const params = useParams<{ businessId: string }>();
  const businessId = params.businessId;

  const [customers, setCustomers] = useState<CrmCustomer[]>([]);
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  // Add Customer Form State
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [companyName, setCompanyName] = useState("");
  const [gstNumber, setGstNumber] = useState("");
  const [line1, setLine1] = useState("");
  const [city, setCity] = useState("");
  const [stateName, setStateName] = useState("");
  const [pincode, setPincode] = useState("");
  const [tagsInput, setTagsInput] = useState("");
  const [notes, setNotes] = useState("");

  const loadCustomers = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const res = await fetch(`/api/v1/business/${businessId}/customers`);
      const json = await res.json();
      if (!res.ok || !json.success) {
        setError(json.message || "Failed to load CRM customers.");
        return;
      }
      setCustomers(json.data.customers);
    } catch {
      setError("Network error while loading customers.");
    } finally {
      setLoading(false);
    }
  }, [businessId]);

  useEffect(() => {
    if (businessId) loadCustomers();
  }, [businessId, loadCustomers]);

  async function handleAddCustomer(e: FormEvent) {
    e.preventDefault();
    setError("");
    setNotice("");
    setSaving(true);

    const tags = tagsInput
      .split(",")
      .map((t) => t.trim())
      .filter(Boolean);

    try {
      const res = await fetch(`/api/v1/business/${businessId}/customers`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name,
          email,
          phone,
          companyName,
          gstNumber,
          address: { line1, city, state: stateName, pincode },
          tags,
          notes,
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        setError(json.message || "Could not add customer.");
        return;
      }

      setNotice(`Added "${json.data.customer.name}" to your CRM.`);
      setName("");
      setEmail("");
      setPhone("");
      setCompanyName("");
      setGstNumber("");
      setLine1("");
      setCity("");
      setStateName("");
      setPincode("");
      setTagsInput("");
      setNotes("");
      await loadCustomers();
    } catch {
      setError("Network error while adding customer.");
    } finally {
      setSaving(false);
    }
  }

  const filtered = customers.filter((c) => {
    if (!search.trim()) return true;
    const q = search.toLowerCase();
    return (
      c.name.toLowerCase().includes(q) ||
      c.email.toLowerCase().includes(q) ||
      c.phone.toLowerCase().includes(q) ||
      c.companyName.toLowerCase().includes(q)
    );
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-zinc-950">
            Customer Directory (CRM)
          </h1>
          <p className="mt-1 text-sm text-zinc-500">
            Automatically syncs marketplace clients and lets you track offline walk-in customers, GST info, and billing balances.
          </p>
        </div>

        <Link
          href={`/business/${businessId}/billing`}
          className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700"
        >
          <FileText className="h-4 w-4" />
          Go to Quotations & Invoices
        </Link>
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

      {/* Add Manual / Walk-in Customer Form */}
      <form
        onSubmit={handleAddCustomer}
        className="rounded-xl border border-zinc-200 bg-white p-5 sm:p-6"
      >
        <h2 className="mb-4 flex items-center gap-2 text-base font-bold text-zinc-950">
          <UserPlus className="h-4 w-4 text-blue-600" />
          Add Walk-in / Commercial Client
        </h2>

        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <label className="mb-1.5 block text-xs font-semibold text-zinc-700">
              Customer Name *
            </label>
            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Anirban Roy"
              className="w-full rounded-lg border border-zinc-300 px-3 py-2 text-sm focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
            />
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-semibold text-zinc-700">
              Email Address *
            </label>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="client@example.com"
              className="w-full rounded-lg border border-zinc-300 px-3 py-2 text-sm focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
            />
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-semibold text-zinc-700">
              Phone Number
            </label>
            <input
              type="tel"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="+91 98765 43210"
              className="w-full rounded-lg border border-zinc-300 px-3 py-2 text-sm focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
            />
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-semibold text-zinc-700">
              Company Name (Optional)
            </label>
            <input
              type="text"
              value={companyName}
              onChange={(e) => setCompanyName(e.target.value)}
              placeholder="Roy Commercial Complex"
              className="w-full rounded-lg border border-zinc-300 px-3 py-2 text-sm focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
            />
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-semibold text-zinc-700">
              Customer GSTIN (Optional)
            </label>
            <input
              type="text"
              value={gstNumber}
              onChange={(e) => setGstNumber(e.target.value)}
              placeholder="19ABCDE1234F1Z5"
              className="w-full rounded-lg border border-zinc-300 px-3 py-2 font-mono text-sm uppercase focus:border-blue-600 focus:outline-none"
            />
          </div>

          <div className="sm:col-span-2 lg:col-span-2">
            <label className="mb-1.5 block text-xs font-semibold text-zinc-700">
              Street Address
            </label>
            <input
              type="text"
              value={line1}
              onChange={(e) => setLine1(e.target.value)}
              placeholder="Flat 4B, Lake View Residency"
              className="w-full rounded-lg border border-zinc-300 px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
            />
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-semibold text-zinc-700">
              City / Pincode
            </label>
            <div className="grid grid-cols-2 gap-2">
              <input
                type="text"
                value={city}
                onChange={(e) => setCity(e.target.value)}
                placeholder="City"
                className="w-full rounded-lg border border-zinc-300 px-2.5 py-2 text-sm focus:border-blue-600 focus:outline-none"
              />
              <input
                type="text"
                value={pincode}
                onChange={(e) => setPincode(e.target.value)}
                placeholder="PIN"
                className="w-full rounded-lg border border-zinc-300 px-2.5 py-2 font-mono text-sm focus:border-blue-600 focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-semibold text-zinc-700">
              State
            </label>
            <input
              type="text"
              value={stateName}
              onChange={(e) => setStateName(e.target.value)}
              placeholder="West Bengal"
              className="w-full rounded-lg border border-zinc-300 px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
            />
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-semibold text-zinc-700">
              Tags (comma separated)
            </label>
            <input
              type="text"
              value={tagsInput}
              onChange={(e) => setTagsInput(e.target.value)}
              placeholder="AMC, Commercial, VIP"
              className="w-full rounded-lg border border-zinc-300 px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
            />
          </div>

          <div className="sm:col-span-2">
            <label className="mb-1.5 block text-xs font-semibold text-zinc-700">
              Internal Notes
            </label>
            <input
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="e.g., 4 Split ACs under annual maintenance, prefers weekend mornings"
              className="w-full rounded-lg border border-zinc-300 px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
            />
          </div>
        </div>

        <div className="mt-4 flex justify-end">
          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-60"
          >
            {saving && <Loader2 className="h-4 w-4 animate-spin" />}
            Save Customer to CRM
          </button>
        </div>
      </form>

      {/* Search & Customer Directory */}
      <div className="rounded-xl border border-zinc-200 bg-white">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-zinc-200 px-5 py-4">
          <h2 className="text-sm font-bold text-zinc-950">
            All Customers ({filtered.length})
          </h2>
          <div className="relative w-full sm:w-72">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search name, email, phone..."
              className="w-full rounded-lg border border-zinc-200 bg-zinc-50 py-2 pl-9 pr-3 text-xs focus:border-blue-600 focus:bg-white focus:outline-none"
            />
          </div>
        </div>

        {loading ? (
          <div className="flex items-center justify-center py-14 text-sm text-zinc-500">
            <Loader2 className="mr-2 h-4 w-4 animate-spin" />
            Syncing customer directory...
          </div>
        ) : filtered.length === 0 ? (
          <div className="p-12 text-center">
            <Users className="mx-auto mb-3 h-8 w-8 text-zinc-300" />
            <p className="text-sm font-medium text-zinc-700">
              No customers found.
            </p>
            <p className="mt-1 text-xs text-zinc-500">
              Add your first customer above or wait for marketplace bookings to sync automatically.
            </p>
          </div>
        ) : (
          <div className="divide-y divide-zinc-100">
            {filtered.map((cust) => (
              <div
                key={cust.id}
                className="flex flex-col gap-3 px-5 py-4 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-semibold text-zinc-950">
                      {cust.name}
                    </span>
                    <span
                      className={`rounded px-2 py-0.5 text-[10px] font-semibold uppercase ${
                        cust.source === "marketplace"
                          ? "bg-blue-50 text-blue-700"
                          : "bg-zinc-100 text-zinc-700"
                      }`}
                    >
                      {cust.source}
                    </span>
                    {cust.companyName && (
                      <span className="inline-flex items-center gap-1 text-xs text-zinc-500">
                        <Building2 className="h-3 w-3" />
                        {cust.companyName}
                      </span>
                    )}
                  </div>

                  <div className="mt-1 flex flex-wrap gap-x-4 gap-y-1 text-xs text-zinc-500">
                    <span className="inline-flex items-center gap-1">
                      <Mail className="h-3 w-3" />
                      {cust.email}
                    </span>
                    {cust.phone && (
                      <span className="inline-flex items-center gap-1">
                        <Phone className="h-3 w-3" />
                        {cust.phone}
                      </span>
                    )}
                    {cust.address?.city && (
                      <span className="inline-flex items-center gap-1">
                        <MapPin className="h-3 w-3" />
                        {cust.address.city}
                        {cust.address.pincode ? ` (${cust.address.pincode})` : ""}
                      </span>
                    )}
                  </div>

                  {cust.notes && (
                    <p className="mt-1.5 text-xs text-zinc-600">{cust.notes}</p>
                  )}

                  {cust.tags.length > 0 && (
                    <div className="mt-2 flex flex-wrap gap-1.5">
                      {cust.tags.map((tag) => (
                        <span
                          key={tag}
                          className="rounded bg-zinc-100 px-2 py-0.5 text-[10px] font-medium text-zinc-600"
                        >
                          #{tag}
                        </span>
                      ))}
                    </div>
                  )}
                </div>

                <div className="flex shrink-0 items-center gap-5 border-t border-zinc-100 pt-3 sm:border-t-0 sm:pt-0">
                  <div className="text-right">
                    <p className="text-[11px] text-zinc-400">
                      Billed ({cust.invoiceCount})
                    </p>
                    <p className="text-sm font-bold text-zinc-950">
                      ₹{cust.totalBilled.toLocaleString("en-IN")}
                    </p>
                  </div>
                  <div className="text-right">
                    <p className="text-[11px] text-zinc-400">Outstanding</p>
                    <p
                      className={`text-sm font-bold ${
                        cust.outstanding > 0 ? "text-amber-700" : "text-emerald-700"
                      }`}
                    >
                      ₹{cust.outstanding.toLocaleString("en-IN")}
                    </p>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
