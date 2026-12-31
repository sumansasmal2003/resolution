"use client";

import {
  Suspense,
  useCallback,
  useEffect,
  useMemo,
  useState,
  type FormEvent,
} from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { AnimatePresence, motion } from "framer-motion";
import {
  AlertCircle,
  Bike,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  Eye,
  EyeOff,
  FileText,
  KeyRound,
  Loader2,
  MapPin,
  Package,
  PackageCheck,
  Phone,
  RefreshCw,
  Search,
  ShieldCheck,
  ShoppingBag,
  Star,
  Store,
  Truck,
  X,
  XCircle,
} from "lucide-react";
import {
  AnimatedDropdown,
  type DropdownOption,
} from "@/components/ui/AnimatedDropdown";

interface OrderLineItem {
  productId?: string;
  title: string;
  sku?: string;
  unit?: string;
  quantity: number;
  unitPrice: number;
  taxRate: number;
  taxAmount: number;
  lineTotal: number;
}

interface CustomerOrder {
  id: string;
  orderGroupId: string;
  orderNumber: string;
  items: OrderLineItem[];
  shippingAddress: {
    line1: string;
    line2?: string;
    city: string;
    state: string;
    pincode: string;
  };
  pricing: {
    subtotal: number;
    taxTotal: number;
    shippingFee: number;
    grandTotal: number;
  };
  paymentMethod: "cod" | "online";
  paymentStatus: "unpaid" | "paid" | "refunded";
  fulfillmentStatus:
    | "pending"
    | "confirmed"
    | "packed"
    | "shipped"
    | "delivered"
    | "cancelled";
  deliveryStatus?:
    | "unassigned"
    | "assigned"
    | "accepted"
    | "picked_up"
    | "out_for_delivery"
    | "delivered";
  deliveryDistanceKm?: number;
  deliveryOtp?: string;
  deliveryPartner?: {
    name: string;
    phone: string;
  } | null;
  trackingNumber?: string;
  courierName?: string;
  cancellationReason?: string;
  pickedUpAt?: string | null;
  outForDeliveryAt?: string | null;
  deliveredAt?: string | null;
  createdAt: string;
  business: {
    name: string;
    contactPhone: string;
  };
  invoice: {
    id: string;
    invoiceNumber: string;
    status: string;
  } | null;
}

interface ExistingOrderReview {
  id: string;
  sourceId: string;
  businessRating: number;
  tags: string[];
  comment: string;
  businessReply?: string;
}

const FILTER_OPTIONS: DropdownOption[] = [
  { value: "all", label: "All Orders" },
  { value: "active", label: "Active & In Transit" },
  { value: "out_for_delivery", label: "Out for Delivery" },
  { value: "delivered", label: "Delivered" },
  { value: "cancelled", label: "Cancelled" },
];

const ORDER_REVIEW_TAGS = [
  "Fast Delivery",
  "Well Packaged",
  "Genuine Product",
  "Polite Rider",
  "Great Value",
  "Accurate Description",
];

const DELIVERY_STEPS = [
  { key: "placed", label: "Order Placed" },
  { key: "prepared", label: "Confirmed / Packed" },
  { key: "assigned", label: "Rider Assigned" },
  { key: "out", label: "Out for Delivery" },
  { key: "delivered", label: "Delivered" },
] as const;

function computeProgressStep(order: CustomerOrder): number {
  if (
    order.fulfillmentStatus === "delivered" ||
    order.deliveryStatus === "delivered"
  ) {
    return 4;
  }
  if (order.deliveryStatus === "out_for_delivery") return 3;
  if (
    order.deliveryStatus === "picked_up" ||
    order.deliveryStatus === "accepted" ||
    order.deliveryStatus === "assigned" ||
    order.fulfillmentStatus === "shipped"
  ) {
    return 2;
  }
  if (
    order.fulfillmentStatus === "confirmed" ||
    order.fulfillmentStatus === "packed"
  ) {
    return 1;
  }
  return 0;
}

