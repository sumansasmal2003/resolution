"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { AnimatePresence, motion } from "framer-motion";
import {
  AlertCircle,
  Building2,
  Calendar,
  CheckCircle2,
  Clock,
  Loader2,
  MapPin,
  Search,
  ShieldCheck,
  Star,
  X,
} from "lucide-react";
import {
  AnimatedDropdown,
  type DropdownOption,
} from "@/components/ui/AnimatedDropdown";

interface MarketplaceService {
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
  totalBookings: number;
  sector: { id: string; name: string } | null;
  business: {
    id: string;
    name: string;
    city: string;
    state: string;
    servicePincodes: string[];
    ratingAvg: number;
    ratingCount: number;
    isGstRegistered: boolean;
    defaultTaxRate: number;
  } | null;
}

const PRICING_FILTERS: DropdownOption[] = [
  { value: "all", label: "All Pricing Types" },
  { value: "fixed", label: "Fixed Price" },
  { value: "hourly", label: "Hourly Rate" },
  { value: "quote", label: "Quote / Inspection" },
];

const TIME_SLOTS = [
  "09:00 AM - 11:00 AM",
  "11:00 AM - 01:00 PM",
  "02:00 PM - 04:00 PM",
  "04:00 PM - 06:00 PM",
  "06:00 PM - 08:00 PM",
];

function getTomorrowDate(): string {
  const d = new Date();
  d.setDate(d.getDate() + 1);
  return d.toISOString().slice(0, 10);
}

