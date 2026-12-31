"use client";

import { useCallback, useEffect, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  AlertCircle,
  Bike,
  CheckCircle2,
  Loader2,
  MapPin,
  Navigation,
  Phone,
  Radar,
  Route,
  Sparkles,
  Star,
  UserMinus,
  X,
  Zap,
} from "lucide-react";

interface RankedCandidate {
  profileId: string;
  userId: string;
  name: string;
  phone: string;
  email: string;
  vehicleType: string;
  vehicleNumber: string;
  availabilityStatus: "online" | "busy" | "offline";
  activeOrderCount: number;
  maxConcurrentOrders: number;
  ratingAvg: number;
  distanceToPickupKm: number | null;
  distanceToDropoffKm: number | null;
  totalTripKm: number | null;
  estimatedRouteKm: number;
  estimatedPayout: number;
  pincodeMatch: "exact" | "prefix" | "none";
  withinRadius: boolean;
  dropoffWithinRadius: boolean;
  gpsFresh: boolean;
  score: number;
  matchReasons: string[];
}

interface DispatchOrderSummary {
  id: string;
  orderNumber: string;
  fulfillmentStatus: string;
  deliveryStatus: string;
  shippingAddress: {
    line1: string;
    city: string;
    state: string;
    pincode: string;
  };
  grandTotal: number;
  paymentMethod: string;
  hasPickupCoords: boolean;
  hasDropoffCoords: boolean;
  estimatedRouteKm: number;
  currentPartner: {
    profileId: string;
    userId: string;
    name: string;
    phone: string;
    deliveryPayoutAmount: number;
    deliveryDistanceKm: number;
  } | null;
}

interface SmartOrderDispatchModalProps {
  open: boolean;
  businessId: string;
  orderId: string | null;
  onClose: () => void;
  onDispatched: (message: string) => void;
}

function statusPillClass(status: string): string {
  if (status === "online") {
    return "bg-emerald-50 text-emerald-700 border-emerald-200";
  }
  if (status === "busy") {
    return "bg-amber-50 text-amber-700 border-amber-200";
  }
  return "bg-zinc-100 text-zinc-600 border-zinc-200";
}