function getDeliveryStageBadge(order: CustomerOrder): {
  label: string;
  className: string;
} {
  if (order.fulfillmentStatus === "cancelled") {
    return {
      label: "Cancelled",
      className: "border-red-200 bg-red-50 text-red-700",
    };
  }
  if (
    order.fulfillmentStatus === "delivered" ||
    order.deliveryStatus === "delivered"
  ) {
    return {
      label: "Delivered",
      className: "border-emerald-200 bg-emerald-50 text-emerald-700",
    };
  }
  if (order.deliveryStatus === "out_for_delivery") {
    return {
      label: "Out for Delivery",
      className: "border-blue-200 bg-blue-50 text-blue-700",
    };
  }
  if (order.deliveryStatus === "picked_up") {
    return {
      label: "Picked Up by Rider",
      className: "border-indigo-200 bg-indigo-50 text-indigo-700",
    };
  }
  if (
    order.deliveryStatus === "assigned" ||
    order.deliveryStatus === "accepted"
  ) {
    return {
      label:
        order.deliveryStatus === "accepted"
          ? "Rider Headed to Store"
          : "Rider Assigned",
      className: "border-sky-200 bg-sky-50 text-sky-700",
    };
  }
  if (order.fulfillmentStatus === "shipped") {
    return {
      label: "Shipped",
      className: "border-blue-200 bg-blue-50 text-blue-700",
    };
  }
  if (order.fulfillmentStatus === "packed") {
    return {
      label: "Packed & Ready",
      className: "border-indigo-200 bg-indigo-50 text-indigo-700",
    };
  }
  if (order.fulfillmentStatus === "confirmed") {
    return {
      label: "Confirmed",
      className: "border-sky-200 bg-sky-50 text-sky-700",
    };
  }
  return {
    label: "Pending Confirmation",
    className: "border-amber-200 bg-amber-50 text-amber-700",
  };
}

