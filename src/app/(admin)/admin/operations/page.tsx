"use client";

import { useCallback, useEffect, useState } from "react";
import {
  AlertCircle,
  Briefcase,
  CheckCircle2,
  Loader2,
  Package,
  Search,
  ShieldAlert,
  Wrench,
} from "lucide-react";
import {
  AnimatedDropdown,
  type DropdownOption,
} from "@/components/ui/AnimatedDropdown";

interface AdminBookingRow {
  id: string;
  bookingNumber: string;
  serviceTitle: string;
  pricingType: string;
  businessName: string;
  customerName: string;
  customerEmail: string;
  technicianName: string | null;
  scheduledDate: string;
  scheduledSlot: string;
  totalAmount: number;
  platformCommissionAmount: number;
  paymentStatus: string;
  status: string;
  cancelledBy: string | null;
  cancellationReason: string;
  createdAt: string;
}

interface AdminOrderRow {
  id: string;
  orderNumber: string;
  businessName: string;
  customerName: string;
  customerEmail: string;
  itemCount: number;
  grandTotal: number;
  platformCommissionAmount: number;
  paymentMethod: string;
  paymentStatus: string;
  fulfillmentStatus: string;
  cancelledBy: string | null;
  cancellationReason: string;
  createdAt: string;
}

const BOOKING_STATUS_OPTIONS: DropdownOption[] = [
  { value: "all", label: "All Booking Statuses" },
  { value: "pending", label: "Pending" },
  { value: "confirmed", label: "Confirmed" },
  { value: "offer_sent", label: "Offer Sent" },
  { value: "assigned", label: "Assigned" },
  { value: "en_route", label: "En Route" },
  { value: "in_progress", label: "In Progress" },
  { value: "completed", label: "Completed" },
  { value: "cancelled", label: "Cancelled" },
];

const ORDER_STATUS_OPTIONS: DropdownOption[] = [
  { value: "all", label: "All Order Statuses" },
  { value: "pending", label: "Pending" },
  { value: "confirmed", label: "Confirmed" },
  { value: "packed", label: "Packed" },
  { value: "shipped", label: "Shipped" },
  { value: "delivered", label: "Delivered" },
  { value: "cancelled", label: "Cancelled" },
];

