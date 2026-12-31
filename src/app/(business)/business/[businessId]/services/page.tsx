"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import { useParams } from "next/navigation";
import {
  AlertCircle,
  CheckCircle2,
  Clock,
  Layers,
  Loader2,
  Plus,
  Power,
  ShieldCheck,
  Trash2,
} from "lucide-react";
import {
  AnimatedDropdown,
  type DropdownOption,
} from "@/components/ui/AnimatedDropdown";

interface ServiceItem {
  id: string;
  title: string;
  subCategory: string;
  description: string;
  pricingType: "fixed" | "hourly" | "quote";
  basePrice: number;
  durationMins: number;
  warrantyDays: number;
  inclusions: string[];
  exclusions: string[];
  isActive: boolean;
  totalBookings: number;
}

const PRICING_OPTIONS: DropdownOption[] = [
  { value: "fixed", label: "Fixed Price", description: "Standard upfront price" },
  { value: "hourly", label: "Hourly Rate", description: "Charged per hour" },
  {
    value: "quote",
    label: "Inspection / Quote-Based",
    description: "Custom quotation after review",
  },
];

export default function BusinessServicesPage() {
  const params = useParams<{ businessId: string }>();
  const businessId = params.businessId;

  const [services, setServices] = useState<ServiceItem[]>([]);
  const [subCategoryOptions, setSubCategoryOptions] = useState<DropdownOption[]>([]);
  const [kycStatus, setKycStatus] = useState<string>("pending");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  // Form state
  const [title, setTitle] = useState("");
  const [subCategory, setSubCategory] = useState("");
  const [pricingType, setPricingType] = useState("fixed");
  const [basePrice, setBasePrice] = useState("499");
  const [durationMins, setDurationMins] = useState("60");
  const [warrantyDays, setWarrantyDays] = useState("30");
  const [description, setDescription] = useState("");
  const [inclusionsInput, setInclusionsInput] = useState("");
  const [exclusionsInput, setExclusionsInput] = useState("");

  const loadData = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const [bizRes, svcRes] = await Promise.all([
        fetch(`/api/v1/business/${businessId}`),
        fetch(`/api/v1/business/${businessId}/services`),
      ]);
      const [bizJson, svcJson] = await Promise.all([
        bizRes.json(),
        svcRes.json(),
      ]);

      if (bizRes.ok && bizJson.success) {
        setKycStatus(bizJson.data.business.kyc.status);
        const subs: Array<{ name: string }> =
          bizJson.data.business.sector?.subCategories ?? [];
        setSubCategoryOptions(
          subs.map((s) => ({ value: s.name, label: s.name }))
        );
      }

      if (!svcRes.ok || !svcJson.success) {
        setError(svcJson.message || "Failed to load services.");
        return;
      }
      setServices(svcJson.data.services);
    } catch {
      setError("Network error while loading service catalog.");
    } finally {
      setLoading(false);
    }
  }, [businessId]);

  useEffect(() => {
    if (businessId) loadData();
  }, [businessId, loadData]);

  async function handleCreate(e: FormEvent) {
    e.preventDefault();
    setError("");
    setNotice("");
    setSaving(true);

    const inclusions = inclusionsInput
      .split("\n")
      .map((s) => s.trim())
      .filter(Boolean);
    const exclusions = exclusionsInput
      .split("\n")
      .map((s) => s.trim())
      .filter(Boolean);

    try {
      const res = await fetch(`/api/v1/business/${businessId}/services`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title,
          subCategory,
          description,
          pricingType,
          basePrice: pricingType === "quote" ? 0 : Number(basePrice),
          durationMins: Number(durationMins),
          warrantyDays: Number(warrantyDays),
          inclusions,
          exclusions,
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        setError(json.message || "Failed to create service.");
        return;
      }

      setNotice(`Service "${json.data.service.title}" added to catalog.`);
      setTitle("");
      setDescription("");
      setInclusionsInput("");
      setExclusionsInput("");
      await loadData();
    } catch {
      setError("Network error while adding service.");
    } finally {
      setSaving(false);
    }
  }

  async function handleToggle(svc: ServiceItem) {
    setBusyId(svc.id);
    setError("");
    setNotice("");
    try {
      const res = await fetch(
        `/api/v1/business/${businessId}/services/${svc.id}`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ isActive: !svc.isActive }),
        }
      );
      const json = await res.json();
      if (!res.ok || !json.success) {
        setError(json.message || "Could not update service.");
        return;
      }
      setNotice(`Updated "${svc.title}".`);
      await loadData();
    } finally {
      setBusyId(null);
    }
  }

  async function handleDelete(svc: ServiceItem) {
    setBusyId(svc.id);
    setError("");
    setNotice("");
    try {
      const res = await fetch(
        `/api/v1/business/${businessId}/services/${svc.id}`,
        { method: "DELETE" }
      );
      const json = await res.json();
      if (!res.ok || !json.success) {
        setError(json.message || "Could not delete service.");
        return;
      }
      setNotice(`Deleted "${svc.title}".`);
      await loadData();
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-zinc-950">
          Services Catalog
        </h1>
        <p className="mt-1 text-sm text-zinc-500">
          Publish services customers can book directly on the marketplace.
        </p>
      </div>

      {kycStatus !== "approved" && (
        <div className="rounded-xl border border-amber-200 bg-amber-50 p-3.5 text-xs text-amber-900">
          <strong>Note:</strong> You can build your service catalog now, but services become searchable by customers only after Admin approves your Business KYC.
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

      {/* Add Service Form */}
      <form
        onSubmit={handleCreate}
        className="rounded-xl border border-zinc-200 bg-white p-5 sm:p-6"
      >
        <h2 className="mb-4 flex items-center gap-2 text-base font-bold text-zinc-950">
          <Plus className="h-4 w-4 text-blue-600" />
          Add New Service
        </h2>

        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <div className="sm:col-span-2 lg:col-span-2">
            <label className="mb-1.5 block text-xs font-semibold text-zinc-700">
              Service Title *
            </label>
            <input
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g., Split AC Foam-Jet Deep Service"
              className="w-full rounded-lg border border-zinc-300 px-3.5 py-2 text-sm focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
            />
          </div>

          <AnimatedDropdown
            label="Sub-category"
            placeholder="Select sub-category"
            options={subCategoryOptions}
            value={subCategory}
            onChange={setSubCategory}
          />

          <AnimatedDropdown
            label="Pricing Model"
            options={PRICING_OPTIONS}
            value={pricingType}
            onChange={setPricingType}
          />

          <div>
            <label className="mb-1.5 block text-xs font-semibold text-zinc-700">
              {pricingType === "hourly"
                ? "Rate per Hour (₹)"
                : pricingType === "quote"
                ? "Inspection Fee (₹0 = Free)"
                : "Fixed Price (₹)"}
            </label>
            <input
              type="number"
              min={0}
              disabled={pricingType === "quote"}
              required={pricingType !== "quote"}
              value={pricingType === "quote" ? "0" : basePrice}
              onChange={(e) => setBasePrice(e.target.value)}
              className="w-full rounded-lg border border-zinc-300 px-3.5 py-2 text-sm focus:border-blue-600 focus:outline-none disabled:bg-zinc-100"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1.5 block text-xs font-semibold text-zinc-700">
                Duration (mins)
              </label>
              <input
                type="number"
                min={15}
                max={1440}
                value={durationMins}
                onChange={(e) => setDurationMins(e.target.value)}
                className="w-full rounded-lg border border-zinc-300 px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
              />
            </div>
            <div>
              <label className="mb-1.5 block text-xs font-semibold text-zinc-700">
                Warranty (days)
              </label>
              <input
                type="number"
                min={0}
                value={warrantyDays}
                onChange={(e) => setWarrantyDays(e.target.value)}
                className="w-full rounded-lg border border-zinc-300 px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
              />
            </div>
          </div>

          <div className="sm:col-span-2 lg:col-span-3">
            <label className="mb-1.5 block text-xs font-semibold text-zinc-700">
              Service Description
            </label>
            <textarea
              rows={2}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Explain what the technician will perform and any preparation needed..."
              className="w-full rounded-lg border border-zinc-300 px-3.5 py-2 text-sm focus:border-blue-600 focus:outline-none"
            />
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-semibold text-zinc-700">
              Inclusions (one per line)
            </label>
            <textarea
              rows={3}
              value={inclusionsInput}
              onChange={(e) => setInclusionsInput(e.target.value)}
              placeholder={"Indoor filter foam wash\nOutdoor condenser jet cleaning\nGas pressure check"}
              className="w-full rounded-lg border border-zinc-300 px-3 py-2 text-xs focus:border-blue-600 focus:outline-none"
            />
          </div>

          <div className="sm:col-span-1 lg:col-span-2">
            <label className="mb-1.5 block text-xs font-semibold text-zinc-700">
              Exclusions (one per line)
            </label>
            <textarea
              rows={3}
              value={exclusionsInput}
              onChange={(e) => setExclusionsInput(e.target.value)}
              placeholder={"Spare parts or gas refill charges\nLadder or scaffolding arrangement"}
              className="w-full rounded-lg border border-zinc-300 px-3 py-2 text-xs focus:border-blue-600 focus:outline-none"
            />
          </div>
        </div>

        <div className="mt-5 flex justify-end">
          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-60"
          >
            {saving && <Loader2 className="h-4 w-4 animate-spin" />}
            Publish Service
          </button>
        </div>
      </form>

      {/* Services List */}
      {loading ? (
        <div className="flex items-center justify-center py-12 text-sm text-zinc-500">
          <Loader2 className="mr-2 h-4 w-4 animate-spin" />
          Loading service catalog...
        </div>
      ) : services.length === 0 ? (
        <div className="rounded-xl border border-dashed border-zinc-300 bg-white p-12 text-center">
          <Layers className="mx-auto mb-3 h-8 w-8 text-zinc-300" />
          <p className="text-sm font-medium text-zinc-700">
            No services added yet.
          </p>
        </div>
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {services.map((svc) => {
            const isBusy = busyId === svc.id;
            return (
              <div
                key={svc.id}
                className="flex flex-col justify-between rounded-xl border border-zinc-200 bg-white p-5"
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="text-base font-bold text-zinc-950">
                          {svc.title}
                        </h3>
                        <span
                          className={`rounded px-2 py-0.5 text-[10px] font-semibold uppercase ${
                            svc.isActive
                              ? "bg-emerald-100 text-emerald-700"
                              : "bg-zinc-200 text-zinc-600"
                          }`}
                        >
                          {svc.isActive ? "Active" : "Paused"}
                        </span>
                      </div>
                      {svc.subCategory && (
                        <p className="mt-0.5 text-xs text-zinc-500">
                          {svc.subCategory}
                        </p>
                      )}
                    </div>

                    <div className="text-right">
                      <p className="text-lg font-extrabold text-zinc-950">
                        {svc.pricingType === "quote"
                          ? "Quote"
                          : `₹${svc.basePrice.toLocaleString("en-IN")}`}
                      </p>
                      <p className="text-[11px] uppercase text-zinc-400">
                        {svc.pricingType === "hourly"
                          ? "per hour"
                          : svc.pricingType === "fixed"
                          ? "fixed"
                          : "custom"}
                      </p>
                    </div>
                  </div>

                  {svc.description && (
                    <p className="mt-2.5 text-sm text-zinc-600">
                      {svc.description}
                    </p>
                  )}

                  <div className="mt-3 flex flex-wrap gap-3 text-xs text-zinc-500">
                    <span className="inline-flex items-center gap-1">
                      <Clock className="h-3.5 w-3.5" />
                      {svc.durationMins} mins
                    </span>
                    {svc.warrantyDays > 0 && (
                      <span className="inline-flex items-center gap-1 text-emerald-700">
                        <ShieldCheck className="h-3.5 w-3.5" />
                        {svc.warrantyDays}-day warranty
                      </span>
                    )}
                    <span>{svc.totalBookings} bookings</span>
                  </div>
                </div>

                <div className="mt-4 flex items-center justify-end gap-2 border-t border-zinc-100 pt-3">
                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() => handleToggle(svc)}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-200 px-3 py-1.5 text-xs font-semibold text-zinc-700 hover:bg-zinc-50 disabled:opacity-60"
                  >
                    <Power className="h-3.5 w-3.5" />
                    {svc.isActive ? "Pause" : "Activate"}
                  </button>
                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() => handleDelete(svc)}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-red-200 px-3 py-1.5 text-xs font-semibold text-red-600 hover:bg-red-50 disabled:opacity-60"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    Delete
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
