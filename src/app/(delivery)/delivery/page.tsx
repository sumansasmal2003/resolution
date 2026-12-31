"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  AlertCircle,
  ArrowRight,
  CheckCircle2,
  Loader2,
  MapPin,
  Navigation,
  Package,
  Power,
  Radar,
  Truck,
  Wallet,
} from "lucide-react";

interface OverviewData {
  summary: {
    isOnline: boolean;
    activeOrdersCount: number;
    todayCompletedCount: number;
    totalDeliveries: number;
    totalWalletBalance: number;
    lastGpsUpdate: string | null;
  };
  profiles: Array<{
    profileId: string;
    businessName: string;
    businessCity: string;
    availabilityStatus: string;
    activeOrderCount: number;
    maxConcurrentOrders: number;
    servicePincodes: string[];
    maxRadiusKm: number;
    payoutType: string;
    basePayoutAmount: number;
    perKmRate: number;
    walletBalance: number;
    totalDeliveriesCompleted: number;
  }>;
}

export default function DeliveryDashboardPage() {
  const [data, setData] = useState<OverviewData | null>(null);
  const [loading, setLoading] = useState(true);
  const [toggling, setToggling] = useState(false);
  const [syncingGps, setSyncingGps] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const loadOverview = useCallback(async () => {
    try {
      const res = await fetch("/api/v1/delivery/status", { cache: "no-store" });
      const json = await res.json();
      if (!res.ok || !json.success) {
        setError(json.message || "Could not load delivery dashboard.");
        return;
      }
      setData(json.data);
    } catch {
      setError("Network error while loading dashboard.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadOverview();
  }, [loadOverview]);

  const syncGpsPosition = useCallback(
    async (silent = false) => {
      if (typeof window === "undefined" || !navigator.geolocation) return;
      if (!silent) setSyncingGps(true);

      navigator.geolocation.getCurrentPosition(
        async (pos) => {
          try {
            await fetch("/api/v1/delivery/status", {
              method: "PATCH",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                latitude: pos.coords.latitude,
                longitude: pos.coords.longitude,
              }),
            });
            if (!silent) {
              setNotice("Live GPS location synced for smart dispatch.");
            }
            await loadOverview();
          } finally {
            if (!silent) setSyncingGps(false);
          }
        },
        () => {
          if (!silent) {
            setSyncingGps(false);
            setError("Unable to read browser GPS. Check location permissions.");
          }
        },
        { enableHighAccuracy: false, timeout: 10000, maximumAge: 60000 }
      );
    },
    [loadOverview]
  );

  // Auto-sync GPS every 60 seconds while online
  useEffect(() => {
    if (!data?.summary.isOnline) return;
    const interval = setInterval(() => {
      syncGpsPosition(true);
    }, 60000);
    return () => clearInterval(interval);
  }, [data?.summary.isOnline, syncGpsPosition]);

  async function handleToggleDuty() {
    if (!data) return;
    setToggling(true);
    setError("");
    setNotice("");
    const nextStatus = data.summary.isOnline ? "offline" : "online";

    try {
      const res = await fetch("/api/v1/delivery/status", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ availabilityStatus: nextStatus }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        setError(json.message || "Could not update duty status.");
        return;
      }
      setNotice(
        nextStatus === "online"
          ? "You are now ONLINE and visible for nearby order dispatch."
          : "You are now OFFLINE."
      );
      await loadOverview();
      if (nextStatus === "online") {
        syncGpsPosition(true);
      }
    } catch {
      setError("Network error while updating status.");
    } finally {
      setToggling(false);
    }
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center py-24 text-sm text-zinc-500">
        <Loader2 className="mr-2 h-4 w-4 animate-spin text-blue-600" />
        Loading delivery workspace...
      </div>
    );
  }

  const isOnline = Boolean(data?.summary.isOnline);

  return (
    <div className="space-y-6">
      {/* Duty Banner */}
      <div
        className={`flex flex-wrap items-center justify-between gap-4 rounded-2xl border p-6 ${
          isOnline
            ? "border-emerald-200 bg-emerald-50/70"
            : "border-zinc-200 bg-white"
        }`}
      >
        <div>
          <div className="flex items-center gap-2">
            <span
              className={`h-2.5 w-2.5 rounded-full ${
                isOnline ? "animate-pulse bg-emerald-500" : "bg-zinc-400"
              }`}
            />
            <span className="text-xs font-bold uppercase tracking-wider text-zinc-700">
              {isOnline ? "On Duty · Receiving Orders" : "Off Duty"}
            </span>
          </div>
          <h1 className="mt-1.5 text-2xl font-extrabold tracking-tight text-zinc-950">
            {isOnline
              ? "Ready for hyperlocal deliveries"
              : "Go Online to start receiving nearby drops"}
          </h1>
          <p className="mt-1 text-xs text-zinc-500">
            {data?.summary.lastGpsUpdate
              ? `Last GPS heartbeat: ${new Date(
                  data.summary.lastGpsUpdate
                ).toLocaleTimeString()}`
              : "Sync your GPS so businesses can match you to the closest orders."}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            disabled={syncingGps}
            onClick={() => syncGpsPosition(false)}
            className="inline-flex items-center gap-1.5 rounded-xl border border-zinc-200 bg-white px-4 py-2.5 text-xs font-semibold text-zinc-700 hover:bg-zinc-50 disabled:opacity-60"
          >
            {syncingGps ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin text-blue-600" />
            ) : (
              <Navigation className="h-3.5 w-3.5 text-blue-600" />
            )}
            Sync GPS
          </button>

          <button
            type="button"
            disabled={toggling}
            onClick={handleToggleDuty}
            className={`inline-flex items-center gap-2 rounded-xl px-5 py-2.5 text-xs font-bold text-white transition-colors disabled:opacity-60 ${
              isOnline
                ? "bg-zinc-900 hover:bg-zinc-800"
                : "bg-emerald-600 hover:bg-emerald-700"
            }`}
          >
            {toggling ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Power className="h-4 w-4" />
            )}
            {isOnline ? "Go Offline" : "Go Online"}
          </button>
        </div>
      </div>

      {error && (
        <div className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 p-3.5 text-xs font-medium text-red-700">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {notice && (
        <div className="flex items-start gap-2 rounded-xl border border-emerald-200 bg-emerald-50 p-3.5 text-xs font-medium text-emerald-800">
          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
          <span>{notice}</span>
        </div>
      )}

      {/* KPIs */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {[
          {
            label: "Active Deliveries",
            value: data?.summary.activeOrdersCount ?? 0,
            icon: Truck,
            tone: "bg-blue-50 text-blue-600",
          },
          {
            label: "Delivered Today",
            value: data?.summary.todayCompletedCount ?? 0,
            icon: Package,
            tone: "bg-emerald-50 text-emerald-600",
          },
          {
            label: "Lifetime Deliveries",
            value: data?.summary.totalDeliveries ?? 0,
            icon: Radar,
            tone: "bg-indigo-50 text-indigo-600",
          },
          {
            label: "Available Wallet",
            value: `₹${(data?.summary.totalWalletBalance ?? 0).toLocaleString("en-IN")}`,
            icon: Wallet,
            tone: "bg-amber-50 text-amber-600",
          },
        ].map((kpi) => {
          const Icon = kpi.icon;
          return (
            <div
              key={kpi.label}
              className="rounded-2xl border border-zinc-200 bg-white p-5"
            >
              <div className="flex items-center justify-between">
                <p className="text-xs font-semibold text-zinc-500">
                  {kpi.label}
                </p>
                <span
                  className={`flex h-9 w-9 items-center justify-center rounded-xl ${kpi.tone}`}
                >
                  <Icon className="h-4 w-4" />
                </span>
              </div>
              <p className="mt-3 text-3xl font-extrabold tracking-tight text-zinc-950">
                {kpi.value}
              </p>
            </div>
          );
        })}
      </div>

      {/* Quick Actions */}
      <div className="grid gap-4 md:grid-cols-2">
        <Link
          href="/delivery/orders"
          className="group flex items-center justify-between rounded-2xl border border-zinc-200 bg-white p-5 transition-colors hover:border-blue-300"
        >
          <div>
            <p className="text-sm font-bold text-zinc-950">
              Open Active Deliveries
            </p>
            <p className="mt-1 text-xs text-zinc-500">
              View pickup addresses, launch Maps navigation, and verify customer
              Delivery OTPs.
            </p>
          </div>
          <ArrowRight className="h-5 w-5 text-zinc-400 transition-transform group-hover:translate-x-1 group-hover:text-blue-600" />
        </Link>

        <Link
          href="/delivery/earnings"
          className="group flex items-center justify-between rounded-2xl border border-zinc-200 bg-white p-5 transition-colors hover:border-blue-300"
        >
          <div>
            <p className="text-sm font-bold text-zinc-950">
              Withdraw Earnings
            </p>
            <p className="mt-1 text-xs text-zinc-500">
              Transfer your delivery wallet balance directly to your verified
              bank account or UPI.
            </p>
          </div>
          <ArrowRight className="h-5 w-5 text-zinc-400 transition-transform group-hover:translate-x-1 group-hover:text-blue-600" />
        </Link>
      </div>

      {/* Approved Store Affiliations */}
      <div className="rounded-2xl border border-zinc-200 bg-white p-6">
        <h2 className="text-sm font-bold text-zinc-950">
          Approved Business Fleets
        </h2>
        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          {(data?.profiles ?? []).map((p) => (
            <div
              key={p.profileId}
              className="rounded-xl border border-zinc-200 bg-slate-50/70 p-4 text-xs"
            >
              <div className="flex items-center justify-between gap-2">
                <p className="font-bold text-zinc-950">{p.businessName}</p>
                <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-bold text-emerald-700">
                  {p.payoutType === "base_plus_km"
                    ? `₹${p.basePayoutAmount} + ₹${p.perKmRate}/km`
                    : `₹${p.basePayoutAmount} / drop`}
                </span>
              </div>
              <p className="mt-1.5 flex items-center gap-1 text-zinc-500">
                <MapPin className="h-3.5 w-3.5 text-blue-600" />
                Zones: {p.servicePincodes.join(", ")} ({p.maxRadiusKm} km)
              </p>
              <div className="mt-2 flex items-center justify-between text-zinc-600">
                <span>
                  Load: {p.activeOrderCount}/{p.maxConcurrentOrders}
                </span>
                <span className="font-bold text-zinc-900">
                  Wallet: ₹{p.walletBalance.toLocaleString("en-IN")}
                </span>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
