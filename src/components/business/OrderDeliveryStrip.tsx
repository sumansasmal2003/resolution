"use client";

import { useState } from "react";
import {
  Bike,
  CheckCircle2,
  Loader2,
  Navigation,
  Phone,
  Radar,
  Zap,
} from "lucide-react";

export interface OrderDeliveryInfo {
  id: string;
  orderNumber: string;
  fulfillmentStatus: string;
  deliveryStatus?: string;
  deliveryDistanceKm?: number;
  deliveryPayoutAmount?: number;
  deliveryPartner?: {
    profileId: string;
    name: string;
    phone: string;
    vehicleType?: string;
    vehicleNumber?: string;
  } | null;
}

interface OrderDeliveryStripProps {
  businessId: string;
  order: OrderDeliveryInfo;
  onOpenSmartDispatch: (orderId: string) => void;
  onDispatched: (message: string) => void;
  onError: (message: string) => void;
}

function statusPillClass(status: string): string {
  switch (status) {
    case "delivered":
      return "bg-emerald-50 text-emerald-700 border-emerald-200";
    case "out_for_delivery":
    case "picked_up":
      return "bg-blue-50 text-blue-700 border-blue-200";
    case "assigned":
    case "accepted":
      return "bg-indigo-50 text-indigo-700 border-indigo-200";
    default:
      return "bg-amber-50 text-amber-700 border-amber-200";
  }
}

export function OrderDeliveryStrip({
  businessId,
  order,
  onOpenSmartDispatch,
  onDispatched,
  onError,
}: OrderDeliveryStripProps) {
  const [autoBusy, setAutoBusy] = useState(false);

  if (order.fulfillmentStatus === "cancelled") {
    return null;
  }

  const deliveryStatus = order.deliveryStatus || "unassigned";
  const isDelivered =
    order.fulfillmentStatus === "delivered" || deliveryStatus === "delivered";
  const isInTransit =
    deliveryStatus === "picked_up" || deliveryStatus === "out_for_delivery";
  const canAssignOrReassign = !isDelivered && !isInTransit;

  async function handleQuickAutoAssign() {
    setAutoBusy(true);
    try {
      const res = await fetch(
        `/api/v1/business/${businessId}/orders/${order.id}/dispatch`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ mode: "auto" }),
        }
      );
      const json = await res.json();
      if (!res.ok || !json.success) {
        onError(
          json.message ||
            "No online rider matched automatically. Click 'Pick Rider' to assign manually."
        );
        return;
      }
      onDispatched(json.data.message);
    } catch {
      onError("Network error while running smart auto-dispatch.");
    } finally {
      setAutoBusy(false);
    }
  }

  return (
    <div className="mt-3 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-zinc-200/80 bg-slate-50/80 px-3.5 py-2.5">
      <div className="min-w-0 flex-1 space-y-1">
        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-1 text-[11px] font-bold text-zinc-700">
            <Bike className="h-3.5 w-3.5 text-blue-600" />
            Hyperlocal Delivery
          </span>
          <span
            className={`rounded-full border px-2 py-0.5 text-[10px] font-bold uppercase ${statusPillClass(
              deliveryStatus
            )}`}
          >
            {deliveryStatus.replace(/_/g, " ")}
          </span>
          {order.deliveryDistanceKm && order.deliveryDistanceKm > 0 ? (
            <span className="inline-flex items-center gap-1 text-[11px] font-medium text-zinc-500">
              <Navigation className="h-3 w-3 text-blue-600" />~
              {order.deliveryDistanceKm} km
            </span>
          ) : null}
          {order.deliveryPayoutAmount && order.deliveryPayoutAmount > 0 ? (
            <span className="text-[11px] font-semibold text-emerald-700">
              Rider Payout: ₹{order.deliveryPayoutAmount}
            </span>
          ) : null}
        </div>

        {order.deliveryPartner ? (
          <div className="flex flex-wrap items-center gap-2 text-xs text-zinc-600">
            <span className="font-semibold text-zinc-900">
              {order.deliveryPartner.name}
            </span>
            {order.deliveryPartner.phone && (
              <a
                href={`tel:${order.deliveryPartner.phone}`}
                className="inline-flex items-center gap-1 font-medium text-blue-600 hover:text-blue-700"
              >
                <Phone className="h-3 w-3" />
                {order.deliveryPartner.phone}
              </a>
            )}
            {order.deliveryPartner.vehicleNumber && (
              <span className="rounded bg-white px-1.5 py-0.5 font-mono text-[10px] font-semibold text-zinc-600 ring-1 ring-zinc-200">
                {order.deliveryPartner.vehicleNumber}
              </span>
            )}
          </div>
        ) : (
          <p className="text-[11px] text-zinc-500">
            No fleet partner assigned yet. Use smart location dispatch to assign
            the nearest rider.
          </p>
        )}
      </div>

      <div className="flex shrink-0 flex-wrap items-center gap-2">
        {canAssignOrReassign && !order.deliveryPartner && (
          <button
            type="button"
            disabled={autoBusy}
            onClick={handleQuickAutoAssign}
            className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-blue-700 disabled:opacity-60"
          >
            {autoBusy ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Zap className="h-3.5 w-3.5" />
            )}
            Auto-Assign Nearest
          </button>
        )}

        {canAssignOrReassign && (
          <button
            type="button"
            disabled={autoBusy}
            onClick={() => onOpenSmartDispatch(order.id)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-200 bg-white px-3 py-1.5 text-xs font-semibold text-zinc-800 transition-colors hover:border-blue-300 hover:bg-blue-50/50 hover:text-blue-700 disabled:opacity-60"
          >
            <Radar className="h-3.5 w-3.5 text-blue-600" />
            {order.deliveryPartner ? "Reassign Rider" : "Pick Rider"}
          </button>
        )}

        {isInTransit && (
          <span className="inline-flex items-center gap-1 rounded-lg bg-blue-50 px-2.5 py-1 text-[11px] font-semibold text-blue-700">
            In Transit · OTP Pending
          </span>
        )}

        {isDelivered && (
          <span className="inline-flex items-center gap-1 rounded-lg bg-emerald-50 px-2.5 py-1 text-[11px] font-semibold text-emerald-700">
            <CheckCircle2 className="h-3.5 w-3.5" />
            Completed
          </span>
        )}
      </div>
    </div>
  );
}
