"use client";

import { useCallback, useEffect, useState } from "react";
import { useParams } from "next/navigation";
import { AnimatePresence, motion } from "framer-motion";
import {
  AlertCircle,
  Ban,
  Bike,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  CreditCard,
  Eye,
  EyeOff,
  Loader2,
  MapPin,
  Package,
  Phone,
  Radar,
  RefreshCw,
  ShieldCheck,
  Star,
  Truck,
  UserCheck,
  Wallet,
  X,
  XCircle,
} from "lucide-react";
import {
  AnimatedDropdown,
  type DropdownOption,
} from "@/components/ui/AnimatedDropdown";
import { SmartOrderDispatchModal } from "@/components/business/SmartOrderDispatchModal";

interface FleetSummary {
  total: number;
  pending: number;
  approved: number;
  onlineNow: number;
  rejected: number;
  suspended: number;
}

interface FleetPartner {
  id: string;
  userId: string;
  name: string;
  email: string;
  phone: string;
  isEmailVerified: boolean;
  approvalStatus: "pending" | "approved" | "rejected" | "suspended";
  rejectionReason: string;
  approvedAt: string | null;
  kyc: {
    panMasked: string;
    aadhaarMasked: string;
    drivingLicenseNumber: string;
    dateOfBirth: string;
  };
  vehicle: {
    vehicleType: string;
    vehicleNumber: string;
    vehicleModel: string;
  };
  bankDetails: {
    accountHolderName: string;
    bankName: string;
    accountNumberMasked: string;
    ifscCode: string;
    upiId: string;
    preferredMethod: "bank_transfer" | "upi";
  };
  address: {
    line1: string;
    city: string;
    state: string;
    pincode: string;
  };
  servicePincodes: string[];
  maxRadiusKm: number;
  hasLocation: boolean;
  locationUpdatedAt: string | null;
  gpsFresh: boolean;
  availabilityStatus: "online" | "busy" | "offline";
  activeOrderCount: number;
  maxConcurrentOrders: number;
  payoutType: "fixed_per_delivery" | "base_plus_km";
  basePayoutAmount: number;
  perKmRate: number;
  walletBalance: number;
  totalDeliveriesCompleted: number;
  ratingAvg: number;
  ratingCount: number;
  createdAt: string;
}

interface DecryptedPartnerDetail {
  id: string;
  name: string;
  email: string;
  phone: string;
  isEmailVerified: boolean;
  approvalStatus: "pending" | "approved" | "rejected" | "suspended";
  rejectionReason: string;
  kyc: {
    panNumber: string;
    panMasked: string;
    aadhaarNumber: string;
    aadhaarMasked: string;
    drivingLicenseNumber: string;
    dateOfBirth: string;
  };
  vehicle: {
    vehicleType: string;
    vehicleNumber: string;
    vehicleModel: string;
  };
  bankDetails: {
    accountHolderName: string;
    bankName: string;
    accountNumber: string;
    accountNumberMasked: string;
    ifscCode: string;
    upiId: string;
    preferredMethod: "bank_transfer" | "upi";
  };
  address: {
    line1: string;
    city: string;
    state: string;
    pincode: string;
  };
  servicePincodes: string[];
  maxRadiusKm: number;
  availabilityStatus: string;
  activeOrderCount: number;
  maxConcurrentOrders: number;
  payoutType: "fixed_per_delivery" | "base_plus_km";
  basePayoutAmount: number;
  perKmRate: number;
  walletBalance: number;
  totalDeliveriesCompleted: number;
  createdAt: string;
}

interface ActiveOrderRow {
  id: string;
  orderNumber: string;
  fulfillmentStatus: string;
  deliveryStatus: string;
  deliveryDistanceKm: number;
  deliveryPayoutAmount: number;
  paymentMethod: string;
  pricing: { grandTotal: number };
  shippingAddress: {
    line1: string;
    city: string;
    state: string;
    pincode: string;
  };
  customer: {
    name: string;
    phone: string;
  };
  deliveryPartner: {
    profileId: string;
    name: string;
    phone: string;
    vehicleType: string;
    vehicleNumber: string;
  } | null;
  items: Array<{ title: string; quantity: number }>;
  createdAt: string;
}

const STATUS_FILTER_OPTIONS: DropdownOption[] = [
  { value: "all", label: "All Partners" },
  { value: "pending", label: "Pending Approval" },
  { value: "approved", label: "Approved Fleet" },
  { value: "rejected", label: "Rejected" },
  { value: "suspended", label: "Suspended" },
];

const PAYOUT_TYPE_OPTIONS: DropdownOption[] = [
  { value: "fixed_per_delivery", label: "Flat Rate per Delivery (₹)" },
  { value: "base_plus_km", label: "Base Pay + Per-Km Rate" },
];