export function SmartOrderDispatchModal({
  open,
  businessId,
  orderId,
  onClose,
  onDispatched,
}: SmartOrderDispatchModalProps) {
  const [loading, setLoading] = useState(false);
  const [includeOffline, setIncludeOffline] = useState(false);
  const [orderInfo, setOrderInfo] = useState<DispatchOrderSummary | null>(null);
  const [recommended, setRecommended] = useState<RankedCandidate | null>(null);
  const [candidates, setCandidates] = useState<RankedCandidate[]>([]);
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [error, setError] = useState("");

  const fetchCandidates = useCallback(async () => {
    if (!open || !orderId) return;
    setLoading(true);
    setError("");
    try {
      const res = await fetch(
        `/api/v1/business/${businessId}/orders/${orderId}/dispatch?includeOffline=${
          includeOffline ? "1" : "0"
        }`,
        { cache: "no-store" }
      );
      const json = await res.json();
      if (!res.ok || !json.success) {
        setError(json.message || "Could not load delivery partners.");
        return;
      }
      setOrderInfo(json.data.order);
      setRecommended(json.data.recommended);
      setCandidates(json.data.candidates || []);
    } catch {
      setError("Network error while ranking delivery partners.");
    } finally {
      setLoading(false);
    }
  }, [open, orderId, businessId, includeOffline]);

  useEffect(() => {
    fetchCandidates();
  }, [fetchCandidates]);

  useEffect(() => {
    if (!open) return;
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") onClose();
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  async function handleAutoAssign() {
    if (!orderId) return;
    setBusyKey("auto");
    setError("");
    try {
      const res = await fetch(
        `/api/v1/business/${businessId}/orders/${orderId}/dispatch`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ mode: "auto" }),
        }
      );
      const json = await res.json();
      if (!res.ok || !json.success) {
        setError(json.message || "Auto-assignment failed.");
        return;
      }
      onDispatched(json.data.message);
      onClose();
    } catch {
      setError("Network error during auto-dispatch.");
    } finally {
      setBusyKey(null);
    }
  }

  async function handleManualAssign(partnerProfileId: string) {
    if (!orderId) return;
    setBusyKey(partnerProfileId);
    setError("");
    try {
      const res = await fetch(
        `/api/v1/business/${businessId}/orders/${orderId}/dispatch`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ mode: "manual", partnerProfileId }),
        }
      );
      const json = await res.json();
      if (!res.ok || !json.success) {
        setError(json.message || "Could not assign delivery partner.");
        return;
      }
      onDispatched(json.data.message);
      onClose();
    } catch {
      setError("Network error while assigning delivery partner.");
    } finally {
      setBusyKey(null);
    }
  }

  async function handleUnassign() {
    if (!orderId) return;
    setBusyKey("unassign");
    setError("");
    try {
      const res = await fetch(
        `/api/v1/business/${businessId}/orders/${orderId}/dispatch`,
        { method: "DELETE" }
      );
      const json = await res.json();
      if (!res.ok || !json.success) {
        setError(json.message || "Could not unassign partner.");
        return;
      }
      onDispatched(json.data.message);
      onClose();
    } catch {
      setError("Network error while unassigning partner.");
    } finally {
      setBusyKey(null);
    }
  }

  return (
    <AnimatePresence>
      {open && orderId && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
            className="fixed inset-0 bg-zinc-950/45 backdrop-blur-[2px]"
          />

          <motion.div
            initial={{ opacity: 0, scale: 0.97, y: 12 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.97, y: 12 }}
            transition={{ duration: 0.18 }}
            className="relative z-10 flex max-h-[88vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-zinc-200 bg-white shadow-2xl"
          >
            {/* Header */}
            <div className="flex items-start justify-between gap-4 border-b border-zinc-100 px-6 py-4">
              <div>
                <span className="inline-flex items-center gap-1.5 rounded-full bg-blue-50 px-2.5 py-0.5 text-[11px] font-bold text-blue-700">
                  <Radar className="h-3.5 w-3.5" />
                  Location-Ranked Smart Dispatch
                </span>
                <h2 className="mt-1.5 text-lg font-extrabold tracking-tight text-zinc-950">
                  {orderInfo
                    ? `Assign Delivery · ${orderInfo.orderNumber}`
                    : "Assign Delivery Partner"}
                </h2>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="Close dispatch modal"
                className="rounded-xl border border-zinc-200 p-2 text-zinc-500 hover:bg-zinc-50 hover:text-zinc-900"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {/* Body */}
            <div className="flex-1 space-y-4 overflow-y-auto px-6 py-5">
              {error && (
                <div className="flex items-start gap-2.5 rounded-xl border border-red-200 bg-red-50 p-3 text-xs font-medium text-red-700">
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                  <span>{error}</span>
                </div>
              )}

              {loading ? (
                <div className="flex items-center justify-center py-16 text-sm text-zinc-500">
                  <Loader2 className="mr-2 h-4 w-4 animate-spin text-blue-600" />
                  Calculating store &amp; customer GPS distances...
                </div>
              ) : (
                <>
                  {/* Route Overview */}
                  {orderInfo && (
                    <div className="rounded-2xl border border-zinc-200 bg-slate-50/70 p-4">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2 text-xs font-semibold text-zinc-700">
                          <MapPin className="h-4 w-4 shrink-0 text-blue-600" />
                          <span>
                            {orderInfo.shippingAddress.line1},{" "}
                            {orderInfo.shippingAddress.city} —{" "}
                            <strong className="font-mono text-zinc-950">
                              {orderInfo.shippingAddress.pincode}
                            </strong>
                          </span>
                        </div>
                        <span className="inline-flex items-center gap-1 rounded-full bg-white px-2.5 py-1 text-[11px] font-bold text-zinc-700 shadow-2xs ring-1 ring-zinc-200">
                          <Navigation className="h-3 w-3 text-blue-600" />
                          Store → Door ~{orderInfo.estimatedRouteKm} km
                        </span>
                      </div>

                      <div className="mt-2.5 flex flex-wrap items-center gap-3 text-[11px] text-zinc-500">
                        <span>
                          Order Total:{" "}
                          <strong className="text-zinc-900">
                            ₹{orderInfo.grandTotal.toLocaleString("en-IN")}
                          </strong>{" "}
                          ({orderInfo.paymentMethod.toUpperCase()})
                        </span>
                        <span>·</span>
                        <span>
                          Store GPS:{" "}
                          <strong
                            className={
                              orderInfo.hasPickupCoords
                                ? "text-emerald-700"
                                : "text-amber-700"
                            }
                          >
                            {orderInfo.hasPickupCoords ? "Locked" : "Pincode only"}
                          </strong>
                        </span>
                        <span>·</span>
                        <span>
                          Customer GPS:{" "}
                          <strong
                            className={
                              orderInfo.hasDropoffCoords
                                ? "text-emerald-700"
                                : "text-amber-700"
                            }
                          >
                            {orderInfo.hasDropoffCoords
                              ? "Exact Pin Locked"
                              : "Pincode only"}
                          </strong>
                        </span>
                      </div>

                      {orderInfo.currentPartner && (
                        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-blue-200 bg-blue-50/70 px-3.5 py-2.5">
                          <div className="text-xs text-blue-900">
                            Currently assigned to{" "}
                            <strong>{orderInfo.currentPartner.name}</strong> (
                            {orderInfo.currentPartner.phone}) · Status:{" "}
                            <span className="font-bold uppercase">
                              {orderInfo.deliveryStatus.replace(/_/g, " ")}
                            </span>
                          </div>
                          {(orderInfo.deliveryStatus === "assigned" ||
                            orderInfo.deliveryStatus === "accepted") && (
                            <button
                              type="button"
                              disabled={busyKey !== null}
                              onClick={handleUnassign}
                              className="inline-flex items-center gap-1 rounded-lg border border-red-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-red-600 hover:bg-red-50 disabled:opacity-60"
                            >
                              {busyKey === "unassign" ? (
                                <Loader2 className="h-3 w-3 animate-spin" />
                              ) : (
                                <UserMinus className="h-3 w-3" />
                              )}
                              Unassign
                            </button>
                          )}
                        </div>
                      )}
                    </div>
                  )}

                  {/* 1-Click Auto-Assign Banner */}
                  {recommended && (
                    <div className="rounded-2xl border border-blue-200 bg-gradient-to-r from-blue-50 via-white to-slate-50 p-4">
                      <div className="flex flex-wrap items-center justify-between gap-3">
                        <div className="min-w-0 flex-1">
                          <span className="inline-flex items-center gap-1 text-[11px] font-bold uppercase tracking-wider text-blue-700">
                            <Sparkles className="h-3.5 w-3.5" />
                            Top Recommended Rider · Score {recommended.score}
                          </span>
                          <p className="mt-1 text-sm font-extrabold text-zinc-950">
                            {recommended.name}{" "}
                            <span className="font-normal text-zinc-500">
                              ({recommended.vehicleType.replace(/_/g, " ")}
                              {recommended.vehicleNumber
                                ? ` · ${recommended.vehicleNumber}`
                                : ""}
                              )
                            </span>
                          </p>
                          <div className="mt-1.5 flex flex-wrap gap-1.5">
                            {recommended.matchReasons.map((reason) => (
                              <span
                                key={reason}
                                className="rounded-full bg-white px-2 py-0.5 text-[10px] font-semibold text-blue-700 ring-1 ring-blue-200"
                              >
                                {reason}
                              </span>
                            ))}
                            {recommended.totalTripKm !== null && (
                              <span className="inline-flex items-center gap-1 rounded-full bg-indigo-50 px-2 py-0.5 text-[10px] font-bold text-indigo-700 ring-1 ring-indigo-200">
                                <Route className="h-2.5 w-2.5" />
                                Total Trip ~{recommended.totalTripKm} km
                              </span>
                            )}
                            <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-bold text-emerald-700 ring-1 ring-emerald-200">
                              Payout ₹{recommended.estimatedPayout}
                            </span>
                          </div>
                        </div>

                        <button
                          type="button"
                          disabled={busyKey !== null}
                          onClick={handleAutoAssign}
                          className="inline-flex shrink-0 items-center gap-1.5 rounded-xl bg-blue-600 px-4 py-2.5 text-xs font-semibold text-white shadow-xs transition-colors hover:bg-blue-700 disabled:opacity-60"
                        >
                          {busyKey === "auto" ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          ) : (
                            <Zap className="h-3.5 w-3.5" />
                          )}
                          Auto-Assign Best
                        </button>
                      </div>
                    </div>
                  )}

                  {/* Controls */}
                  <div className="flex items-center justify-between gap-3">
                    <p className="text-xs font-bold uppercase tracking-wider text-zinc-500">
                      Ranked Fleet ({candidates.length})
                    </p>
                    <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-medium text-zinc-600">
                      <input
                        type="checkbox"
                        checked={includeOffline}
                        onChange={(e) => setIncludeOffline(e.target.checked)}
                        className="h-3.5 w-3.5 rounded border-zinc-300 accent-blue-600"
                      />
                      Show offline &amp; busy riders
                    </label>
                  </div>

                  {/* Candidates List */}
                  {candidates.length === 0 ? (
                    <div className="rounded-2xl border border-dashed border-zinc-300 bg-zinc-50/70 p-10 text-center">
                      <Bike className="mx-auto h-7 w-7 text-zinc-400" />
                      <p className="mt-2.5 text-sm font-bold text-zinc-800">
                        {includeOffline
                          ? "No approved delivery partners yet"
                          : "No online riders available right now"}
                      </p>
                      <p className="mt-1 text-xs text-zinc-500">
                        {includeOffline
                          ? "Approve a delivery partner application in your Delivery Fleet console first."
                          : "Toggle 'Show offline & busy riders' above to view and assign manually."}
                      </p>
                    </div>
                  ) : (
                    <div className="space-y-2.5">
                      {candidates.map((c, idx) => {
                        const isAssignedHere =
                          orderInfo?.currentPartner?.profileId === c.profileId;
                        const atCapacity =
                          c.activeOrderCount >= c.maxConcurrentOrders &&
                          !isAssignedHere;

                        return (
                          <div
                            key={c.profileId}
                            className={`rounded-2xl border p-4 transition-colors ${
                              isAssignedHere
                                ? "border-blue-300 bg-blue-50/40"
                                : "border-zinc-200 bg-white hover:border-zinc-300"
                            }`}
                          >
                            <div className="flex flex-wrap items-start justify-between gap-3">
                              <div className="min-w-0 flex-1">
                                <div className="flex flex-wrap items-center gap-2">
                                  <span className="flex h-5 w-5 items-center justify-center rounded-md bg-zinc-900 text-[10px] font-bold text-white">
                                    #{idx + 1}
                                  </span>
                                  <span className="text-sm font-bold text-zinc-950">
                                    {c.name}
                                  </span>
                                  <span
                                    className={`rounded-full border px-2 py-0.5 text-[10px] font-bold uppercase ${statusPillClass(
                                      c.availabilityStatus
                                    )}`}
                                  >
                                    {c.availabilityStatus}
                                  </span>
                                  {c.pincodeMatch === "exact" && (
                                    <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-semibold text-emerald-700">
                                      Exact Pincode
                                    </span>
                                  )}
                                  {c.gpsFresh && (
                                    <span className="inline-flex items-center gap-1 rounded-full bg-blue-50 px-2 py-0.5 text-[10px] font-semibold text-blue-700">
                                      <span className="h-1.5 w-1.5 rounded-full bg-blue-600" />
                                      Live GPS
                                    </span>
                                  )}
                                  {c.dropoffWithinRadius === false && (
                                    <span className="rounded-full bg-amber-50 px-2 py-0.5 text-[10px] font-semibold text-amber-700">
                                      Far Drop-off
                                    </span>
                                  )}
                                </div>

                                <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-zinc-500">
                                  <span className="inline-flex items-center gap-1">
                                    <Phone className="h-3 w-3" />
                                    {c.phone}
                                  </span>
                                  <span>
                                    Load:{" "}
                                    <strong className="text-zinc-800">
                                      {c.activeOrderCount}/{c.maxConcurrentOrders}
                                    </strong>
                                  </span>
                                  {c.distanceToPickupKm !== null && (
                                    <span>
                                      Store:{" "}
                                      <strong className="text-zinc-800">
                                        {c.distanceToPickupKm} km
                                      </strong>
                                    </span>
                                  )}
                                  {c.distanceToDropoffKm !== null && (
                                    <span>
                                      Drop-off:{" "}
                                      <strong className="text-zinc-800">
                                        {c.distanceToDropoffKm} km
                                      </strong>
                                    </span>
                                  )}
                                  {c.totalTripKm !== null && (
                                    <span>
                                      Total Trip:{" "}
                                      <strong className="text-blue-700">
                                        ~{c.totalTripKm} km
                                      </strong>
                                    </span>
                                  )}
                                  {c.ratingAvg > 0 && (
                                    <span className="inline-flex items-center gap-0.5 font-semibold text-amber-600">
                                      <Star className="h-3 w-3 fill-amber-400 text-amber-400" />
                                      {c.ratingAvg.toFixed(1)}
                                    </span>
                                  )}
                                  <span>
                                    Payout:{" "}
                                    <strong className="text-emerald-700">
                                      ₹{c.estimatedPayout}
                                    </strong>
                                  </span>
                                  <span className="text-[11px] font-semibold text-zinc-400">
                                    Score {c.score}
                                  </span>
                                </div>
                              </div>

                              <button
                                type="button"
                                disabled={
                                  busyKey !== null || isAssignedHere || atCapacity
                                }
                                onClick={() => handleManualAssign(c.profileId)}
                                className={`inline-flex shrink-0 items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold transition-colors disabled:opacity-55 ${
                                  isAssignedHere
                                    ? "border border-emerald-200 bg-emerald-50 text-emerald-700"
                                    : "border border-zinc-200 bg-white text-zinc-900 hover:border-blue-600 hover:bg-blue-600 hover:text-white"
                                }`}
                              >
                                {busyKey === c.profileId ? (
                                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                ) : isAssignedHere ? (
                                  <>
                                    <CheckCircle2 className="h-3.5 w-3.5" />
                                    Assigned
                                  </>
                                ) : atCapacity ? (
                                  "At Capacity"
                                ) : (
                                  "Assign Rider"
                                )}
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </>
              )}
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
