"use client";

import { useCallback, useEffect, useState } from "react";
import {
  AlertCircle,
  CheckCircle2,
  ExternalLink,
  Loader2,
  MapPin,
  Navigation,
  PackageCheck,
  Phone,
  RefreshCw,
  Store,
  Truck,
} from "lucide-react";

interface DeliveryOrderItem {
  id: string;
  orderNumber: string;
  fulfillmentStatus: string;
  deliveryStatus:
    | "assigned"
    | "accepted"
    | "picked_up"
    | "out_for_delivery"
    | "delivered";
  deliveryDistanceKm: number;
  deliveryPayoutAmount: number;
  paymentMethod: string;
  paymentStatus: string;
  grandTotal: number;
  items: Array<{ title: string; quantity: number; unit: string }>;
  customerNotes: string;
  pickup: {
    businessName: string;
    phone: string;
    address: string;
    coords: { lat: number; lng: number } | null;
  };
  dropoff: {
    customerName: string;
    phone: string;
    address: string;
    pincode: string;
    coords: { lat: number; lng: number } | null;
  };
  deliveredAt: string | null;
  createdAt: string;
}

function buildMapsUrl(
  address: string,
  coords: { lat: number; lng: number } | null
): string {
  const dest = coords ? `${coords.lat},${coords.lng}` : address;
  return `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(
    dest
  )}`;
}