function approvalBadgeClass(status: string): string {
  switch (status) {
    case "approved":
      return "bg-emerald-50 text-emerald-700 border-emerald-200";
    case "pending":
      return "bg-amber-50 text-amber-700 border-amber-200";
    case "rejected":
      return "bg-red-50 text-red-700 border-red-200";
    default:
      return "bg-zinc-100 text-zinc-700 border-zinc-200";
  }
}

function deliveryStatusBadge(status: string): string {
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

export default function BusinessDeliveryFleetPage() {
  const params = useParams<{ businessId: string }>();
  const businessId = params.businessId;

  const [activeTab, setActiveTab] = useState<"fleet" | "dispatch">("fleet");
  const [statusFilter, setStatusFilter] = useState("all");

  const [summary, setSummary] = useState<FleetSummary>({
    total: 0,
    pending: 0,
    approved: 0,
    onlineNow: 0,
    rejected: 0,
    suspended: 0,
  });
  const [partners, setPartners] = useState<FleetPartner[]>([]);
  const [orders, setOrders] = useState<ActiveOrderRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [copiedInvite, setCopiedInvite] = useState(false);

  // Inspection Drawer State
  const [inspectId, setInspectId] = useState<string | null>(null);
  const [inspectLoading, setInspectLoading] = useState(false);
  const [detail, setDetail] = useState<DecryptedPartnerDetail | null>(null);
  const [revealSecrets, setRevealSecrets] = useState(false);
  const [drawerBusy, setDrawerBusy] = useState(false);
  const [drawerError, setDrawerError] = useState("");

  // Approval / Terms Form State inside Drawer
  const [payoutType, setPayoutType] = useState<"fixed_per_delivery" | "base_plus_km">(
    "fixed_per_delivery"
  );
  const [basePayoutAmount, setBasePayoutAmount] = useState("40");
  const [perKmRate, setPerKmRate] = useState("6");
  const [maxConcurrentOrders, setMaxConcurrentOrders] = useState("3");
  const [maxRadiusKm, setMaxRadiusKm] = useState("12");
  const [pincodesInput, setPincodesInput] = useState("");
  const [actionReason, setActionReason] = useState("");

  // Smart Dispatch Modal State
  const [dispatchOrderId, setDispatchOrderId] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const [fleetRes, ordersRes] = await Promise.all([
        fetch(
          `/api/v1/business/${businessId}/delivery-partners?status=${statusFilter}`,
          { cache: "no-store" }
        ),
        fetch(`/api/v1/business/${businessId}/orders?status=active`, {
          cache: "no-store",
        }),
      ]);

      const [fleetJson, ordersJson] = await Promise.all([
        fleetRes.json(),
        ordersRes.json(),
      ]);

      if (!fleetRes.ok || !fleetJson.success) {
        setError(fleetJson.message || "Failed to load delivery fleet.");
        return;
      }

      setSummary(fleetJson.data.summary);
      setPartners(fleetJson.data.partners || []);

      if (ordersRes.ok && ordersJson.success) {
        setOrders(ordersJson.data.orders || []);
      }
    } catch {
      setError("Network error while loading fleet console.");
    } finally {
      setLoading(false);
    }
  }, [businessId, statusFilter]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  async function openInspectDrawer(partnerId: string) {
    setInspectId(partnerId);
    setInspectLoading(true);
    setDetail(null);
    setRevealSecrets(false);
    setDrawerError("");
    setActionReason("");

    try {
      const res = await fetch(
        `/api/v1/business/${businessId}/delivery-partners/${partnerId}`,
        { cache: "no-store" }
      );
      const json = await res.json();
      if (!res.ok || !json.success) {
        setDrawerError(json.message || "Could not load partner KYC details.");
        return;
      }
      const p: DecryptedPartnerDetail = json.data.partner;
      setDetail(p);
      setPayoutType(p.payoutType);
      setBasePayoutAmount(String(p.basePayoutAmount));
      setPerKmRate(String(p.perKmRate));
      setMaxConcurrentOrders(String(p.maxConcurrentOrders));
      setMaxRadiusKm(String(p.maxRadiusKm));
      setPincodesInput((p.servicePincodes || []).join(", "));
    } catch {
      setDrawerError("Network error while decrypting partner details.");
    } finally {
      setInspectLoading(false);
    }
  }

  async function runPartnerAction(
    action: "approve" | "reject" | "suspend" | "reactivate" | "update_terms"
  ) {
    if (!detail) return;
    setDrawerError("");

    if ((action === "reject" || action === "suspend") && actionReason.trim().length < 4) {
      setDrawerError("Enter a clear reason (at least 4 characters).");
      return;
    }

    const parsedPins = pincodesInput
      .split(/[,\s]+/)
      .map((s) => s.trim())
      .filter((s) => /^\d{6}$/.test(s));

    let payload: Record<string, unknown> = { action };
    if (action === "approve") {
      payload = {
        action: "approve",
        payoutType,
        basePayoutAmount: Number(basePayoutAmount) || 40,
        perKmRate: Number(perKmRate) || 6,
        maxConcurrentOrders: Number(maxConcurrentOrders) || 3,
        maxRadiusKm: Number(maxRadiusKm) || 12,
      };
    } else if (action === "reject" || action === "suspend") {
      payload = { action, reason: actionReason.trim() };
    } else if (action === "update_terms") {
      payload = {
        action: "update_terms",
        payoutType,
        basePayoutAmount: Number(basePayoutAmount) || 40,
        perKmRate: Number(perKmRate) || 6,
        maxConcurrentOrders: Number(maxConcurrentOrders) || 3,
        maxRadiusKm: Number(maxRadiusKm) || 12,
        ...(parsedPins.length > 0 ? { servicePincodes: parsedPins } : {}),
      };
    }

    setDrawerBusy(true);
    try {
      const res = await fetch(
        `/api/v1/business/${businessId}/delivery-partners/${detail.id}`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        }
      );
      const json = await res.json();
      if (!res.ok || !json.success) {
        setDrawerError(json.message || "Action failed.");
        return;
      }

      setNotice(json.data.message);
      setInspectId(null);
      setDetail(null);
      await loadData();
    } catch {
      setDrawerError("Network error while updating delivery partner.");
    } finally {
      setDrawerBusy(false);
    }
  }

  function handleCopyInviteLink() {
    if (typeof window === "undefined") return;
    const url = `${window.location.origin}/register/delivery?businessId=${businessId}`;
    navigator.clipboard.writeText(url).then(() => {
      setCopiedInvite(true);
      setTimeout(() => setCopiedInvite(false), 2500);
    });
  }

  const unassignedOrdersCount = orders.filter(
    (o) => !o.deliveryPartner || o.deliveryStatus === "unassigned"
  ).length;

  return (
    <div className="space-y-6">
      {/* Header & Invite Link */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-zinc-950">
            Delivery Fleet &amp; Smart Dispatch
          </h1>
          <p className="mt-1 text-sm text-zinc-500">
            Verify partner PAN, Aadhaar, and bank details, configure per-order
            payouts, and dispatch product orders by live proximity.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={handleCopyInviteLink}
            className="inline-flex items-center gap-2 rounded-xl border border-blue-200 bg-blue-50 px-4 py-2.5 text-xs font-semibold text-blue-700 transition-colors hover:bg-blue-100"
          >
            {copiedInvite ? (
              <Check className="h-3.5 w-3.5" />
            ) : (
              <Copy className="h-3.5 w-3.5" />
            )}
            {copiedInvite ? "Registration Link Copied!" : "Copy Rider Signup Link"}
          </button>

          <button
            type="button"
            onClick={loadData}
            className="inline-flex items-center gap-1.5 rounded-xl border border-zinc-200 bg-white px-3.5 py-2.5 text-xs font-semibold text-zinc-700 hover:bg-zinc-50"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            Refresh
          </button>
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {[
          {
            label: "Pending KYC Approvals",
            value: summary.pending,
            sub: "Awaiting verification",
            icon: Clock,
            tone: "text-amber-600 bg-amber-50",
          },
          {
            label: "Approved Fleet",
            value: summary.approved,
            sub: `${summary.total} total applications`,
            icon: UserCheck,
            tone: "text-blue-600 bg-blue-50",
          },
          {
            label: "Online Right Now",
            value: summary.onlineNow,
            sub: "Ready for smart dispatch",
            icon: Radar,
            tone: "text-emerald-600 bg-emerald-50",
          },
          {
            label: "Orders Awaiting Rider",
            value: unassignedOrdersCount,
            sub: `${orders.length} active product orders`,
            icon: Package,
            tone: "text-indigo-600 bg-indigo-50",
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

      {/* Feedback Alerts */}
      {error && (
        <div className="flex items-start gap-2.5 rounded-xl border border-red-200 bg-red-50 p-3.5 text-sm text-red-700">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}
      {notice && (
        <div className="flex items-start justify-between gap-2.5 rounded-xl border border-emerald-200 bg-emerald-50 p-3.5 text-sm text-emerald-800">
          <span className="flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
            {notice}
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

      {/* Tabs & Filters */}
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-zinc-200 pb-3">
        <div className="inline-flex rounded-xl border border-zinc-200 bg-white p-1">
          <button
            type="button"
            onClick={() => setActiveTab("fleet")}
            className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-xs font-semibold transition-colors ${
              activeTab === "fleet"
                ? "bg-blue-600 text-white"
                : "text-zinc-600 hover:text-zinc-950"
            }`}
          >
            <Bike className="h-3.5 w-3.5" />
            Fleet &amp; Approvals
            {summary.pending > 0 && (
              <span
                className={`rounded-full px-1.5 py-0.5 text-[10px] font-bold ${
                  activeTab === "fleet"
                    ? "bg-white/20 text-white"
                    : "bg-amber-100 text-amber-800"
                }`}
              >
                {summary.pending}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => setActiveTab("dispatch")}
            className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-xs font-semibold transition-colors ${
              activeTab === "dispatch"
                ? "bg-blue-600 text-white"
                : "text-zinc-600 hover:text-zinc-950"
            }`}
          >
            <Truck className="h-3.5 w-3.5" />
            Order Dispatch Queue
            {unassignedOrdersCount > 0 && (
              <span
                className={`rounded-full px-1.5 py-0.5 text-[10px] font-bold ${
                  activeTab === "dispatch"
                    ? "bg-white/20 text-white"
                    : "bg-blue-100 text-blue-800"
                }`}
              >
                {unassignedOrdersCount}
              </span>
            )}
          </button>
        </div>

        {activeTab === "fleet" && (
          <div className="w-52">
            <AnimatedDropdown
              options={STATUS_FILTER_OPTIONS}
              value={statusFilter}
              onChange={setStatusFilter}
            />
          </div>
        )}
      </div>

      {/* Content */}
      {loading ? (
        <div className="flex items-center justify-center py-20 text-sm text-zinc-500">
          <Loader2 className="mr-2 h-4 w-4 animate-spin text-blue-600" />
          Loading delivery operations...
        </div>
      ) : activeTab === "fleet" ? (
        partners.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-zinc-300 bg-white p-14 text-center">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-slate-100 text-zinc-400">
              <Bike className="h-6 w-6" />
            </div>
            <p className="mt-4 text-sm font-bold text-zinc-900">
              No delivery partners found
            </p>
            <p className="mt-1 text-xs text-zinc-500">
              Share your rider signup link above so delivery boys can apply with
              their PAN, Aadhaar, vehicle, and bank details.
            </p>
            <button
              type="button"
              onClick={handleCopyInviteLink}
              className="mt-4 inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700"
            >
              <Copy className="h-3.5 w-3.5" />
              Copy Rider Signup Link
            </button>
          </div>
        ) : (
          <div className="grid gap-4 lg:grid-cols-2">
            {partners.map((p) => (
              <div
                key={p.id}
                className="flex flex-col justify-between rounded-2xl border border-zinc-200 bg-white p-5 transition-colors hover:border-zinc-300"
              >
                <div>
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="text-base font-bold text-zinc-950">
                          {p.name}
                        </h3>
                        <span
                          className={`rounded-full border px-2.5 py-0.5 text-[10px] font-bold uppercase ${approvalBadgeClass(
                            p.approvalStatus
                          )}`}
                        >
                          {p.approvalStatus}
                        </span>
                        {p.approvalStatus === "approved" && (
                          <span
                            className={`rounded-full px-2 py-0.5 text-[10px] font-bold uppercase ${
                              p.availabilityStatus === "online"
                                ? "bg-emerald-100 text-emerald-700"
                                : p.availabilityStatus === "busy"
                                ? "bg-amber-100 text-amber-700"
                                : "bg-zinc-100 text-zinc-500"
                            }`}
                          >
                            {p.availabilityStatus}
                          </span>
                        )}
                      </div>
                      <p className="mt-1 text-xs text-zinc-500">
                        {p.email} · {p.phone}
                      </p>
                    </div>

                    <button
                      type="button"
                      onClick={() => openInspectDrawer(p.id)}
                      className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold transition-colors ${
                        p.approvalStatus === "pending"
                          ? "bg-blue-600 text-white hover:bg-blue-700"
                          : "border border-zinc-200 bg-white text-zinc-800 hover:bg-zinc-50"
                      }`}
                    >
                      <ShieldCheck className="h-3.5 w-3.5" />
                      {p.approvalStatus === "pending"
                        ? "Review & Approve"
                        : "Inspect KYC / Edit"}
                    </button>
                  </div>

                  {/* Masked Details Grid */}
                  <div className="mt-4 grid grid-cols-2 gap-2.5 rounded-xl border border-zinc-100 bg-slate-50/70 p-3 text-xs">
                    <div>
                      <span className="text-[10px] font-semibold uppercase text-zinc-400">
                        Vehicle
                      </span>
                      <p className="mt-0.5 font-semibold text-zinc-800 capitalize">
                        {p.vehicle.vehicleType.replace(/_/g, " ")}{" "}
                        {p.vehicle.vehicleNumber && (
                          <span className="font-mono text-[11px] text-zinc-500">
                            ({p.vehicle.vehicleNumber})
                          </span>
                        )}
                      </p>
                    </div>

                    <div>
                      <span className="text-[10px] font-semibold uppercase text-zinc-400">
                        KYC (Encrypted)
                      </span>
                      <p className="mt-0.5 font-mono text-[11px] font-semibold text-zinc-700">
                        PAN {p.kyc.panMasked}
                      </p>
                    </div>

                    <div>
                      <span className="text-[10px] font-semibold uppercase text-zinc-400">
                        Bank Payout
                      </span>
                      <p className="mt-0.5 truncate font-semibold text-zinc-800">
                        {p.bankDetails.bankName} ({p.bankDetails.accountNumberMasked})
                      </p>
                    </div>

                    <div>
                      <span className="text-[10px] font-semibold uppercase text-zinc-400">
                        Payout Terms
                      </span>
                      <p className="mt-0.5 font-semibold text-emerald-700">
                        {p.payoutType === "base_plus_km"
                          ? `₹${p.basePayoutAmount} + ₹${p.perKmRate}/km`
                          : `₹${p.basePayoutAmount} / delivery`}
                      </p>
                    </div>
                  </div>

                  {/* Zones & Live GPS */}
                  <div className="mt-3.5 flex flex-wrap items-center gap-2 text-xs">
                    <span className="inline-flex items-center gap-1 rounded-lg bg-zinc-100 px-2.5 py-1 text-[11px] font-semibold text-zinc-700">
                      <MapPin className="h-3 w-3 text-blue-600" />
                      {p.servicePincodes.slice(0, 4).join(", ")}
                      {p.servicePincodes.length > 4
                        ? ` +${p.servicePincodes.length - 4}`
                        : ""}
                    </span>
                    <span className="rounded-lg bg-zinc-100 px-2.5 py-1 text-[11px] font-medium text-zinc-600">
                      Radius: {p.maxRadiusKm} km
                    </span>
                    {p.gpsFresh && (
                      <span className="inline-flex items-center gap-1 rounded-lg bg-emerald-50 px-2.5 py-1 text-[11px] font-semibold text-emerald-700">
                        <span className="h-1.5 w-1.5 rounded-full bg-emerald-600" />
                        Live GPS
                      </span>
                    )}
                  </div>
                </div>

                {/* Footer Stats */}
                <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-zinc-100 pt-3 text-[11px] text-zinc-500">
                  <div className="flex items-center gap-3">
                    <span>
                      Active:{" "}
                      <strong className="text-zinc-900">
                        {p.activeOrderCount}/{p.maxConcurrentOrders}
                      </strong>
                    </span>
                    <span>
                      Delivered:{" "}
                      <strong className="text-zinc-900">
                        {p.totalDeliveriesCompleted}
                      </strong>
                    </span>
                    {p.ratingAvg > 0 && (
                      <span className="inline-flex items-center gap-0.5 font-semibold text-amber-600">
                        <Star className="h-3 w-3 fill-amber-400 text-amber-400" />
                        {p.ratingAvg.toFixed(1)}
                      </span>
                    )}
                  </div>
                  <span className="inline-flex items-center gap-1 font-semibold text-zinc-700">
                    <Wallet className="h-3 w-3 text-blue-600" />
                    ₹{p.walletBalance.toLocaleString("en-IN")}
                  </span>
                </div>
              </div>
            ))}
          </div>
        )
      ) : orders.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-zinc-300 bg-white p-14 text-center">
          <Package className="mx-auto h-8 w-8 text-zinc-400" />
          <p className="mt-3 text-sm font-bold text-zinc-900">
            No active product orders to dispatch
          </p>
          <p className="mt-1 text-xs text-zinc-500">
            Incoming customer product orders will appear here for 1-click
            location-based rider assignment.
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {orders.map((order) => {
            const canReassign =
              order.deliveryStatus === "unassigned" ||
              order.deliveryStatus === "assigned" ||
              order.deliveryStatus === "accepted";

            return (
              <div
                key={order.id}
                className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-zinc-200 bg-white p-5"
              >
                <div className="min-w-0 flex-1 space-y-1.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-sm font-extrabold text-zinc-950">
                      {order.orderNumber}
                    </span>
                    <span className="rounded-full bg-zinc-100 px-2.5 py-0.5 text-[10px] font-bold uppercase text-zinc-700">
                      {order.fulfillmentStatus}
                    </span>
                    <span
                      className={`rounded-full border px-2.5 py-0.5 text-[10px] font-bold uppercase ${deliveryStatusBadge(
                        order.deliveryStatus
                      )}`}
                    >
                      {order.deliveryStatus.replace(/_/g, " ")}
                    </span>
                  </div>

                  <p className="text-xs text-zinc-600">
                    <strong className="text-zinc-900">
                      {order.customer.name}
                    </strong>{" "}
                    ({order.customer.phone}) · {order.items.length} item
                    {order.items.length === 1 ? "" : "s"} ·{" "}
                    <strong className="text-zinc-950">
                      ₹{order.pricing.grandTotal.toLocaleString("en-IN")}
                    </strong>{" "}
                    ({order.paymentMethod.toUpperCase()})
                  </p>

                  <p className="flex items-center gap-1.5 text-xs text-zinc-500">
                    <MapPin className="h-3.5 w-3.5 shrink-0 text-blue-600" />
                    {order.shippingAddress.line1}, {order.shippingAddress.city} —{" "}
                    <span className="font-mono font-semibold text-zinc-800">
                      {order.shippingAddress.pincode}
                    </span>
                  </p>

                  {order.deliveryPartner && (
                    <div className="inline-flex flex-wrap items-center gap-2 rounded-lg bg-blue-50/70 px-3 py-1 text-xs text-blue-900">
                      <Bike className="h-3.5 w-3.5 text-blue-600" />
                      <span>
                        Rider: <strong>{order.deliveryPartner.name}</strong> (
                        {order.deliveryPartner.phone})
                      </span>
                      {order.deliveryDistanceKm > 0 && (
                        <span>· ~{order.deliveryDistanceKm} km</span>
                      )}
                      {order.deliveryPayoutAmount > 0 && (
                        <span className="font-semibold text-emerald-700">
                          · Payout ₹{order.deliveryPayoutAmount}
                        </span>
                      )}
                    </div>
                  )}
                </div>

                <div className="flex shrink-0 items-center gap-2">
                  <button
                    type="button"
                    disabled={!canReassign}
                    onClick={() => setDispatchOrderId(order.id)}
                    className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2.5 text-xs font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-50 ${
                      order.deliveryPartner
                        ? "border border-zinc-200 bg-white text-zinc-800 hover:bg-zinc-50"
                        : "bg-blue-600 text-white hover:bg-blue-700"
                    }`}
                  >
                    <Radar className="h-3.5 w-3.5" />
                    {order.deliveryPartner ? "Reassign Rider" : "Smart Dispatch"}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* KYC & Bank Inspection Slide-Over Drawer */}
      <AnimatePresence>
        {inspectId && (
          <div className="fixed inset-0 z-50 flex justify-end">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setInspectId(null)}
              className="fixed inset-0 bg-zinc-950/40 backdrop-blur-[2px]"
            />

            <motion.aside
              initial={{ x: "100%" }}
              animate={{ x: 0 }}
              exit={{ x: "100%" }}
              transition={{ type: "spring", stiffness: 360, damping: 34 }}
              className="relative z-10 flex h-full w-full max-w-xl flex-col border-l border-zinc-200 bg-white shadow-2xl"
            >
              <div className="flex items-center justify-between border-b border-zinc-100 px-6 py-4">
                <div>
                  <span className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-blue-700">
                    <ShieldCheck className="h-3.5 w-3.5" />
                    Encrypted KYC &amp; Bank Vault
                  </span>
                  <h2 className="mt-0.5 text-lg font-extrabold text-zinc-950">
                    {detail?.name || "Inspect Delivery Partner"}
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={() => setInspectId(null)}
                  className="rounded-xl border border-zinc-200 p-2 text-zinc-500 hover:bg-zinc-50"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <div className="flex-1 space-y-5 overflow-y-auto px-6 py-5">
                {drawerError && (
                  <div className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 p-3 text-xs font-medium text-red-700">
                    <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                    <span>{drawerError}</span>
                  </div>
                )}

                {inspectLoading || !detail ? (
                  <div className="flex items-center justify-center py-20 text-sm text-zinc-500">
                    <Loader2 className="mr-2 h-4 w-4 animate-spin text-blue-600" />
                    Decrypting partner vault...
                  </div>
                ) : (
                  <>
                    {/* Identity Header */}
                    <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-zinc-200 bg-slate-50/70 p-4">
                      <div>
                        <p className="text-sm font-bold text-zinc-950">
                          {detail.name}
                        </p>
                        <p className="text-xs text-zinc-500">
                          {detail.email} · {detail.phone}
                        </p>
                      </div>
                      <div className="flex items-center gap-2">
                        <span
                          className={`rounded-full border px-2.5 py-0.5 text-[10px] font-bold uppercase ${approvalBadgeClass(
                            detail.approvalStatus
                          )}`}
                        >
                          {detail.approvalStatus}
                        </span>
                        <button
                          type="button"
                          onClick={() => setRevealSecrets((prev) => !prev)}
                          className="inline-flex items-center gap-1 rounded-lg border border-zinc-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-zinc-700 hover:bg-zinc-50"
                        >
                          {revealSecrets ? (
                            <>
                              <EyeOff className="h-3.5 w-3.5" />
                              Mask IDs
                            </>
                          ) : (
                            <>
                              <Eye className="h-3.5 w-3.5" />
                              Reveal Decrypted
                            </>
                          )}
                        </button>
                      </div>
                    </div>

                    {/* KYC Details */}
                    <div className="rounded-2xl border border-zinc-200 p-4 space-y-3">
                      <p className="text-xs font-bold uppercase tracking-wider text-zinc-500">
                        KYC &amp; Vehicle Verification
                      </p>
                      <div className="grid grid-cols-2 gap-3 text-xs">
                        <div>
                          <span className="text-zinc-400">PAN Number</span>
                          <p className="mt-0.5 font-mono font-bold text-zinc-950">
                            {revealSecrets
                              ? detail.kyc.panNumber
                              : detail.kyc.panMasked}
                          </p>
                        </div>
                        <div>
                          <span className="text-zinc-400">Aadhaar Number</span>
                          <p className="mt-0.5 font-mono font-bold text-zinc-950">
                            {revealSecrets
                              ? detail.kyc.aadhaarNumber
                              : detail.kyc.aadhaarMasked}
                          </p>
                        </div>
                        <div>
                          <span className="text-zinc-400">Driving License</span>
                          <p className="mt-0.5 font-mono font-semibold text-zinc-800">
                            {detail.kyc.drivingLicenseNumber || "Not provided"}
                          </p>
                        </div>
                        <div>
                          <span className="text-zinc-400">Vehicle</span>
                          <p className="mt-0.5 font-semibold text-zinc-800 capitalize">
                            {detail.vehicle.vehicleType.replace(/_/g, " ")}{" "}
                            {detail.vehicle.vehicleNumber &&
                              `(${detail.vehicle.vehicleNumber})`}
                          </p>
                        </div>
                      </div>
                    </div>

                    {/* Bank Details */}
                    <div className="rounded-2xl border border-zinc-200 p-4 space-y-3">
                      <p className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-zinc-500">
                        <CreditCard className="h-3.5 w-3.5 text-blue-600" />
                        Bank Account &amp; Payout Details
                      </p>
                      <div className="grid grid-cols-2 gap-3 text-xs">
                        <div>
                          <span className="text-zinc-400">Account Holder</span>
                          <p className="mt-0.5 font-semibold text-zinc-950">
                            {detail.bankDetails.accountHolderName}
                          </p>
                        </div>
                        <div>
                          <span className="text-zinc-400">Bank Name</span>
                          <p className="mt-0.5 font-semibold text-zinc-950">
                            {detail.bankDetails.bankName}
                          </p>
                        </div>
                        <div>
                          <span className="text-zinc-400">Account Number</span>
                          <p className="mt-0.5 font-mono font-bold text-zinc-950">
                            {revealSecrets
                              ? detail.bankDetails.accountNumber
                              : detail.bankDetails.accountNumberMasked}
                          </p>
                        </div>
                        <div>
                          <span className="text-zinc-400">IFSC Code</span>
                          <p className="mt-0.5 font-mono font-bold text-zinc-950">
                            {detail.bankDetails.ifscCode}
                          </p>
                        </div>
                        <div className="col-span-2">
                          <span className="text-zinc-400">UPI / Preferred Method</span>
                          <p className="mt-0.5 font-semibold text-zinc-800">
                            {detail.bankDetails.upiId || "No UPI"} · Preferred:{" "}
                            <span className="uppercase text-blue-700">
                              {detail.bankDetails.preferredMethod.replace(/_/g, " ")}
                            </span>
                          </p>
                        </div>
                      </div>
                    </div>

                    {/* Payout & Zone Configuration */}
                    <div className="rounded-2xl border border-zinc-200 bg-slate-50/50 p-4 space-y-3.5">
                      <p className="text-xs font-bold uppercase tracking-wider text-zinc-600">
                        Payout Rates &amp; Coverage Limits
                      </p>

                      <div>
                        <label className="mb-1 block text-xs font-semibold text-zinc-700">
                          Payout Structure
                        </label>
                        <AnimatedDropdown
                          options={PAYOUT_TYPE_OPTIONS}
                          value={payoutType}
                          onChange={(val) =>
                            setPayoutType(
                              val as "fixed_per_delivery" | "base_plus_km"
                            )
                          }
                        />
                      </div>

                      <div className="grid grid-cols-2 gap-3">
                        <div>
                          <label className="mb-1 block text-xs font-semibold text-zinc-700">
                            {payoutType === "base_plus_km"
                              ? "Base Pay (₹)"
                              : "Flat Payout / Delivery (₹)"}
                          </label>
                          <input
                            type="number"
                            min={0}
                            value={basePayoutAmount}
                            onChange={(e) => setBasePayoutAmount(e.target.value)}
                            className="w-full rounded-xl border border-zinc-300 bg-white px-3 py-2 text-sm text-zinc-950 focus:border-blue-600 focus:outline-none"
                          />
                        </div>

                        {payoutType === "base_plus_km" && (
                          <div>
                            <label className="mb-1 block text-xs font-semibold text-zinc-700">
                              Per-Km Rate (₹)
                            </label>
                            <input
                              type="number"
                              min={0}
                              value={perKmRate}
                              onChange={(e) => setPerKmRate(e.target.value)}
                              className="w-full rounded-xl border border-zinc-300 bg-white px-3 py-2 text-sm text-zinc-950 focus:border-blue-600 focus:outline-none"
                            />
                          </div>
                        )}
                      </div>

                      <div className="grid grid-cols-2 gap-3">
                        <div>
                          <label className="mb-1 block text-xs font-semibold text-zinc-700">
                            Max Concurrent Orders
                          </label>
                          <input
                            type="number"
                            min={1}
                            max={15}
                            value={maxConcurrentOrders}
                            onChange={(e) =>
                              setMaxConcurrentOrders(e.target.value)
                            }
                            className="w-full rounded-xl border border-zinc-300 bg-white px-3 py-2 text-sm text-zinc-950 focus:border-blue-600 focus:outline-none"
                          />
                        </div>

                        <div>
                          <label className="mb-1 block text-xs font-semibold text-zinc-700">
                            Max Radius (km)
                          </label>
                          <input
                            type="number"
                            min={1}
                            max={60}
                            value={maxRadiusKm}
                            onChange={(e) => setMaxRadiusKm(e.target.value)}
                            className="w-full rounded-xl border border-zinc-300 bg-white px-3 py-2 text-sm text-zinc-950 focus:border-blue-600 focus:outline-none"
                          />
                        </div>
                      </div>

                      <div>
                        <label className="mb-1 block text-xs font-semibold text-zinc-700">
                          Service Pincodes (comma-separated)
                        </label>
                        <input
                          type="text"
                          value={pincodesInput}
                          onChange={(e) => setPincodesInput(e.target.value)}
                          className="w-full rounded-xl border border-zinc-300 bg-white px-3 py-2 font-mono text-xs text-zinc-950 focus:border-blue-600 focus:outline-none"
                        />
                      </div>
                    </div>

                    {/* Rejection / Suspension Reason Input */}
                    {(detail.approvalStatus === "pending" ||
                      detail.approvalStatus === "approved") && (
                      <div>
                        <label className="mb-1 block text-xs font-semibold text-zinc-700">
                          {detail.approvalStatus === "pending"
                            ? "Rejection Reason (only if rejecting)"
                            : "Suspension Reason (only if pausing access)"}
                        </label>
                        <textarea
                          rows={2}
                          value={actionReason}
                          onChange={(e) => setActionReason(e.target.value)}
                          placeholder="Enter a clear note for the delivery partner..."
                          className="w-full rounded-xl border border-zinc-300 bg-white px-3.5 py-2.5 text-xs text-zinc-950 placeholder:text-zinc-400 focus:border-blue-600 focus:outline-none"
                        />
                      </div>
                    )}
                  </>
                )}
              </div>

              {/* Drawer Footer Actions */}
              {detail && (
                <div className="flex flex-wrap items-center justify-end gap-2.5 border-t border-zinc-100 bg-slate-50/70 px-6 py-4">
                  {detail.approvalStatus === "pending" && (
                    <>
                      <button
                        type="button"
                        disabled={drawerBusy}
                        onClick={() => runPartnerAction("reject")}
                        className="inline-flex items-center gap-1.5 rounded-xl border border-red-200 bg-white px-4 py-2.5 text-xs font-semibold text-red-600 hover:bg-red-50 disabled:opacity-60"
                      >
                        <XCircle className="h-3.5 w-3.5" />
                        Reject
                      </button>
                      <button
                        type="button"
                        disabled={drawerBusy}
                        onClick={() => runPartnerAction("approve")}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-5 py-2.5 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-60"
                      >
                        {drawerBusy ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <CheckCircle2 className="h-3.5 w-3.5" />
                        )}
                        Approve Partner
                      </button>
                    </>
                  )}

                  {detail.approvalStatus === "approved" && (
                    <>
                      <button
                        type="button"
                        disabled={drawerBusy}
                        onClick={() => runPartnerAction("suspend")}
                        className="inline-flex items-center gap-1.5 rounded-xl border border-red-200 bg-white px-4 py-2.5 text-xs font-semibold text-red-600 hover:bg-red-50 disabled:opacity-60"
                      >
                        <Ban className="h-3.5 w-3.5" />
                        Suspend
                      </button>
                      <button
                        type="button"
                        disabled={drawerBusy}
                        onClick={() => runPartnerAction("update_terms")}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-5 py-2.5 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-60"
                      >
                        {drawerBusy ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <Check className="h-3.5 w-3.5" />
                        )}
                        Save Terms
                      </button>
                    </>
                  )}

                  {(detail.approvalStatus === "suspended" ||
                    detail.approvalStatus === "rejected") && (
                    <button
                      type="button"
                      disabled={drawerBusy}
                      onClick={() =>
                        runPartnerAction(
                          detail.approvalStatus === "rejected"
                            ? "approve"
                            : "reactivate"
                        )
                      }
                      className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-5 py-2.5 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-60"
                    >
                      {drawerBusy ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <CheckCircle2 className="h-3.5 w-3.5" />
                      )}
                      {detail.approvalStatus === "rejected"
                        ? "Approve Now"
                        : "Reactivate Partner"}
                    </button>
                  )}
                </div>
              )}
            </motion.aside>
          </div>
        )}
      </AnimatePresence>

      {/* Smart Order Dispatch Modal */}
      <SmartOrderDispatchModal
        open={Boolean(dispatchOrderId)}
        businessId={businessId}
        orderId={dispatchOrderId}
        onClose={() => setDispatchOrderId(null)}
        onDispatched={(msg) => {
          setNotice(msg);
          loadData();
        }}
      />
    </div>
  );
}