export default function CustomerMarketplacePage() {
  const router = useRouter();

  const [sectorOptions, setSectorOptions] = useState<DropdownOption[]>([
    { value: "all", label: "All Sectors" },
  ]);
  const [services, setServices] = useState<MarketplaceService[]>([]);
  const [loading, setLoading] = useState(true);

  // Filters
  const [searchQuery, setSearchQuery] = useState("");
  const [sectorId, setSectorId] = useState("all");
  const [pincode, setPincode] = useState("");
  const [pricingType, setPricingType] = useState("all");

  // Booking Modal State
  const [selectedService, setSelectedService] =
    useState<MarketplaceService | null>(null);
  const [scheduledDate, setScheduledDate] = useState(getTomorrowDate());
  const [scheduledSlot, setScheduledSlot] = useState(TIME_SLOTS[0]);
  const [customerPhone, setCustomerPhone] = useState("");
  const [line1, setLine1] = useState("");
  const [city, setCity] = useState("");
  const [stateName, setStateName] = useState("");
  const [bookingPincode, setBookingPincode] = useState("");
  const [customerNotes, setCustomerNotes] = useState("");
  const [bookingBusy, setBookingBusy] = useState(false);
  const [bookingError, setBookingError] = useState("");

  useEffect(() => {
    async function loadMeta() {
      const [secRes, meRes] = await Promise.all([
        fetch("/api/v1/sectors"),
        fetch("/api/v1/auth/me"),
      ]);
      const [secJson, meJson] = await Promise.all([
        secRes.json(),
        meRes.json(),
      ]);

      if (secRes.ok && secJson.success) {
        const opts: DropdownOption[] = [
          { value: "all", label: "All Sectors" },
          ...secJson.data.sectors.map((s: { id: string; name: string }) => ({
            value: s.id,
            label: s.name,
          })),
        ];
        setSectorOptions(opts);
      }

      if (meRes.ok && meJson.success && meJson.data.user?.phone) {
        setCustomerPhone(meJson.data.user.phone);
      }
    }
    loadMeta();
  }, []);

  const fetchServices = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (searchQuery.trim()) params.set("q", searchQuery.trim());
      if (sectorId !== "all") params.set("sectorId", sectorId);
      if (pincode.trim()) params.set("pincode", pincode.trim());
      if (pricingType !== "all") params.set("pricingType", pricingType);

      const res = await fetch(
        `/api/v1/marketplace/services?${params.toString()}`,
        { cache: "no-store" }
      );
      const json = await res.json();
      if (res.ok && json.success) {
        setServices(json.data.services);
      }
    } finally {
      setLoading(false);
    }
  }, [searchQuery, sectorId, pincode, pricingType]);

  useEffect(() => {
    const timer = setTimeout(() => {
      fetchServices();
    }, 250);
    return () => clearTimeout(timer);
  }, [fetchServices]);

  function openBookingModal(svc: MarketplaceService) {
    setSelectedService(svc);
    setBookingError("");
    if (svc.business) {
      setCity(svc.business.city || "");
      setStateName(svc.business.state || "");
      setBookingPincode(
        pincode.trim() || svc.business.servicePincodes[0] || ""
      );
    }
  }

  async function handleConfirmBooking(e: FormEvent) {
    e.preventDefault();
    if (!selectedService) return;

    setBookingError("");
    setBookingBusy(true);
    try {
      const res = await fetch("/api/v1/customer/bookings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          serviceId: selectedService.id,
          scheduledDate,
          scheduledSlot,
          customerPhone,
          customerNotes,
          address: {
            line1,
            city,
            state: stateName,
            pincode: bookingPincode,
          },
        }),
      });
      const json = await res.json();

      if (!res.ok || !json.success) {
        setBookingError(json.message || "Could not complete booking.");
        return;
      }

      setSelectedService(null);
      router.push(
        `/customer/bookings?created=${encodeURIComponent(
          json.data.booking.bookingNumber
        )}`
      );
    } catch {
      setBookingError("Network error while submitting booking.");
    } finally {
      setBookingBusy(false);
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-zinc-950">
          Explore Verified Services
        </h1>
        <p className="mt-1 text-sm text-zinc-500">
          Search KYC-verified businesses across AC, Painting, Electrical,
          Plumbing, and more.
        </p>
      </div>

      {/* Filter Bar */}
      <div className="grid gap-3 rounded-xl border border-zinc-200 bg-white p-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="relative">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-400" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search AC, painting, wiring..."
            className="w-full rounded-lg border border-zinc-300 bg-white py-2.5 pl-9 pr-3 text-sm focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
          />
        </div>

        <AnimatedDropdown
          options={sectorOptions}
          value={sectorId}
          onChange={setSectorId}
        />

        <div className="relative">
          <MapPin className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-400" />
          <input
            type="text"
            value={pincode}
            onChange={(e) => setPincode(e.target.value.replace(/\s+/g, ""))}
            placeholder="Filter by pincode (e.g. 721301)"
            className="w-full rounded-lg border border-zinc-300 bg-white py-2.5 pl-9 pr-3 text-sm focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
          />
        </div>

        <AnimatedDropdown
          options={PRICING_FILTERS}
          value={pricingType}
          onChange={setPricingType}
        />
      </div>

      {/* Service Results */}
      {loading ? (
        <div className="flex items-center justify-center py-20 text-sm text-zinc-500">
          <Loader2 className="mr-2 h-4 w-4 animate-spin" />
          Searching verified providers...
        </div>
      ) : services.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-zinc-300 bg-white p-12 text-center">
          <Search className="mx-auto mb-3 h-8 w-8 text-zinc-300" />
          <p className="text-sm font-semibold text-zinc-800">
            No matching verified services found
          </p>
          <p className="mt-1 text-xs text-zinc-500">
            Try clearing your pincode or sector filter. Only services from
            Admin-approved businesses appear here.
          </p>
        </div>
      ) : (
        <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-3">
          {services.map((svc) => (
            <div
              key={svc.id}
              className="flex flex-col justify-between rounded-2xl border border-zinc-200 bg-white p-5 transition-colors hover:border-blue-300"
            >
              <div>
                <div className="flex items-center justify-between gap-2">
                  <span className="rounded-md bg-blue-50 px-2.5 py-0.5 text-xs font-semibold text-blue-700">
                    {svc.sector?.name}
                  </span>
                  <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700">
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    KYC Verified
                  </span>
                </div>

                <h3 className="mt-3 text-base font-bold text-zinc-950">
                  {svc.title}
                </h3>

                {svc.business && (
                  <div className="mt-1 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs">
                    <p className="flex items-center gap-1.5 font-medium text-zinc-600">
                      <Building2 className="h-3.5 w-3.5 text-zinc-400" />
                      {svc.business.name} · {svc.business.city}
                    </p>
                    {(svc.business.ratingCount ?? 0) > 0 && (
                      <span className="inline-flex items-center gap-1 rounded bg-amber-50 px-1.5 py-0.5 font-semibold text-amber-700">
                        <Star className="h-3 w-3 fill-amber-400 text-amber-400" />
                        {svc.business.ratingAvg.toFixed(1)}
                        <span className="font-normal text-zinc-500">
                          ({svc.business.ratingCount})
                        </span>
                      </span>
                    )}
                  </div>
                )}

                {svc.description && (
                  <p className="mt-2.5 line-clamp-2 text-xs leading-relaxed text-zinc-600">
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
                      {svc.warrantyDays}d warranty
                    </span>
                  )}
                </div>

                {svc.inclusions.length > 0 && (
                  <ul className="mt-3 space-y-1 border-t border-zinc-100 pt-3 text-xs text-zinc-600">
                    {svc.inclusions.slice(0, 3).map((inc, idx) => (
                      <li
                        key={`${svc.id}-inc-${idx}`}
                        className="flex items-start gap-1.5"
                      >
                        <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-blue-600" />
                        <span className="truncate">{inc}</span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              <div className="mt-5 flex items-center justify-between border-t border-zinc-100 pt-4">
                <div>
                  <p className="text-lg font-extrabold text-zinc-950">
                    {svc.pricingType === "quote"
                      ? "Quote"
                      : `₹${svc.basePrice.toLocaleString("en-IN")}`}
                  </p>
                  <p className="text-[11px] text-zinc-400">
                    {svc.pricingType === "hourly"
                      ? "per hour"
                      : svc.pricingType === "fixed"
                      ? "fixed price"
                      : "inspection"}
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => openBookingModal(svc)}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-blue-700"
                >
                  <Calendar className="h-3.5 w-3.5" />
                  Book Now
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Animated Booking Modal */}
      <AnimatePresence>
        {selectedService && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setSelectedService(null)}
              className="fixed inset-0 bg-zinc-950/50"
            />
            <motion.div
              initial={{ opacity: 0, scale: 0.96, y: 12 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.96, y: 12 }}
              transition={{ duration: 0.18 }}
              className="relative z-10 max-h-[90vh] w-full max-w-xl overflow-y-auto rounded-2xl border border-zinc-200 bg-white p-6 shadow-xl"
            >
              <div className="flex items-start justify-between gap-3 border-b border-zinc-100 pb-4">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-xs font-semibold text-blue-600">
                      {selectedService.business?.name}
                    </span>
                    {selectedService.business &&
                      selectedService.business.ratingCount > 0 && (
                        <span className="inline-flex items-center gap-1 text-xs font-semibold text-amber-700">
                          <Star className="h-3 w-3 fill-amber-400 text-amber-400" />
                          {selectedService.business.ratingAvg.toFixed(1)} (
                          {selectedService.business.ratingCount})
                        </span>
                      )}
                  </div>
                  <h2 className="mt-0.5 text-lg font-bold text-zinc-950">
                    Book: {selectedService.title}
                  </h2>
                  <p className="mt-0.5 text-xs text-zinc-500">
                    {selectedService.pricingType === "quote"
                      ? "Inspection / custom quotation (approved before work begins)"
                      : `Base Price: ₹${selectedService.basePrice.toLocaleString(
                          "en-IN"
                        )}${
                          selectedService.business?.isGstRegistered
                            ? ` + ${selectedService.business.defaultTaxRate}% GST`
                            : ""
                        }`}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedService(null)}
                  className="rounded-lg p-1.5 text-zinc-400 hover:bg-zinc-100 hover:text-zinc-800"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>

              {bookingError && (
                <div className="mt-4 flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 p-3 text-xs text-red-700">
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                  <span>{bookingError}</span>
                </div>
              )}

              <form onSubmit={handleConfirmBooking} className="mt-4 space-y-4">
                <div className="grid gap-4 sm:grid-cols-2">
                  <div>
                    <label className="mb-1.5 block text-xs font-semibold text-zinc-700">
                      Preferred Date *
                    </label>
                    <input
                      type="date"
                      required
                      min={new Date().toISOString().slice(0, 10)}
                      value={scheduledDate}
                      onChange={(e) => setScheduledDate(e.target.value)}
                      className="w-full rounded-lg border border-zinc-300 px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
                    />
                  </div>

                  <div>
                    <label className="mb-1.5 block text-xs font-semibold text-zinc-700">
                      Contact Phone *
                    </label>
                    <input
                      type="tel"
                      required
                      value={customerPhone}
                      onChange={(e) => setCustomerPhone(e.target.value)}
                      placeholder="+91 98765 43210"
                      className="w-full rounded-lg border border-zinc-300 px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
                    />
                  </div>
                </div>

                {/* Time Slot Chips */}
                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-zinc-700">
                    Select Time Slot *
                  </label>
                  <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                    {TIME_SLOTS.map((slot) => {
                      const active = scheduledSlot === slot;
                      return (
                        <button
                          key={slot}
                          type="button"
                          onClick={() => setScheduledSlot(slot)}
                          className={`rounded-lg border px-2.5 py-2 text-xs font-semibold transition-colors ${
                            active
                              ? "border-blue-600 bg-blue-50 text-blue-700"
                              : "border-zinc-200 bg-white text-zinc-600 hover:bg-zinc-50"
                          }`}
                        >
                          {slot}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-zinc-700">
                    Service Address *
                  </label>
                  <input
                    type="text"
                    required
                    value={line1}
                    onChange={(e) => setLine1(e.target.value)}
                    placeholder="House/Flat No., Street, Landmark"
                    className="w-full rounded-lg border border-zinc-300 px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
                  />
                </div>

                <div className="grid gap-3 sm:grid-cols-3">
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-zinc-700">
                      City *
                    </label>
                    <input
                      type="text"
                      required
                      value={city}
                      onChange={(e) => setCity(e.target.value)}
                      className="w-full rounded-lg border border-zinc-300 px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-zinc-700">
                      State *
                    </label>
                    <input
                      type="text"
                      required
                      value={stateName}
                      onChange={(e) => setStateName(e.target.value)}
                      className="w-full rounded-lg border border-zinc-300 px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-zinc-700">
                      Pincode *
                    </label>
                    <input
                      type="text"
                      required
                      value={bookingPincode}
                      onChange={(e) => setBookingPincode(e.target.value)}
                      className="w-full rounded-lg border border-zinc-300 px-3 py-2 font-mono text-sm focus:border-blue-600 focus:outline-none"
                    />
                  </div>
                </div>

                {selectedService.business &&
                  selectedService.business.servicePincodes.length > 0 && (
                    <p className="text-[11px] text-zinc-500">
                      Provider serves pincodes:{" "}
                      <span className="font-mono font-medium text-zinc-700">
                        {selectedService.business.servicePincodes.join(", ")}
                      </span>
                    </p>
                  )}

                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-zinc-700">
                    Special Instructions (Optional)
                  </label>
                  <textarea
                    rows={2}
                    value={customerNotes}
                    onChange={(e) => setCustomerNotes(e.target.value)}
                    placeholder="e.g., Split AC outdoor unit is on 2nd-floor balcony..."
                    className="w-full rounded-lg border border-zinc-300 px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
                  />
                </div>

                <div className="flex items-center justify-end gap-2 border-t border-zinc-100 pt-4">
                  <button
                    type="button"
                    onClick={() => setSelectedService(null)}
                    className="rounded-lg border border-zinc-200 px-4 py-2 text-xs font-semibold text-zinc-700 hover:bg-zinc-50"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={bookingBusy}
                    className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-5 py-2 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-60"
                  >
                    {bookingBusy && (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    )}
                    Confirm Booking
                  </button>
                </div>
              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}