export default function DeliveryOrdersPage() {
  const [scope, setScope] = useState<"active" | "completed">("active");
  const [orders, setOrders] = useState<DeliveryOrderItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyOrderId, setBusyOrderId] = useState<string | null>(null);
  const [otpInputs, setOtpInputs] = useState<Record<string, string>>({});
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const loadOrders = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const res = await fetch(`/api/v1/delivery/orders?scope=${scope}`, {
        cache: "no-store",
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        setError(json.message || "Could not load deliveries.");
        return;
      }
      setOrders(json.data.orders || []);
    } catch {
      setError("Network error while loading deliveries.");
    } finally {
      setLoading(false);
    }
  }, [scope]);

  useEffect(() => {
    loadOrders();
  }, [loadOrders]);

  async function handleProgress(
    orderId: string,
    action:
      | "accept"
      | "mark_picked_up"
      | "mark_out_for_delivery"
      | "complete_delivery"
  ) {
    setBusyOrderId(orderId);
    setError("");
    setNotice("");
    try {
      const res = await fetch(`/api/v1/delivery/orders/${orderId}/progress`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action,
          otp: action === "complete_delivery" ? otpInputs[orderId] || "" : "",
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        setError(json.message || "Could not update delivery status.");
        return;
      }
      setNotice(json.data.message);
      await loadOrders();
    } catch {
      setError("Network error while updating delivery.");
    } finally {
      setBusyOrderId(null);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-zinc-950">
            My Deliveries
          </h1>
          <p className="mt-1 text-sm text-zinc-500">
            Navigate to store pickup, deliver to the customer, and collect the
            4-digit Delivery OTP for instant wallet credit.
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <div className="inline-flex rounded-xl border border-zinc-200 bg-white p-1">
            {(["active", "completed"] as const).map((tab) => (
              <button
                key={tab}
                type="button"
                onClick={() => setScope(tab)}
                className={`rounded-lg px-4 py-1.5 text-xs font-semibold capitalize transition-colors ${
                  scope === tab
                    ? "bg-blue-600 text-white"
                    : "text-zinc-600 hover:text-zinc-950"
                }`}
              >
                {tab}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={loadOrders}
            className="inline-flex items-center gap-1.5 rounded-xl border border-zinc-200 bg-white px-3.5 py-2 text-xs font-semibold text-zinc-700 hover:bg-zinc-50"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            Refresh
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

      {loading ? (
        <div className="flex items-center justify-center py-20 text-sm text-zinc-500">
          <Loader2 className="mr-2 h-4 w-4 animate-spin text-blue-600" />
          Loading delivery queue...
        </div>
      ) : orders.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-zinc-300 bg-white p-14 text-center">
          <Truck className="mx-auto h-8 w-8 text-zinc-400" />
          <p className="mt-3 text-sm font-bold text-zinc-900">
            No {scope} deliveries right now
          </p>
          <p className="mt-1 text-xs text-zinc-500">
            {scope === "active"
              ? "Stay Online on your Dashboard to receive nearby product orders."
              : "Completed deliveries and payouts will appear here."}
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {orders.map((order) => {
            const busy = busyOrderId === order.id;

            return (
              <div
                key={order.id}
                className="rounded-2xl border border-zinc-200 bg-white p-5 sm:p-6"
              >
                {/* Top Header */}
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-zinc-100 pb-4">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-sm font-extrabold text-zinc-950">
                      {order.orderNumber}
                    </span>
                    <span className="rounded-full bg-blue-50 px-2.5 py-0.5 text-[10px] font-bold uppercase text-blue-700">
                      {order.deliveryStatus.replace(/_/g, " ")}
                    </span>
                    {order.deliveryDistanceKm > 0 && (
                      <span className="rounded-full bg-zinc-100 px-2.5 py-0.5 text-[10px] font-semibold text-zinc-700">
                        ~{order.deliveryDistanceKm} km
                      </span>
                    )}
                  </div>

                  <div className="flex items-center gap-3 text-xs">
                    <span className="rounded-lg bg-emerald-50 px-2.5 py-1 font-bold text-emerald-700">
                      Your Payout: ₹{order.deliveryPayoutAmount}
                    </span>
                    <span className="font-semibold text-zinc-700">
                      {order.paymentMethod === "cod"
                        ? `Collect COD: ₹${order.grandTotal.toLocaleString("en-IN")}`
                        : "Prepaid Online"}
                    </span>
                  </div>
                </div>

                {/* Pickup & Dropoff Cards */}
                <div className="mt-4 grid gap-4 md:grid-cols-2">
                  <div className="rounded-xl border border-zinc-200/80 bg-slate-50/70 p-4 text-xs">
                    <div className="flex items-center justify-between">
                      <span className="inline-flex items-center gap-1.5 font-bold uppercase tracking-wider text-zinc-500">
                        <Store className="h-3.5 w-3.5 text-blue-600" />
                        1. Store Pickup
                      </span>
                      <a
                        href={buildMapsUrl(
                          order.pickup.address,
                          order.pickup.coords
                        )}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 font-semibold text-blue-600 hover:text-blue-700"
                      >
                        <Navigation className="h-3 w-3" />
                        Navigate
                        <ExternalLink className="h-3 w-3" />
                      </a>
                    </div>
                    <p className="mt-2 text-sm font-bold text-zinc-950">
                      {order.pickup.businessName}
                    </p>
                    <p className="mt-1 text-zinc-600">{order.pickup.address}</p>
                    {order.pickup.phone && (
                      <a
                        href={`tel:${order.pickup.phone}`}
                        className="mt-2 inline-flex items-center gap-1 font-semibold text-zinc-800 hover:text-blue-600"
                      >
                        <Phone className="h-3 w-3" />
                        {order.pickup.phone}
                      </a>
                    )}
                  </div>

                  <div className="rounded-xl border border-zinc-200/80 bg-slate-50/70 p-4 text-xs">
                    <div className="flex items-center justify-between">
                      <span className="inline-flex items-center gap-1.5 font-bold uppercase tracking-wider text-zinc-500">
                        <MapPin className="h-3.5 w-3.5 text-emerald-600" />
                        2. Customer Drop-off
                      </span>
                      <a
                        href={buildMapsUrl(
                          order.dropoff.address,
                          order.dropoff.coords
                        )}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 font-semibold text-blue-600 hover:text-blue-700"
                      >
                        <Navigation className="h-3 w-3" />
                        Navigate
                        <ExternalLink className="h-3 w-3" />
                      </a>
                    </div>
                    <p className="mt-2 text-sm font-bold text-zinc-950">
                      {order.dropoff.customerName}
                    </p>
                    <p className="mt-1 text-zinc-600">{order.dropoff.address}</p>
                    {order.dropoff.phone && (
                      <a
                        href={`tel:${order.dropoff.phone}`}
                        className="mt-2 inline-flex items-center gap-1 font-semibold text-zinc-800 hover:text-blue-600"
                      >
                        <Phone className="h-3 w-3" />
                        {order.dropoff.phone}
                      </a>
                    )}
                  </div>
                </div>

                {/* Items Summary */}
                <div className="mt-3 flex flex-wrap gap-2 text-xs text-zinc-600">
                  {order.items.map((item, idx) => (
                    <span
                      key={idx}
                      className="rounded-lg border border-zinc-200 bg-white px-2.5 py-1 font-medium"
                    >
                      {item.quantity}× {item.title}
                    </span>
                  ))}
                </div>

                {/* Action Bar */}
                {scope === "active" && (
                  <div className="mt-4 flex flex-wrap items-center justify-end gap-3 border-t border-zinc-100 pt-4">
                    {order.deliveryStatus === "assigned" && (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => handleProgress(order.id, "accept")}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-4 py-2.5 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-60"
                      >
                        {busy && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                        Accept Delivery
                      </button>
                    )}

                    {(order.deliveryStatus === "assigned" ||
                      order.deliveryStatus === "accepted") && (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => handleProgress(order.id, "mark_picked_up")}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-zinc-900 px-4 py-2.5 text-xs font-semibold text-white hover:bg-zinc-800 disabled:opacity-60"
                      >
                        {busy && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                        Mark Picked Up
                      </button>
                    )}

                    {order.deliveryStatus === "picked_up" && (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() =>
                          handleProgress(order.id, "mark_out_for_delivery")
                        }
                        className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-4 py-2.5 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-60"
                      >
                        {busy && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                        Start Out for Delivery
                      </button>
                    )}

                    {(order.deliveryStatus === "picked_up" ||
                      order.deliveryStatus === "out_for_delivery") && (
                      <div className="flex flex-wrap items-center gap-2">
                        <input
                          type="text"
                          inputMode="numeric"
                          maxLength={4}
                          value={otpInputs[order.id] || ""}
                          onChange={(e) =>
                            setOtpInputs((prev) => ({
                              ...prev,
                              [order.id]: e.target.value
                                .replace(/\D/g, "")
                                .slice(0, 4),
                            }))
                          }
                          placeholder="4-digit OTP"
                          className="w-32 rounded-xl border border-zinc-300 bg-white px-3 py-2 text-center font-mono text-sm font-bold tracking-widest text-zinc-950 focus:border-emerald-600 focus:outline-none"
                        />
                        <button
                          type="button"
                          disabled={
                            busy || (otpInputs[order.id] || "").length < 4
                          }
                          onClick={() =>
                            handleProgress(order.id, "complete_delivery")
                          }
                          className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2.5 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-60"
                        >
                          {busy ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          ) : (
                            <PackageCheck className="h-3.5 w-3.5" />
                          )}
                          Verify OTP &amp; Deliver
                        </button>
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