function CustomerOrdersContent() {
  const searchParams = useSearchParams();
  const placedGroupId = searchParams.get("placed") || "";

  const [orders, setOrders] = useState<CustomerOrder[]>([]);
  const [reviewsByOrder, setReviewsByOrder] = useState<
    Record<string, ExistingOrderReview>
  >({});
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [statusFilter, setStatusFilter] = useState("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState(
    placedGroupId
      ? `Order group ${placedGroupId} placed successfully! Your invoice has been emailed and your 4-digit Delivery OTP is ready below.`
      : ""
  );

  // OTP visibility & copy feedback per order
  const [hiddenOtpMap, setHiddenOtpMap] = useState<Record<string, boolean>>({});
  const [copiedOtpOrderId, setCopiedOtpOrderId] = useState<string | null>(null);

  // Review Modal State
  const [reviewOrder, setReviewOrder] = useState<CustomerOrder | null>(null);
  const [reviewRating, setReviewRating] = useState(5);
  const [reviewTags, setReviewTags] = useState<string[]>([]);
  const [reviewComment, setReviewComment] = useState("");
  const [submittingReview, setSubmittingReview] = useState(false);
  const [reviewError, setReviewError] = useState("");

  const loadData = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    else setRefreshing(true);

    try {
      const [ordersRes, reviewsRes] = await Promise.all([
        fetch("/api/v1/customer/orders", { cache: "no-store" }),
        fetch("/api/v1/customer/reviews", { cache: "no-store" }),
      ]);

      const [ordersJson, reviewsJson] = await Promise.all([
        ordersRes.json(),
        reviewsRes.json(),
      ]);

      if (!ordersRes.ok || !ordersJson.success) {
        if (!silent) {
          setError(ordersJson.message || "Failed to load your orders.");
        }
        return;
      }

      setOrders(
        Array.isArray(ordersJson.data?.orders) ? ordersJson.data.orders : []
      );
      setError("");

      if (reviewsRes.ok && reviewsJson.success) {
        const map: Record<string, ExistingOrderReview> = {};
        for (const rev of reviewsJson.data?.reviews ?? []) {
          if (rev.sourceType === "order") {
            map[rev.sourceId] = rev;
          }
        }
        setReviewsByOrder(map);
      }
    } catch {
      if (!silent) setError("Network error while loading your orders.");
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    loadData(false);
  }, [loadData]);

  // Live 30s background polling whenever the customer has an active order
  const hasActiveOrders = useMemo(
    () =>
      orders.some(
        (o) =>
          o.fulfillmentStatus !== "delivered" &&
          o.fulfillmentStatus !== "cancelled"
      ),
    [orders]
  );

  useEffect(() => {
    if (!hasActiveOrders) return;
    const timer = setInterval(() => {
      loadData(true);
    }, 30000);
    return () => clearInterval(timer);
  }, [hasActiveOrders, loadData]);

  const kpis = useMemo(() => {
    const active = orders.filter(
      (o) =>
        o.fulfillmentStatus !== "delivered" &&
        o.fulfillmentStatus !== "cancelled"
    ).length;
    const outForDelivery = orders.filter(
      (o) => o.deliveryStatus === "out_for_delivery"
    ).length;
    const delivered = orders.filter(
      (o) => o.fulfillmentStatus === "delivered"
    ).length;
    const totalSpent = orders
      .filter((o) => o.fulfillmentStatus !== "cancelled")
      .reduce((sum, o) => sum + (o.pricing?.grandTotal || 0), 0);

    return { active, outForDelivery, delivered, totalSpent };
  }, [orders]);

  const filteredOrders = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return orders.filter((o) => {
      if (
        statusFilter === "active" &&
        (o.fulfillmentStatus === "delivered" ||
          o.fulfillmentStatus === "cancelled")
      ) {
        return false;
      }
      if (
        statusFilter === "out_for_delivery" &&
        o.deliveryStatus !== "out_for_delivery"
      ) {
        return false;
      }
      if (statusFilter === "delivered" && o.fulfillmentStatus !== "delivered") {
        return false;
      }
      if (statusFilter === "cancelled" && o.fulfillmentStatus !== "cancelled") {
        return false;
      }

      if (!q) return true;
      const haystack = [
        o.orderNumber,
        o.business.name,
        o.deliveryPartner?.name ?? "",
        o.shippingAddress.city,
        o.shippingAddress.pincode,
        ...o.items.map((i) => i.title),
      ]
        .join(" ")
        .toLowerCase();
      return haystack.includes(q);
    });
  }, [orders, statusFilter, searchQuery]);

  function handleCopyOtp(orderId: string, otp: string) {
    if (typeof navigator === "undefined" || !otp) return;
    navigator.clipboard.writeText(otp).then(() => {
      setCopiedOtpOrderId(orderId);
      setTimeout(() => setCopiedOtpOrderId(null), 2000);
    });
  }

  function openReviewModal(order: CustomerOrder) {
    setReviewOrder(order);
    setReviewRating(5);
    setReviewTags([]);
    setReviewComment("");
    setReviewError("");
  }

  function toggleReviewTag(tag: string) {
    setReviewTags((prev) =>
      prev.includes(tag)
        ? prev.filter((t) => t !== tag)
        : prev.length < 6
        ? [...prev, tag]
        : prev
    );
  }

  async function handleSubmitReview(e: FormEvent) {
    e.preventDefault();
    if (!reviewOrder) return;
    setReviewError("");
    setSubmittingReview(true);

    try {
      const res = await fetch("/api/v1/customer/reviews", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          sourceType: "order",
          sourceId: reviewOrder.id,
          businessRating: reviewRating,
          tags: reviewTags,
          comment: reviewComment.trim(),
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        setReviewError(json.message || "Could not publish your review.");
        return;
      }

      setNotice(
        json.data?.message ||
          `Thank you for reviewing order ${reviewOrder.orderNumber}!`
      );
      setReviewOrder(null);
      await loadData(true);
    } catch {
      setReviewError("Network error while submitting review.");
    } finally {
      setSubmittingReview(false);
    }
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-zinc-950">
            My Product Orders &amp; Delivery Tracking
          </h1>
          <p className="mt-1 text-sm text-zinc-500">
            Track real-time delivery status, contact your assigned delivery
            partner, and access your 4-digit Delivery OTP.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            disabled={refreshing}
            onClick={() => loadData(true)}
            className="inline-flex items-center gap-1.5 rounded-xl border border-zinc-200 bg-white px-3.5 py-2.5 text-xs font-semibold text-zinc-700 hover:bg-zinc-50 disabled:opacity-60"
          >
            <RefreshCw
              className={`h-3.5 w-3.5 ${
                refreshing ? "animate-spin text-blue-600" : ""
              }`}
            />
            Refresh Status
          </button>

          <Link
            href="/customer/products"
            className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-4 py-2.5 text-xs font-semibold text-white transition-colors hover:bg-blue-700"
          >
            <ShoppingBag className="h-3.5 w-3.5" />
            Shop Products
          </Link>
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {[
          {
            label: "Active Orders",
            value: kpis.active,
            sub: hasActiveOrders ? "Auto-updating every 30s" : "All caught up",
            icon: Clock,
            tone: "bg-blue-50 text-blue-600",
          },
          {
            label: "Out for Delivery",
            value: kpis.outForDelivery,
            sub: "Keep your 4-digit OTP handy",
            icon: Bike,
            tone: "bg-indigo-50 text-indigo-600",
          },
          {
            label: "Delivered",
            value: kpis.delivered,
            sub: "Completed orders",
            icon: PackageCheck,
            tone: "bg-emerald-50 text-emerald-600",
          },
          {
            label: "Total Ordered",
            value: `₹${kpis.totalSpent.toLocaleString("en-IN")}`,
            sub: `${orders.length} total order${orders.length === 1 ? "" : "s"}`,
            icon: Package,
            tone: "bg-slate-100 text-zinc-700",
          },
        ].map((card) => {
          const Icon = card.icon;
          return (
            <div
              key={card.label}
              className="rounded-2xl border border-zinc-200 bg-white p-5"
            >
              <div className="flex items-center justify-between">
                <p className="text-xs font-semibold text-zinc-500">
                  {card.label}
                </p>
                <span
                  className={`flex h-9 w-9 items-center justify-center rounded-xl ${card.tone}`}
                >
                  <Icon className="h-4 w-4" />
                </span>
              </div>
              <p className="mt-3 text-3xl font-extrabold tracking-tight text-zinc-950">
                {card.value}
              </p>
              <p className="mt-1 text-xs text-zinc-500">{card.sub}</p>
            </div>
          );
        })}
      </div>

      {/* Feedback Banners */}
      {error && (
        <div className="flex items-start justify-between gap-2.5 rounded-xl border border-red-200 bg-red-50 p-3.5 text-sm text-red-700">
          <span className="flex items-start gap-2">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{error}</span>
          </span>
          <button
            type="button"
            onClick={() => setError("")}
            className="text-red-600 hover:text-red-900"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {notice && (
        <div className="flex items-start justify-between gap-2.5 rounded-xl border border-emerald-200 bg-emerald-50 p-3.5 text-sm text-emerald-800">
          <span className="flex items-start gap-2">
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
            <span>{notice}</span>
          </span>
          <button
            type="button"
            onClick={() => setNotice("")}
            className="text-emerald-700 hover:text-emerald-950"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* Search & Filter Controls */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="relative min-w-[240px] flex-1 sm:max-w-sm">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-400" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search order #, seller, product, or rider..."
            className="w-full rounded-xl border border-zinc-200 bg-white py-2.5 pl-10 pr-4 text-xs text-zinc-950 placeholder:text-zinc-400 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/15"
          />
        </div>

        <div className="w-52">
          <AnimatedDropdown
            options={FILTER_OPTIONS}
            value={statusFilter}
            onChange={setStatusFilter}
          />
        </div>
      </div>

      {/* Orders List */}
      {loading ? (
        <div className="flex items-center justify-center py-24 text-sm text-zinc-500">
          <Loader2 className="mr-2 h-4 w-4 animate-spin text-blue-600" />
          Loading your orders...
        </div>
      ) : filteredOrders.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-zinc-300 bg-white p-14 text-center">
          <ShoppingBag className="mx-auto h-9 w-9 text-zinc-400" />
          <p className="mt-3 text-sm font-bold text-zinc-900">
            {orders.length === 0
              ? "You haven't placed any product orders yet"
              : "No orders match your current filter"}
          </p>
          <p className="mt-1 text-xs text-zinc-500">
            {orders.length === 0
              ? "Browse verified local sellers and get fast hyperlocal doorstep delivery."
              : "Switch back to All Orders or clear the search box."}
          </p>
          {orders.length === 0 ? (
            <Link
              href="/customer/products"
              className="mt-4 inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-4 py-2.5 text-xs font-semibold text-white hover:bg-blue-700"
            >
              Browse Marketplace
            </Link>
          ) : (
            <button
              type="button"
              onClick={() => {
                setStatusFilter("all");
                setSearchQuery("");
              }}
              className="mt-4 rounded-xl border border-zinc-200 bg-white px-4 py-2 text-xs font-semibold text-zinc-700 hover:bg-zinc-50"
            >
              Show All Orders
            </button>
          )}
        </div>
      ) : (
        <div className="space-y-5">
          {filteredOrders.map((order) => {
            const isCancelled = order.fulfillmentStatus === "cancelled";
            const isDelivered =
              order.fulfillmentStatus === "delivered" ||
              order.deliveryStatus === "delivered";
            const isActive = !isCancelled && !isDelivered;
            const stageBadge = getDeliveryStageBadge(order);
            const currentStep = computeProgressStep(order);
            const existingReview = reviewsByOrder[order.id] ?? null;
            const isOtpHidden = Boolean(hiddenOtpMap[order.id]);

            return (
              <div
                key={order.id}
                className="overflow-hidden rounded-2xl border border-zinc-200 bg-white"
              >
                {/* Order Header */}
                <div className="flex flex-wrap items-start justify-between gap-4 border-b border-zinc-100 bg-slate-50/50 px-5 py-4 sm:px-6">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-base font-extrabold text-zinc-950">
                        {order.orderNumber}
                      </span>
                      <span
                        className={`rounded-full border px-2.5 py-0.5 text-[10px] font-bold uppercase ${stageBadge.className}`}
                      >
                        {stageBadge.label}
                      </span>
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold uppercase ${
                          order.paymentStatus === "paid"
                            ? "bg-emerald-100 text-emerald-700"
                            : "bg-zinc-100 text-zinc-600"
                        }`}
                      >
                        {order.paymentMethod === "cod"
                          ? order.paymentStatus === "paid"
                            ? "COD · Paid"
                            : "Cash on Delivery"
                          : "Paid Online"}
                      </span>
                    </div>

                    <div className="mt-1.5 flex flex-wrap items-center gap-3 text-xs text-zinc-500">
                      <span className="inline-flex items-center gap-1 font-semibold text-zinc-800">
                        <Store className="h-3.5 w-3.5 text-blue-600" />
                        {order.business.name}
                      </span>
                      {order.business.contactPhone && (
                        <a
                          href={`tel:${order.business.contactPhone}`}
                          className="inline-flex items-center gap-1 text-zinc-600 hover:text-blue-600"
                        >
                          <Phone className="h-3 w-3" />
                          {order.business.contactPhone}
                        </a>
                      )}
                      <span>
                        Ordered{" "}
                        {new Date(order.createdAt).toLocaleString("en-IN", {
                          dateStyle: "medium",
                          timeStyle: "short",
                        })}
                      </span>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2.5">
                    {order.invoice && (
                      <a
                        href={`/api/v1/documents/invoice/${order.invoice.id}/pdf`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 rounded-xl border border-zinc-200 bg-white px-3.5 py-2 text-xs font-semibold text-zinc-700 transition-colors hover:border-blue-300 hover:text-blue-700"
                      >
                        <FileText className="h-3.5 w-3.5 text-blue-600" />
                        Invoice PDF
                      </a>
                    )}
                    <div className="rounded-xl border border-zinc-200/80 bg-white px-3.5 py-1.5 text-right">
                      <p className="text-[10px] font-semibold uppercase text-zinc-400">
                        Total
                      </p>
                      <p className="text-sm font-extrabold text-zinc-950">
                        ₹{order.pricing.grandTotal.toLocaleString("en-IN")}
                      </p>
                    </div>
                  </div>
                </div>

                {/* Body */}
                <div className="space-y-5 p-5 sm:p-6">
                  {/* Live Delivery Timeline (non-cancelled) */}
                  {!isCancelled ? (
                    <div className="grid grid-cols-5 gap-2">
                      {DELIVERY_STEPS.map((step, idx) => {
                        const completed = idx <= currentStep;
                        const activeNow = idx === currentStep && !isDelivered;
                        return (
                          <div key={step.key} className="space-y-1.5">
                            <div
                              className={`h-1.5 rounded-full transition-colors ${
                                completed
                                  ? activeNow
                                    ? "bg-blue-600"
                                    : "bg-emerald-500"
                                  : "bg-zinc-200"
                              }`}
                            />
                            <p
                              className={`text-[10px] font-semibold leading-tight sm:text-[11px] ${
                                completed
                                  ? activeNow
                                    ? "text-blue-700"
                                    : "text-emerald-700"
                                  : "text-zinc-400"
                              }`}
                            >
                              {step.label}
                            </p>
                          </div>
                        );
                      })}
                    </div>
                  ) : (
                    <div className="flex items-start gap-2.5 rounded-xl border border-red-200 bg-red-50 p-3.5 text-xs text-red-700">
                      <XCircle className="mt-0.5 h-4 w-4 shrink-0" />
                      <div>
                        <p className="font-bold">Order Cancelled</p>
                        {order.cancellationReason && (
                          <p className="mt-0.5">{order.cancellationReason}</p>
                        )}
                      </div>
                    </div>
                  )}

                  {/* Hyperlocal Delivery Partner + 4-Digit Delivery OTP Card */}
                  {isActive && (order.deliveryPartner || order.deliveryOtp) && (
                    <div className="grid gap-4 rounded-2xl border border-blue-200/80 bg-gradient-to-br from-blue-50/70 via-white to-slate-50 p-4 lg:grid-cols-12">
                      {/* Rider Info */}
                      <div className="flex flex-col justify-between space-y-2.5 lg:col-span-7">
                        <div className="flex items-center gap-2">
                          <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-blue-600 text-white">
                            <Bike className="h-4 w-4" />
                          </span>
                          <div>
                            <p className="text-[10px] font-bold uppercase tracking-wider text-blue-700">
                              Hyperlocal Delivery Status
                            </p>
                            <p className="text-sm font-extrabold text-zinc-950">
                              {order.deliveryPartner
                                ? order.deliveryPartner.name
                                : "Awaiting Nearby Rider Assignment"}
                            </p>
                          </div>
                        </div>

                        {order.deliveryPartner ? (
                          <div className="flex flex-wrap items-center gap-2.5 text-xs">
                            {order.deliveryPartner.phone && (
                              <a
                                href={`tel:${order.deliveryPartner.phone}`}
                                className="inline-flex items-center gap-1.5 rounded-xl border border-blue-200 bg-white px-3 py-1.5 font-semibold text-blue-700 shadow-2xs hover:bg-blue-50"
                              >
                                <Phone className="h-3.5 w-3.5" />
                                Call Rider ({order.deliveryPartner.phone})
                              </a>
                            )}
                            {order.deliveryDistanceKm &&
                            order.deliveryDistanceKm > 0 ? (
                              <span className="rounded-lg bg-white px-2.5 py-1 text-[11px] font-semibold text-zinc-600 ring-1 ring-zinc-200">
                                Route ~{order.deliveryDistanceKm} km
                              </span>
                            ) : null}
                            {order.outForDeliveryAt && (
                              <span className="text-[11px] font-medium text-blue-700">
                                Out for delivery since{" "}
                                {new Date(
                                  order.outForDeliveryAt
                                ).toLocaleTimeString("en-IN", {
                                  hour: "2-digit",
                                  minute: "2-digit",
                                })}
                              </span>
                            )}
                          </div>
                        ) : (
                          <p className="text-xs text-zinc-500">
                            {order.business.name} is preparing your items and
                            matching the closest available rider for pincode{" "}
                            <strong className="font-mono text-zinc-800">
                              {order.shippingAddress.pincode}
                            </strong>
                            .
                          </p>
                        )}
                      </div>

                      {/* 4-Digit Delivery OTP Box */}
                      {order.deliveryOtp && (
                        <div className="flex flex-col justify-between rounded-xl border border-emerald-200 bg-emerald-50/75 p-3.5 lg:col-span-5">
                          <div className="flex items-center justify-between gap-2">
                            <span className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-emerald-800">
                              <KeyRound className="h-3.5 w-3.5" />
                              Delivery OTP
                            </span>
                            <div className="flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() =>
                                  setHiddenOtpMap((prev) => ({
                                    ...prev,
                                    [order.id]: !prev[order.id],
                                  }))
                                }
                                aria-label={
                                  isOtpHidden ? "Show OTP" : "Hide OTP"
                                }
                                className="rounded-lg border border-emerald-200 bg-white p-1 text-emerald-700 hover:bg-emerald-50"
                              >
                                {isOtpHidden ? (
                                  <Eye className="h-3.5 w-3.5" />
                                ) : (
                                  <EyeOff className="h-3.5 w-3.5" />
                                )}
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  handleCopyOtp(order.id, order.deliveryOtp!)
                                }
                                className="inline-flex items-center gap-1 rounded-lg border border-emerald-200 bg-white px-2 py-1 text-[10px] font-bold text-emerald-800 hover:bg-emerald-50"
                              >
                                {copiedOtpOrderId === order.id ? (
                                  <>
                                    <Check className="h-3 w-3" />
                                    Copied
                                  </>
                                ) : (
                                  <>
                                    <Copy className="h-3 w-3" />
                                    Copy
                                  </>
                                )}
                              </button>
                            </div>
                          </div>

                          <div className="my-2 flex items-center justify-center rounded-xl border border-emerald-200/80 bg-white py-2.5">
                            <span className="font-mono text-2xl font-extrabold tracking-[0.45em] text-zinc-950">
                              {isOtpHidden ? "••••" : order.deliveryOtp}
                            </span>
                          </div>

                          <p className="flex items-center gap-1 text-[10px] font-medium text-emerald-800">
                            <ShieldCheck className="h-3.5 w-3.5 shrink-0" />
                            Share only when your package arrives
                            {order.paymentMethod === "cod"
                              ? ` & pay ₹${order.pricing.grandTotal.toLocaleString("en-IN")} COD.`
                              : "."}
                          </p>
                        </div>
                      )}
                    </div>
                  )}

                  {/* External Courier Tracking Info */}
                  {!order.deliveryPartner &&
                    (order.courierName || order.trackingNumber) && (
                      <div className="flex flex-wrap items-center gap-3 rounded-xl border border-blue-100 bg-blue-50/60 px-4 py-2.5 text-xs text-blue-900">
                        <Truck className="h-4 w-4 text-blue-600" />
                        <span>
                          Shipped via{" "}
                          <strong>{order.courierName || "Courier"}</strong>
                        </span>
                        {order.trackingNumber && (
                          <span className="font-mono">
                            Tracking ID:{" "}
                            <strong>{order.trackingNumber}</strong>
                          </span>
                        )}
                      </div>
                    )}

                  {/* Items & Shipping Address */}
                  <div className="grid gap-4 lg:grid-cols-12">
                    <div className="rounded-xl border border-zinc-100 bg-slate-50/60 p-4 text-xs lg:col-span-7">
                      <p className="text-[10px] font-bold uppercase tracking-wider text-zinc-400">
                        Order Items ({order.items.length})
                      </p>
                      <div className="mt-2 divide-y divide-zinc-200/70">
                        {order.items.map((item, idx) => (
                          <div
                            key={`${order.id}-line-${idx}`}
                            className="flex items-center justify-between gap-3 py-2"
                          >
                            <div className="min-w-0">
                              <p className="truncate font-semibold text-zinc-900">
                                {item.title}
                              </p>
                              <p className="text-[11px] text-zinc-500">
                                {item.quantity} × ₹
                                {item.unitPrice.toLocaleString("en-IN")}
                                {item.taxRate > 0
                                  ? ` (+${item.taxRate}% GST)`
                                  : ""}
                              </p>
                            </div>
                            <span className="shrink-0 font-bold text-zinc-950">
                              ₹{item.lineTotal.toLocaleString("en-IN")}
                            </span>
                          </div>
                        ))}
                      </div>
                      <div className="mt-2.5 flex flex-wrap justify-between gap-2 border-t border-zinc-200/70 pt-2 text-[11px] text-zinc-500">
                        <span>
                          Subtotal ₹
                          {order.pricing.subtotal.toLocaleString("en-IN")} · Tax
                          ₹{order.pricing.taxTotal.toLocaleString("en-IN")} ·
                          Shipping ₹
                          {order.pricing.shippingFee.toLocaleString("en-IN")}
                        </span>
                        <span className="font-bold text-zinc-900">
                          Paid / Due: ₹
                          {order.pricing.grandTotal.toLocaleString("en-IN")}
                        </span>
                      </div>
                    </div>

                    <div className="flex flex-col justify-between rounded-xl border border-zinc-100 bg-slate-50/60 p-4 text-xs lg:col-span-5">
                      <div>
                        <p className="text-[10px] font-bold uppercase tracking-wider text-zinc-400">
                          Delivery Address
                        </p>
                        <p className="mt-2 flex items-start gap-1.5 text-zinc-700">
                          <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-blue-600" />
                          <span>
                            {order.shippingAddress.line1}
                            {order.shippingAddress.line2
                              ? `, ${order.shippingAddress.line2}`
                              : ""}
                            , {order.shippingAddress.city},{" "}
                            {order.shippingAddress.state} —{" "}
                            <strong className="font-mono text-zinc-950">
                              {order.shippingAddress.pincode}
                            </strong>
                          </span>
                        </p>
                      </div>

                      {isDelivered && (
                        <div className="mt-4 border-t border-zinc-200/70 pt-3">
                          {order.deliveredAt && (
                            <p className="mb-2 text-[11px] font-medium text-emerald-700">
                              Delivered on{" "}
                              {new Date(order.deliveredAt).toLocaleString(
                                "en-IN",
                                { dateStyle: "medium", timeStyle: "short" }
                              )}
                            </p>
                          )}

                          {existingReview ? (
                            <div className="rounded-xl border border-amber-200/80 bg-amber-50/60 p-3">
                              <div className="flex items-center gap-1.5">
                                {[1, 2, 3, 4, 5].map((s) => (
                                  <Star
                                    key={s}
                                    className={`h-3.5 w-3.5 ${
                                      s <= existingReview.businessRating
                                        ? "fill-amber-400 text-amber-400"
                                        : "text-zinc-300"
                                    }`}
                                  />
                                ))}
                                <span className="ml-1 text-[11px] font-bold text-zinc-800">
                                  Your Review ({existingReview.businessRating}
                                  /5)
                                </span>
                              </div>
                              {existingReview.comment && (
                                <p className="mt-1.5 text-[11px] text-zinc-600">
                                  &ldquo;{existingReview.comment}&rdquo;
                                </p>
                              )}
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={() => openReviewModal(order)}
                              className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl border border-amber-300 bg-amber-50 px-3.5 py-2 text-xs font-semibold text-amber-800 transition-colors hover:bg-amber-100"
                            >
                              <Star className="h-3.5 w-3.5 fill-amber-400 text-amber-500" />
                              Rate &amp; Review Order
                            </button>
                          )}
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Order Review Modal */}
      <AnimatePresence>
        {reviewOrder && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setReviewOrder(null)}
              className="fixed inset-0 bg-zinc-950/45 backdrop-blur-[2px]"
            />

            <motion.form
              initial={{ opacity: 0, scale: 0.97, y: 12 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.97, y: 12 }}
              onSubmit={handleSubmitReview}
              className="relative z-10 w-full max-w-md space-y-5 rounded-2xl border border-zinc-200 bg-white p-6 shadow-2xl"
            >
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="text-[11px] font-bold uppercase tracking-wider text-blue-600">
                    Order Review · {reviewOrder.orderNumber}
                  </p>
                  <h2 className="mt-0.5 text-lg font-extrabold text-zinc-950">
                    How was {reviewOrder.business.name}?
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={() => setReviewOrder(null)}
                  className="rounded-lg p-1 text-zinc-400 hover:text-zinc-700"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              {reviewError && (
                <div className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 p-3 text-xs font-medium text-red-700">
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                  <span>{reviewError}</span>
                </div>
              )}

              <div>
                <p className="mb-2 text-xs font-semibold text-zinc-700">
                  Overall Rating *
                </p>
                <div className="flex items-center gap-2">
                  {[1, 2, 3, 4, 5].map((star) => (
                    <button
                      key={star}
                      type="button"
                      onClick={() => setReviewRating(star)}
                      aria-label={`Rate ${star} stars`}
                      className="rounded-lg p-1 transition-transform hover:scale-110"
                    >
                      <Star
                        className={`h-7 w-7 ${
                          star <= reviewRating
                            ? "fill-amber-400 text-amber-400"
                            : "text-zinc-300"
                        }`}
                      />
                    </button>
                  ))}
                  <span className="ml-2 text-sm font-bold text-zinc-900">
                    {reviewRating}.0 / 5
                  </span>
                </div>
              </div>

              <div>
                <p className="mb-2 text-xs font-semibold text-zinc-700">
                  Quick Highlights (Optional)
                </p>
                <div className="flex flex-wrap gap-2">
                  {ORDER_REVIEW_TAGS.map((tag) => {
                    const active = reviewTags.includes(tag);
                    return (
                      <button
                        key={tag}
                        type="button"
                        onClick={() => toggleReviewTag(tag)}
                        className={`rounded-full border px-3 py-1 text-xs font-semibold transition-colors ${
                          active
                            ? "border-blue-600 bg-blue-50 text-blue-700"
                            : "border-zinc-200 bg-white text-zinc-600 hover:bg-zinc-50"
                        }`}
                      >
                        {tag}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-semibold text-zinc-700">
                  Written Feedback (Optional)
                </label>
                <textarea
                  rows={3}
                  maxLength={1000}
                  value={reviewComment}
                  onChange={(e) => setReviewComment(e.target.value)}
                  placeholder="Share how packaging, product quality, and delivery went..."
                  className="w-full rounded-xl border border-zinc-300 px-3.5 py-2.5 text-sm text-zinc-950 placeholder:text-zinc-400 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/15"
                />
              </div>

              <div className="flex justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setReviewOrder(null)}
                  className="rounded-xl border border-zinc-200 px-4 py-2.5 text-xs font-semibold text-zinc-700 hover:bg-zinc-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submittingReview}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-5 py-2.5 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-60"
                >
                  {submittingReview && (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  )}
                  Publish Review
                </button>
              </div>
            </motion.form>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}

export default function CustomerOrdersPage() {
  return (
    <Suspense
      fallback={
        <div className="flex items-center justify-center py-24 text-sm text-zinc-500">
          <Loader2 className="mr-2 h-4 w-4 animate-spin text-blue-600" />
          Loading your orders...
        </div>
      }
    >
      <CustomerOrdersContent />
    </Suspense>
  );
}
