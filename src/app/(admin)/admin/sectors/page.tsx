"use client";

import { useEffect, useState, type FormEvent } from "react";
import {
  AlertCircle,
  CheckCircle2,
  Loader2,
  Plus,
  Power,
  Trash2,
} from "lucide-react";
import { AnimatedDropdown } from "@/components/ui/AnimatedDropdown";

interface SectorItem {
  id: string;
  name: string;
  slug: string;
  description: string;
  icon: string;
  defaultCommissionRate: number;
  subCategories: Array<{ name: string; slug: string }>;
  isActive: boolean;
}

const ICON_OPTIONS = [
  { value: "Wind", label: "Wind (AC / HVAC)" },
  { value: "PaintRoller", label: "Paint Roller (Painting)" },
  { value: "Zap", label: "Zap (Electrical)" },
  { value: "Droplets", label: "Droplets (Plumbing)" },
  { value: "Hammer", label: "Hammer (Carpentry)" },
  { value: "Cpu", label: "CPU (Appliances / IT)" },
  { value: "Wrench", label: "Wrench (General Repair)" },
  { value: "Sparkles", label: "Sparkles (Cleaning)" },
];

export default function AdminSectorsPage() {
  const [sectors, setSectors] = useState<SectorItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  // Form State
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [icon, setIcon] = useState("Wrench");
  const [commission, setCommission] = useState("10");
  const [subCategoriesInput, setSubCategoriesInput] = useState("");

  async function fetchSectors() {
    setLoading(true);
    setError("");
    try {
      const res = await fetch("/api/v1/admin/sectors");
      const json = await res.json();
      if (!res.ok || !json.success) {
        setError(json.message || "Failed to load sectors.");
        return;
      }
      setSectors(json.data.sectors);
    } catch {
      setError("Network error while loading sectors.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    fetchSectors();
  }, []);

  async function handleCreate(e: FormEvent) {
    e.preventDefault();
    setError("");
    setNotice("");
    setSaving(true);

    const subCategories = subCategoriesInput
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);

    try {
      const res = await fetch("/api/v1/admin/sectors", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name,
          description,
          icon,
          defaultCommissionRate: Number(commission),
          subCategories,
        }),
      });
      const json = await res.json();

      if (!res.ok || !json.success) {
        setError(json.message || "Failed to create sector.");
        return;
      }

      setNotice(`Sector "${json.data.sector.name}" created.`);
      setName("");
      setDescription("");
      setCommission("10");
      setSubCategoriesInput("");
      await fetchSectors();
    } catch {
      setError("Network error while creating sector.");
    } finally {
      setSaving(false);
    }
  }

  async function handleToggleActive(sector: SectorItem) {
    setBusyId(sector.id);
    setError("");
    setNotice("");
    try {
      const res = await fetch(`/api/v1/admin/sectors/${sector.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ isActive: !sector.isActive }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        setError(json.message || "Could not update sector.");
        return;
      }
      setNotice(`Updated "${sector.name}" status.`);
      await fetchSectors();
    } finally {
      setBusyId(null);
    }
  }

  async function handleDelete(sector: SectorItem) {
    setBusyId(sector.id);
    setError("");
    setNotice("");
    try {
      const res = await fetch(`/api/v1/admin/sectors/${sector.id}`, {
        method: "DELETE",
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        setError(json.message || "Could not delete sector.");
        return;
      }
      setNotice(`Deleted "${sector.name}".`);
      await fetchSectors();
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-zinc-950">
          Sectors & Categories
        </h1>
        <p className="mt-1 text-sm text-zinc-500">
          Define industry sectors and default platform commission rates available during business registration.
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

      {/* Create Sector Form */}
      <form
        onSubmit={handleCreate}
        className="rounded-xl border border-zinc-200 bg-white p-5 sm:p-6"
      >
        <h2 className="mb-4 flex items-center gap-2 text-base font-bold text-zinc-950">
          <Plus className="h-4 w-4 text-blue-600" />
          Add New Sector
        </h2>

        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <div>
            <label className="mb-1.5 block text-xs font-semibold text-zinc-700">
              Sector Name
            </label>
            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g., Pest Control"
              className="w-full rounded-lg border border-zinc-300 px-3 py-2 text-sm focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
            />
          </div>

          <AnimatedDropdown
            label="Icon Preset"
            options={ICON_OPTIONS}
            value={icon}
            onChange={setIcon}
          />

          <div>
            <label className="mb-1.5 block text-xs font-semibold text-zinc-700">
              Default Commission (%)
            </label>
            <input
              type="number"
              min={0}
              max={50}
              step="0.5"
              required
              value={commission}
              onChange={(e) => setCommission(e.target.value)}
              className="w-full rounded-lg border border-zinc-300 px-3 py-2 text-sm focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
            />
          </div>

          <div className="sm:col-span-2 lg:col-span-3">
            <label className="mb-1.5 block text-xs font-semibold text-zinc-700">
              Sub-categories (comma separated)
            </label>
            <input
              type="text"
              value={subCategoriesInput}
              onChange={(e) => setSubCategoriesInput(e.target.value)}
              placeholder="Termite Treatment, Cockroach Control, Deep Fogging"
              className="w-full rounded-lg border border-zinc-300 px-3 py-2 text-sm focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
            />
          </div>

          <div className="sm:col-span-2 lg:col-span-3">
            <label className="mb-1.5 block text-xs font-semibold text-zinc-700">
              Description
            </label>
            <input
              type="text"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Short description shown to businesses and customers"
              className="w-full rounded-lg border border-zinc-300 px-3 py-2 text-sm focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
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
            Create Sector
          </button>
        </div>
      </form>

      {/* Sectors Grid */}
      {loading ? (
        <div className="flex items-center justify-center py-12 text-sm text-zinc-500">
          <Loader2 className="mr-2 h-4 w-4 animate-spin" />
          Loading sectors...
        </div>
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {sectors.map((sector) => {
            const isBusy = busyId === sector.id;
            return (
              <div
                key={sector.id}
                className="flex flex-col justify-between rounded-xl border border-zinc-200 bg-white p-5"
              >
                <div>
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <div className="flex items-center gap-2">
                        <h3 className="text-base font-bold text-zinc-950">
                          {sector.name}
                        </h3>
                        <span
                          className={`rounded px-2 py-0.5 text-[10px] font-semibold uppercase ${
                            sector.isActive
                              ? "bg-emerald-100 text-emerald-700"
                              : "bg-zinc-200 text-zinc-600"
                          }`}
                        >
                          {sector.isActive ? "Active" : "Inactive"}
                        </span>
                      </div>
                      <p className="mt-0.5 font-mono text-xs text-zinc-400">
                        /{sector.slug} · {sector.defaultCommissionRate}% default commission
                      </p>
                    </div>
                  </div>

                  {sector.description && (
                    <p className="mt-2.5 text-sm text-zinc-600">
                      {sector.description}
                    </p>
                  )}

                  {sector.subCategories.length > 0 && (
                    <div className="mt-3 flex flex-wrap gap-1.5">
                      {sector.subCategories.map((sub) => (
                        <span
                          key={sub.slug}
                          className="rounded-md bg-zinc-100 px-2 py-0.5 text-xs font-medium text-zinc-700"
                        >
                          {sub.name}
                        </span>
                      ))}
                    </div>
                  )}
                </div>

                <div className="mt-4 flex items-center justify-end gap-2 border-t border-zinc-100 pt-3">
                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() => handleToggleActive(sector)}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-200 px-3 py-1.5 text-xs font-semibold text-zinc-700 hover:bg-zinc-50 disabled:opacity-60"
                  >
                    <Power className="h-3.5 w-3.5" />
                    {sector.isActive ? "Deactivate" : "Activate"}
                  </button>
                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() => handleDelete(sector)}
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
