import mongoose from "mongoose";
import { Quotation } from "@/models/Quotation";

export interface StartJobGate {
  canStart: boolean;
  reason: string;
  quoteNumber: string | null;
  quoteStatus: string | null;
}

export type DispatchGateState =
  | "not_required"
  | "not_sent"
  | "draft"
  | "sent"
  | "revision_requested"
  | "rejected"
  | "expired"
  | "approved";

export interface BookingDispatchGate {
  isQuoteBased: boolean;
  canApprove: boolean;
  canAssignTechnician: boolean;
  state: DispatchGateState;
  reason: string;
  quoteId: string | null;
  quoteNumber: string | null;
  quoteStatus: string | null;
}

interface BookingGateInput {
  _id: mongoose.Types.ObjectId | string;
  serviceSnapshot: { pricingType: string };
}

interface QuoteLite {
  id: string;
  quoteNumber: string;
  status: string;
}

function isQuotePricingType(pricingType: string): boolean {
  const normalized = (pricingType || "").trim().toLowerCase();
  return (
    normalized === "quote" ||
    normalized === "quote_based" ||
    normalized === "quote-based" ||
    normalized === "custom_quote"
  );
}

function buildGateFromQuotes(
  pricingType: string,
  quotes: Array<{ quoteNumber: string; status: string }>
): StartJobGate {
  const approved = quotes.find(
    (q) => q.status === "approved" || q.status === "converted"
  );
  if (approved) {
    return {
      canStart: true,
      reason: "",
      quoteNumber: approved.quoteNumber,
      quoteStatus: approved.status,
    };
  }

  const latest = quotes[0];
  if (latest) {
    const statusLabel = latest.status.replace(/_/g, " ");
    return {
      canStart: false,
      reason: `Quotation ${latest.quoteNumber} is currently "${statusLabel}". Customer approval is required before starting this service.`,
      quoteNumber: latest.quoteNumber,
      quoteStatus: latest.status,
    };
  }

  if (isQuotePricingType(pricingType)) {
    return {
      canStart: false,
      reason:
        "This is a quote-based service. The business must send an itemized quotation and the customer must approve it before you can start work.",
      quoteNumber: null,
      quoteStatus: "not_sent",
    };
  }

  return {
    canStart: true,
    reason: "",
    quoteNumber: null,
    quoteStatus: null,
  };
}

function buildBusinessDispatchGateFromQuotes(
  pricingType: string,
  quotes: QuoteLite[]
): BookingDispatchGate {
  const quoteBased = isQuotePricingType(pricingType);

  const approved = quotes.find(
    (q) => q.status === "approved" || q.status === "converted"
  );

  if (!quoteBased) {
    const ref = approved ?? quotes[0] ?? null;
    return {
      isQuoteBased: false,
      canApprove: true,
      canAssignTechnician: true,
      state: "not_required",
      reason: "",
      quoteId: ref?.id ?? null,
      quoteNumber: ref?.quoteNumber ?? null,
      quoteStatus: ref?.status ?? null,
    };
  }

  if (approved) {
    return {
      isQuoteBased: true,
      canApprove: true,
      canAssignTechnician: true,
      state: "approved",
      reason: "",
      quoteId: approved.id,
      quoteNumber: approved.quoteNumber,
      quoteStatus: approved.status,
    };
  }

  const latest = quotes[0];
  if (!latest) {
    return {
      isQuoteBased: true,
      canApprove: false,
      canAssignTechnician: false,
      state: "not_sent",
      reason:
        "This is a quote-based service. Send a quotation to the customer and wait for their approval before confirming the booking or assigning a technician.",
      quoteId: null,
      quoteNumber: null,
      quoteStatus: "not_sent",
    };
  }

  if (latest.status === "draft") {
    return {
      isQuoteBased: true,
      canApprove: false,
      canAssignTechnician: false,
      state: "draft",
      reason: `Quotation ${latest.quoteNumber} is still a draft. Send it to the customer and wait for their approval before confirming or assigning a technician.`,
      quoteId: latest.id,
      quoteNumber: latest.quoteNumber,
      quoteStatus: latest.status,
    };
  }

  if (latest.status === "revision_requested") {
    return {
      isQuoteBased: true,
      canApprove: false,
      canAssignTechnician: false,
      state: "revision_requested",
      reason: `Customer requested a revision on ${latest.quoteNumber}. Send a revised quotation and get customer approval before confirming or assigning a technician.`,
      quoteId: latest.id,
      quoteNumber: latest.quoteNumber,
      quoteStatus: latest.status,
    };
  }

  if (latest.status === "rejected") {
    return {
      isQuoteBased: true,
      canApprove: false,
      canAssignTechnician: false,
      state: "rejected",
      reason: `Customer rejected quotation ${latest.quoteNumber}. Send a new quotation and get customer approval before confirming or assigning a technician.`,
      quoteId: latest.id,
      quoteNumber: latest.quoteNumber,
      quoteStatus: latest.status,
    };
  }

  if (latest.status === "expired") {
    return {
      isQuoteBased: true,
      canApprove: false,
      canAssignTechnician: false,
      state: "expired",
      reason: `Quotation ${latest.quoteNumber} has expired. Send a fresh quotation and get customer approval before confirming or assigning a technician.`,
      quoteId: latest.id,
      quoteNumber: latest.quoteNumber,
      quoteStatus: latest.status,
    };
  }

  // sent / pending customer action
  return {
    isQuoteBased: true,
    canApprove: false,
    canAssignTechnician: false,
    state: "sent",
    reason: `Quotation ${latest.quoteNumber} has been sent. You cannot confirm this booking or assign a technician until the customer approves it.`,
    quoteId: latest.id,
    quoteNumber: latest.quoteNumber,
    quoteStatus: latest.status,
  };
}

