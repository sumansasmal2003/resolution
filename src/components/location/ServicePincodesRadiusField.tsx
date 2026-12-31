"use client";

import { useMemo, useState } from "react";
import {
  AlertCircle,
  Check,
  CheckCircle2,
  Copy,
  Loader2,
  MapPinned,
  Radar,
  Trash2,
} from "lucide-react";
import type { ShippingAddressValue } from "@/components/location/AddressLocationPicker";

interface ServicePincodesRadiusFieldProps {
  storeAddress: ShippingAddressValue;
  value: string;
  onChange: (nextCommaSeparated: string) => void;
  onCoordsResolved?: (lat: number, lng: number) => void;
  label?: string;
}

const RADIUS_PRESETS = [15, 30, 50, 100] as const;

export function ServicePincodesRadiusField({
  storeAddress,
  value,
  onChange,
  onCoordsResolved,
  label = "Service & Delivery Pincodes (comma-separated)",
}: ServicePincodesRadiusFieldProps) {
  const [radiusKm, setRadiusKm] = useState<number>(100);
  const [fetching, setFetching] = useState(false);
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState("");
  const [meta, setMeta] = useState<{
    total: number;
    radiusKm: number;
    districts: string[];
  } | null>(null);

  const uniquePincodeCount = useMemo(() => {
    const pins = value
      .split(/[,\s]+/)
      .map((p) => p.trim())
      .filter((p) => /^\d{6}$/.test(p));
    return new Set(pins).size;
  }, [value]);

  const hasCoords =
    typeof storeAddress.latitude === "number" &&
    typeof storeAddress.longitude === "number";

  async function handleFetchRadiusPincodes(targetRadius = radiusKm) {
    setError("");
    setFetching(true);

    try {
      const qs = new URLSearchParams({
        radiusKm: String(targetRadius),
      });

      if (hasCoords) {
        qs.set("lat", String(storeAddress.latitude));
        qs.set("lng", String(storeAddress.longitude));
      }
      if (storeAddress.line1.trim()) qs.set("line1", storeAddress.line1.trim());
      if (storeAddress.city.trim()) qs.set("city", storeAddress.city.trim());
      if (storeAddress.state.trim()) qs.set("state", storeAddress.state.trim());
      if (storeAddress.pincode.trim()) {
        qs.set("pincode", storeAddress.pincode.trim());
      }

      const res = await fetch(
        `/api/v1/location/nearby-pincodes?${qs.toString()}`,
        { cache: "no-store" }
      );
      const json = await res.json();

      if (!res.ok || !json.success) {
        setError(
          json.message ||
            "Could not fetch pincodes for this store location. Pin your GPS or enter a valid pincode first."
        );
        return;
      }

      onChange(json.data.commaSeparated || "");
      setMeta({
        total: json.data.total ?? 0,
        radiusKm: json.data.radiusKm ?? targetRadius,
        districts: Array.isArray(json.data.districtsCovered)
          ? json.data.districtsCovered
          : [],
      });

      if (
        json.data.resolvedByGeocode &&
        json.data.center &&
        onCoordsResolved
      ) {
        onCoordsResolved(json.data.center.lat, json.data.center.lng);
      }
    } catch {
      setError("Network error while loading nearby pincodes.");
    } finally {
      setFetching(false);
    }
  }

  function handleCopy() {
    if (!value.trim() || typeof navigator === "undefined") return;
    navigator.clipboard.writeText(value).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    });
  }

  return (
    <div className="space-y-3 rounded-2xl border border-zinc-200 bg-slate-50/70 p-4">
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex flex-wrap items-center gap-2">
          <label className="inline-flex items-center gap-1.5 text-xs font-bold text-zinc-800">
            <MapPinned className="h-3.5 w-3.5 text-blue-600" />
            {label}
          </label>
          <span className="rounded-full bg-white px-2.5 py-0.5 font-mono text-[11px] font-bold text-blue-700 ring-1 ring-blue-200">
            {uniquePincodeCount} pincode{uniquePincodeCount === 1 ? "" : "s"}
          </span>
        </div>

        {/* Radius Selector + Auto-Fill Trigger */}
        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-xl border border-zinc-200 bg-white p-0.5">
            {RADIUS_PRESETS.map((km) => {
              const active = radiusKm === km;
              return (
                <button
                  key={km}
                  type="button"
                  onClick={() => setRadiusKm(km)}
                  className={`rounded-lg px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                    active
                      ? "bg-blue-600 text-white"
                      : "text-zinc-600 hover:text-zinc-950"
                  }`}
                >
                  {km} km
                </button>
              );
            })}
          </div>

          <button
            type="button"
            disabled={fetching}
            onClick={() => handleFetchRadiusPincodes(radiusKm)}
            className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-3.5 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-blue-700 disabled:opacity-60"
          >
            {fetching ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Radar className="h-3.5 w-3.5" />
            )}
            {fetching
              ? `Finding ${radiusKm} km pincodes...`
              : `Auto-Fill ${radiusKm} km Pincodes`}
          </button>
        </div>
      </div>

      {error && (
        <div className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 p-2.5 text-xs font-medium text-red-700">
          <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {meta && (
        <div className="flex items-start gap-2 rounded-xl border border-emerald-200 bg-emerald-50 p-2.5 text-xs text-emerald-800">
          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
          <div>
            <p className="font-semibold">
              Loaded {meta.total} PIN codes within {meta.radiusKm} km of your
              store (sorted nearest first).
            </p>
            {meta.districts.length > 0 && (
              <p className="mt-0.5 text-[11px] text-emerald-700">
                Districts covered: {meta.districts.slice(0, 8).join(", ")}
                {meta.districts.length > 8
                  ? ` +${meta.districts.length - 8} more`
                  : ""}
              </p>
            )}
          </div>
        </div>
      )}

      <textarea
        rows={4}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder="Click 'Auto-Fill 100 km Pincodes' above after pinning your store location, or enter 6-digit pincodes separated by commas..."
        className="w-full rounded-xl border border-zinc-300 bg-white px-3.5 py-2.5 font-mono text-xs leading-relaxed text-zinc-950 placeholder:font-sans placeholder:text-zinc-400 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/15"
      />

      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-zinc-500">
        <span>
          {hasCoords
            ? `Using store GPS (${storeAddress.latitude!.toFixed(4)}, ${storeAddress.longitude!.toFixed(4)})`
            : "Pin store GPS above or enter store pincode/city before auto-filling."}
        </span>

        <div className="flex items-center gap-2">
          {value.trim() && (
            <>
              <button
                type="button"
                onClick={handleCopy}
                className="inline-flex items-center gap-1 rounded-lg border border-zinc-200 bg-white px-2.5 py-1 font-semibold text-zinc-700 hover:bg-zinc-50"
              >
                {copied ? (
                  <Check className="h-3 w-3 text-emerald-600" />
                ) : (
                  <Copy className="h-3 w-3" />
                )}
                {copied ? "Copied" : "Copy All"}
              </button>
              <button
                type="button"
                onClick={() => {
                  onChange("");
                  setMeta(null);
                }}
                className="inline-flex items-center gap-1 rounded-lg border border-zinc-200 bg-white px-2.5 py-1 font-semibold text-red-600 hover:border-red-200 hover:bg-red-50"
              >
                <Trash2 className="h-3 w-3" />
                Clear
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