export default function AdminOperationsPage() {
  const [type, setType] = useState<"bookings" | "orders">("bookings");
  const [status, setStatus] = useState("all");
  const [q, setQ] = useState("");
  const [bookings, setBookings] = useState<AdminBookingRow[]>([]);
  const [orders, setOrders] = useState<AdminOrderRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [interveneId, setInterveneId] = useState<string | null>(null);
  const [interveneReason, setInterveneReason] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const loadData = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const params = new URLSearchParams({ type });
      if (status !== "all") params.set("status", status);
      if (q.trim()) params.set("q", q.trim());

      const res = await fetch(
        `/api/v1/admin/operations?${params.toString()}`,
        { cache: "no-store" }
      );
      const json = await res.json();
      if (!res.ok || !json.success) {
        setError(json.message || "Failed to load operations.");
        return;
      }

      if (type === "bookings") {
        setBookings(json.data.bookings || []);
      } else {
        setOrders(json.data.orders || []);
      }
    } catch {
      setError("Network error while loading operations.");
    } finally {
      setLoading(false);
    }
  }, [type, status, q]);

  useEffect(() => {
    const timer = setTimeout(loadData, 250);
    return () => clearTimeout(timer);
  }, [loadData]);

  async function handleForceCancel(
    entityType: "booking" | "order",
    entityId: string
  ) {
    setBusyId(entityId);
    setError("");
    setNotice("");
    try {
      const res = await fetch("/api/v1/admin/operations/intervene", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          entityType,
          entityId,
          reason: interveneReason.trim(),
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        setError(json.message || "Intervention failed.");
        return;
      }
      setNotice(json.data.message);
      setInterveneId(null);
      setInterveneReason("");
      await loadData();
    } catch {
      setError("Network error during admin intervention.");
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-zinc-950">
            Operations & Dispute Intervention
          </h1>
          <p className="mt-1 text-sm text-zinc-500">
            Monitor live marketplace bookings and product orders, and intervene
            on stuck or disputed transactions.
          </p>
        </div>

        <div className="flex gap-2">
          <button
            type="button"
            onClick={() => {
              setType("bookings");
              setStatus("all");
              setInterveneId(null);
            }}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold ${
              type === "bookings"
                ? "bg-blue-600 text-white"
                : "border border-zinc-200 bg-white text-zinc-700 hover:bg-zinc-50"
            }`}
          >
            <Briefcase className="h-3.5 w-3.5" />
            Service Bookings
          </button>
          <button
            type="button"
            onClick={() => {
              setType("orders");
              setStatus("all");
              setInterveneId(null);
            }}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold ${
              type === "orders"
                ? "bg-blue-600 text-white"
                : "border border-zinc-200 bg-white text-zinc-700 hover:bg-zinc-50"
            }`}
          >
            <Package className="h-3.5 w-3.5" />
            Product Orders
          </button>
        </div>
      </div>

      {/* Filters */}
      <div className="grid gap-3 rounded-xl border border-zinc-200 bg-white p-4 sm:grid-cols-2">
        <div className="relative">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-400" />
          <input
            type="text"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder={
              type === "bookings"
                ? "Search BK-... number or service title..."
                : "Search ORD-... or GRP-... number..."
            }
            className="w-full rounded-lg border border-zinc-300 bg-white py-2.5 pl-9 pr-3 text-sm focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
          />
        </div>

        <AnimatedDropdown
          options={
            type === "bookings" ? BOOKING_STATUS_OPTIONS : ORDER_STATUS_OPTIONS
          }
          value={status}
          onChange={setStatus}
        />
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
          Loading marketplace operations...
        </div>
      ) : type === "bookings" ? (
        bookings.length === 0 ? (
          <div className="rounded-xl border border-dashed border-zinc-300 bg-white p-12 text-center text-sm text-zinc-500">
            No service bookings found for this filter.
          </div>
        ) : (
          <div className="space-y-3">
            {bookings.map((b) => {
              const canIntervene =
                b.status !== "completed" && b.status !== "cancelled";
              const isOpen = interveneId === b.id;
              const isBusy = busyId === b.id;

              return (
                <div
                  key={b.id}
                  className="rounded-xl border border-zinc-200 bg-white p-5"
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono text-xs font-bold text-zinc-600">
                          {b.bookingNumber}
                        </span>
                        <span
                          className={`rounded px-2 py-0.5 text-[10px] font-bold uppercase ${
                            b.status === "completed"
                              ? "bg-emerald-100 text-emerald-700"
                              : b.status === "cancelled"
                              ? "bg-red-100 text-red-700"
                              : "bg-blue-50 text-blue-700"
                          }`}
                        >
                          {b.status.replace(/_/g, " ")}
                        </span>
                        <span className="rounded bg-zinc-100 px-2 py-0.5 text-[10px] font-semibold uppercase text-zinc-600">
                          {b.pricingType}
                        </span>
                      </div>
                      <h3 className="mt-1 text-base font-bold text-zinc-950">
                        {b.serviceTitle}
                      </h3>
                      <p className="mt-0.5 text-xs text-zinc-500">
                        Business:{" "}
                        <strong className="text-zinc-800">
                          {b.businessName}
                        </strong>{" "}
                        · Customer:{" "}
                        <strong className="text-zinc-800">
                          {b.customerName}
                        </strong>{" "}
                        ({b.customerEmail})
                      </p>
                      <p className="mt-1 flex flex-wrap items-center gap-3 text-xs text-zinc-500">
                        <span>
                          Slot: {b.scheduledDate} · {b.scheduledSlot}
                        </span>
                        {b.technicianName && (
                          <span className="inline-flex items-center gap-1 text-emerald-700">
                            <Wrench className="h-3 w-3" />
                            Tech: {b.technicianName}
                          </span>
                        )}
                      </p>
                    </div>

                    <div className="text-right">
                      <p className="text-base font-extrabold text-zinc-950">
                        ₹{b.totalAmount.toLocaleString("en-IN")}
                      </p>
                      <p className="text-[11px] text-emerald-700">
                        Fee: ₹
                        {b.platformCommissionAmount.toLocaleString("en-IN")}
                      </p>
                    </div>
                  </div>

                  {b.cancellationReason && (
                    <p className="mt-2.5 text-xs text-red-600">
                      <strong>Cancellation ({b.cancelledBy}):</strong>{" "}
                      {b.cancellationReason}
                    </p>
                  )}

                  {isOpen ? (
                    <div className="mt-4 rounded-xl border border-red-200 bg-red-50/70 p-3.5">
                      <label className="mb-1.5 block text-xs font-semibold text-red-900">
                        Dispute / force-cancellation reason (notifies both
                        customer and business; frees technician if in progress)
                      </label>
                      <input
                        type="text"
                        value={interveneReason}
                        onChange={(e) => setInterveneReason(e.target.value)}
                        placeholder="e.g., Customer reported technician no-show after 24h"
                        className="w-full rounded-lg border border-red-200 bg-white px-3 py-2 text-xs focus:outline-none"
                      />
                      <div className="mt-2.5 flex justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            setInterveneId(null);
                            setInterveneReason("");
                          }}
                          className="rounded-lg border border-zinc-200 bg-white px-3 py-1.5 text-xs font-semibold text-zinc-700"
                        >
                          Cancel
                        </button>
                        <button
                          type="button"
                          disabled={isBusy || interveneReason.trim().length < 5}
                          onClick={() => handleForceCancel("booking", b.id)}
                          className="rounded-lg bg-red-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-red-700 disabled:opacity-60"
                        >
                          Confirm Force-Cancel
                        </button>
                      </div>
                    </div>
                  ) : (
                    canIntervene && (
                      <div className="mt-4 flex justify-end border-t border-zinc-100 pt-3">
                        <button
                          type="button"
                          onClick={() => {
                            setInterveneId(b.id);
                            setInterveneReason("");
                          }}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-red-200 bg-white px-3 py-1.5 text-xs font-semibold text-red-600 hover:bg-red-50"
                        >
                          <ShieldAlert className="h-3.5 w-3.5" />
                          Force-Cancel Booking
                        </button>
                      </div>
                    )
                  )}
                </div>
              );
            })}
          </div>
        )
      ) : orders.length === 0 ? (
        <div className="rounded-xl border border-dashed border-zinc-300 bg-white p-12 text-center text-sm text-zinc-500">
          No product orders found for this filter.
        </div>
      ) : (
        <div className="space-y-3">
          {orders.map((o) => {
            const canIntervene =
              o.fulfillmentStatus !== "delivered" &&
              o.fulfillmentStatus !== "cancelled";
            const isOpen = interveneId === o.id;
            const isBusy = busyId === o.id;

            return (
              <div
                key={o.id}
                className="rounded-xl border border-zinc-200 bg-white p-5"
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-xs font-bold text-zinc-600">
                        {o.orderNumber}
                      </span>
                      <span
                        className={`rounded px-2 py-0.5 text-[10px] font-bold uppercase ${
                          o.fulfillmentStatus === "delivered"
                            ? "bg-emerald-100 text-emerald-700"
                            : o.fulfillmentStatus === "cancelled"
                            ? "bg-red-100 text-red-700"
                            : "bg-blue-50 text-blue-700"
                        }`}
                      >
                        {o.fulfillmentStatus}
                      </span>
                      <span className="rounded bg-zinc-100 px-2 py-0.5 text-[10px] font-semibold uppercase text-zinc-600">
                        {o.paymentMethod} · {o.paymentStatus}
                      </span>
                    </div>
                    <p className="mt-1.5 text-xs text-zinc-600">
                      Seller:{" "}
                      <strong className="text-zinc-900">
                        {o.businessName}
                      </strong>{" "}
                      · Buyer:{" "}
                      <strong className="text-zinc-900">
                        {o.customerName}
                      </strong>{" "}
                      ({o.customerEmail}) · {o.itemCount} item
                      {o.itemCount === 1 ? "" : "s"}
                    </p>
                    <p className="mt-0.5 text-[11px] text-zinc-400">
                      Ordered {new Date(o.createdAt).toLocaleString()}
                    </p>
                  </div>

                  <div className="text-right">
                    <p className="text-base font-extrabold text-zinc-950">
                      ₹{o.grandTotal.toLocaleString("en-IN")}
                    </p>
                    <p className="text-[11px] text-emerald-700">
                      Fee: ₹{o.platformCommissionAmount.toLocaleString("en-IN")}
                    </p>
                  </div>
                </div>

                {o.cancellationReason && (
                  <p className="mt-2.5 text-xs text-red-600">
                    <strong>Cancellation ({o.cancelledBy}):</strong>{" "}
                    {o.cancellationReason}
                  </p>
                )}

                {isOpen ? (
                  <div className="mt-4 rounded-xl border border-red-200 bg-red-50/70 p-3.5">
                    <label className="mb-1.5 block text-xs font-semibold text-red-900">
                      Dispute cancellation reason (restocks seller inventory and
                      voids unpaid invoice)
                    </label>
                    <input
                      type="text"
                      value={interveneReason}
                      onChange={(e) => setInterveneReason(e.target.value)}
                      placeholder="e.g., Seller failed to dispatch within SLA window"
                      className="w-full rounded-lg border border-red-200 bg-white px-3 py-2 text-xs focus:outline-none"
                    />
                    <div className="mt-2.5 flex justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          setInterveneId(null);
                          setInterveneReason("");
                        }}
                        className="rounded-lg border border-zinc-200 bg-white px-3 py-1.5 text-xs font-semibold text-zinc-700"
                      >
                        Cancel
                      </button>
                      <button
                        type="button"
                        disabled={isBusy || interveneReason.trim().length < 5}
                        onClick={() => handleForceCancel("order", o.id)}
                        className="rounded-lg bg-red-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-red-700 disabled:opacity-60"
                      >
                        Confirm Force-Cancel & Restock
                      </button>
                    </div>
                  </div>
                ) : (
                  canIntervene && (
                    <div className="mt-4 flex justify-end border-t border-zinc-100 pt-3">
                      <button
                        type="button"
                        onClick={() => {
                          setInterveneId(o.id);
                          setInterveneReason("");
                        }}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-red-200 bg-white px-3 py-1.5 text-xs font-semibold text-red-600 hover:bg-red-50"
                      >
                        <ShieldAlert className="h-3.5 w-3.5" />
                        Force-Cancel Order
                      </button>
                    </div>
                  )
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