export async function evaluateStartJobGate(
  booking: BookingGateInput
): Promise<StartJobGate> {
  const quotes = await Quotation.find({ bookingId: booking._id })
    .select("quoteNumber status createdAt")
    .sort({ createdAt: -1 })
    .lean();

  return buildGateFromQuotes(booking.serviceSnapshot.pricingType, quotes);
}

export async function getStartGatesForBookings(
  bookings: BookingGateInput[]
): Promise<Map<string, StartJobGate>> {
  const ids = bookings.map((b) => b._id);
  const allQuotes =
    ids.length > 0
      ? await Quotation.find({ bookingId: { $in: ids } })
          .select("bookingId quoteNumber status createdAt")
          .sort({ createdAt: -1 })
          .lean()
      : [];

  const quotesByBooking = new Map<
    string,
    Array<{ quoteNumber: string; status: string }>
  >();

  for (const q of allQuotes) {
    const key = q.bookingId?.toString();
    if (!key) continue;
    const list = quotesByBooking.get(key) ?? [];
    list.push({ quoteNumber: q.quoteNumber, status: q.status });
    quotesByBooking.set(key, list);
  }

  const result = new Map<string, StartJobGate>();
  for (const b of bookings) {
    const key = b._id.toString();
    result.set(
      key,
      buildGateFromQuotes(
        b.serviceSnapshot.pricingType,
        quotesByBooking.get(key) ?? []
      )
    );
  }

  return result;
}

export async function evaluateBusinessDispatchGate(
  booking: BookingGateInput
): Promise<BookingDispatchGate> {
  const quotes = await Quotation.find({ bookingId: booking._id })
    .select("quoteNumber status createdAt")
    .sort({ createdAt: -1 })
    .lean();

  return buildBusinessDispatchGateFromQuotes(
    booking.serviceSnapshot.pricingType,
    quotes.map((q) => ({
      id: q._id.toString(),
      quoteNumber: q.quoteNumber,
      status: q.status,
    }))
  );
}

export async function getBusinessDispatchGatesForBookings(
  bookings: BookingGateInput[]
): Promise<Map<string, BookingDispatchGate>> {
  const ids = bookings.map((b) => b._id);
  const allQuotes =
    ids.length > 0
      ? await Quotation.find({ bookingId: { $in: ids } })
          .select("bookingId quoteNumber status createdAt")
          .sort({ createdAt: -1 })
          .lean()
      : [];

  const quotesByBooking = new Map<string, QuoteLite[]>();

  for (const q of allQuotes) {
    const key = q.bookingId?.toString();
    if (!key) continue;
    const list = quotesByBooking.get(key) ?? [];
    list.push({
      id: q._id.toString(),
      quoteNumber: q.quoteNumber,
      status: q.status,
    });
    quotesByBooking.set(key, list);
  }

  const result = new Map<string, BookingDispatchGate>();
  for (const b of bookings) {
    const key = b._id.toString();
    result.set(
      key,
      buildBusinessDispatchGateFromQuotes(
        b.serviceSnapshot.pricingType,
        quotesByBooking.get(key) ?? []
      )
    );
  }

  return result;
}
