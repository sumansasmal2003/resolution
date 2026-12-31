import mongoose, { type AnyBulkWriteOperation } from "mongoose";
import { round2 } from "@/lib/billing-math";
import {
  LedgerEntry,
  type ILedgerEntry,
  type LedgerCategory,
  type LedgerDirection,
  type LedgerEntityType,
  type LedgerSourceType,
  type LedgerStatus,
} from "@/models/LedgerEntry";
import { Business } from "@/models/Business";
import { Booking } from "@/models/Booking";
import { DeliveryPartnerProfile } from "@/models/DeliveryPartnerProfile";
import { Invoice } from "@/models/Invoice";
import { Order } from "@/models/Order";
import { PayoutRequest } from "@/models/PayoutRequest";
import { TechnicianProfile } from "@/models/TechnicianProfile";
import { User } from "@/models/User";

export interface LedgerRowDTO {
  id: string;
  entryNumber: string;
  entityType: LedgerEntityType;
  entityId: string;
  entityName: string;
  businessName: string;
  direction: LedgerDirection;
  category: LedgerCategory;
  status: LedgerStatus;
  grossAmount: number;
  platformFee: number;
  deliveryDeduction: number;
  netAmount: number;
  runningBalance: number;
  sourceType: LedgerSourceType;
  sourceId: string;
  referenceNumber: string;
  title: string;
  description: string;
  counterpartyName: string;
  paymentMethod: string;
  occurredAt: string;
}

export interface LedgerSummaryDTO {
  totalEntries: number;
  grossVolume: number;
  totalCredits: number;
  totalDebits: number;
  totalPlatformFees: number;
  totalDeliveryDeductions: number;
  pendingCredits: number;
  pendingPayouts: number;
  paidPayouts: number;
  netBalance: number;
  walletBalance: number | null;
}

export interface AdminEntityLedgerSummary {
  entityType: LedgerEntityType;
  entityId: string;
  userId: string;
  name: string;
  subtitle: string;
  status: string;
  entryCount: number;
  grossVolume: number;
  totalCredits: number;
  totalDebits: number;
  platformFees: number;
  pendingPayouts: number;
  paidPayouts: number;
  netBalance: number;
  walletBalance: number | null;
  lastActivityAt: string | null;
}

type RawDoc = Record<string, unknown>;

function toObjectId(val: unknown): mongoose.Types.ObjectId | null {
  if (!val) return null;
  if (val instanceof mongoose.Types.ObjectId) return val;
  if (typeof val === "object" && "_id" in (val as RawDoc)) {
    return toObjectId((val as RawDoc)._id);
  }
  const s = String(val);
  return mongoose.Types.ObjectId.isValid(s)
    ? new mongoose.Types.ObjectId(s)
    : null;
}

function toNum(val: unknown): number {
  const n = Number(val);
  return Number.isFinite(n) ? round2(Math.max(0, n)) : 0;
}

function toDate(val: unknown, fallback = new Date()): Date {
  if (!val) return fallback;
  const d = new Date(val as string | number | Date);
  return Number.isNaN(d.getTime()) ? fallback : d;
}

function makeEntryNumber(prefix: string, ref: string, id: mongoose.Types.ObjectId): string {
  const tail = (ref || id.toString().slice(-6))
    .replace(/[^A-Za-z0-9]/g, "")
    .slice(-8)
    .toUpperCase();
  return `LDG-${prefix}-${tail}`;
}

function buildUpsertOp(
  doc: Omit<ILedgerEntry, "_id" | "createdAt" | keyof mongoose.Document>
): AnyBulkWriteOperation<ILedgerEntry> {
  return {
    updateOne: {
      filter: { idempotencyKey: doc.idempotencyKey },
      update: {
        $set: {
          entityName: doc.entityName,
          businessName: doc.businessName,
          status: doc.status,
          grossAmount: doc.grossAmount,
          platformFee: doc.platformFee,
          deliveryDeduction: doc.deliveryDeduction,
          netAmount: doc.netAmount,
          title: doc.title,
          description: doc.description,
          counterpartyName: doc.counterpartyName,
          paymentMethod: doc.paymentMethod,
          occurredAt: doc.occurredAt,
        },
        $setOnInsert: {
          idempotencyKey: doc.idempotencyKey,
          entryNumber: doc.entryNumber,
          entityType: doc.entityType,
          entityId: doc.entityId,
          userId: doc.userId ?? null,
          businessId: doc.businessId ?? null,
          direction: doc.direction,
          category: doc.category,
          sourceType: doc.sourceType,
          sourceId: doc.sourceId,
          referenceNumber: doc.referenceNumber,
        },
      },
      upsert: true,
    },
  };
}

/**
 * Safely reconciles Orders, Bookings, Standalone Invoices, and PayoutRequests
 * into the LedgerEntry collection without duplicating existing entries.
 */
export async function syncFinancialLedger(scope?: {
  businessId?: string;
  userId?: string;
}): Promise<number> {
  const orderFilter: RawDoc = {};
  const bookingFilter: RawDoc = {};
  const invoiceFilter: RawDoc = {
    sourceType: { $nin: ["order", "booking"] },
    amountPaid: { $gt: 0 },
    status: { $ne: "void" },
  };
  const payoutFilter: RawDoc = {};

  if (scope?.businessId && mongoose.Types.ObjectId.isValid(scope.businessId)) {
    const bObj = new mongoose.Types.ObjectId(scope.businessId);
    orderFilter.businessId = bObj;
    bookingFilter.businessId = bObj;
    invoiceFilter.businessId = bObj;
    payoutFilter.businessId = bObj;
  }

  if (scope?.userId && mongoose.Types.ObjectId.isValid(scope.userId)) {
    const uObj = new mongoose.Types.ObjectId(scope.userId);
    orderFilter.$or = [{ customerId: uObj }, { deliveryPartnerUserId: uObj }];
    bookingFilter.$or = [
      { customerId: uObj },
      { technicianUserId: uObj },
      { assignedTechnicianUserId: uObj },
    ];
    invoiceFilter.customerUserId = uObj;
    payoutFilter.requestedByUserId = uObj;
  }

  const [orders, bookings, invoices, payouts, businesses, users, techProfiles, delProfiles] =
    await Promise.all([
      Order.find(orderFilter).lean(),
      Booking.find(bookingFilter).lean(),
      Invoice.find(invoiceFilter).lean(),
      PayoutRequest.find(payoutFilter).lean(),
      Business.find({}).select("name ownerId").lean(),
      User.find({}).select("name email").lean(),
      TechnicianProfile.find({}).select("userId businessId").lean(),
      DeliveryPartnerProfile.find({}).select("userId businessId").lean(),
    ]);

  const bizMap = new Map(
    businesses.map((b) => [
      b._id.toString(),
      { name: b.name, ownerId: toObjectId(b.ownerId) },
    ])
  );
  const userMap = new Map(
    users.map((u) => [u._id.toString(), u.name || u.email || "User"])
  );
  const techUserByProfile = new Map(
    techProfiles.map((t) => [t._id.toString(), toObjectId(t.userId)])
  );
  const delUserByProfile = new Map(
    delProfiles.map((d) => [d._id.toString(), toObjectId(d.userId)])
  );

  const ops: AnyBulkWriteOperation<ILedgerEntry>[] = [];

  // 1. PRODUCT ORDERS -> Business Revenue + Delivery Partner Earning + Customer Spend/Refund
  for (const o of orders) {
    const bizId = toObjectId(o.businessId);
    const custId = toObjectId(o.customerId);
    if (!bizId) continue;

    const bizInfo = bizMap.get(bizId.toString());
    const bizName = bizInfo?.name ?? "Business";
    const custName = custId ? userMap.get(custId.toString()) ?? "Customer" : "Customer";

    const grandTotal = toNum(o.pricing?.grandTotal);
    const platformFee = toNum(o.pricing?.platformCommissionAmount);
    const rawBizNet = toNum(o.pricing?.businessNetAmount);
    const deliveryFee =
      o.deliveryPartnerProfileId && o.deliveryStatus === "delivered"
        ? toNum(o.deliveryPayoutAmount)
        : 0;
    const netBizRevenue = round2(Math.max(0, rawBizNet - deliveryFee));

    const isCancelled = o.fulfillmentStatus === "cancelled";
    const isDelivered = o.fulfillmentStatus === "delivered";
    const isPaid = o.paymentStatus === "paid";

    // 1A. Business Order Revenue
    if (!isCancelled && grandTotal > 0) {
      ops.push(
        buildUpsertOp({
          idempotencyKey: `order:${o._id.toString()}:business`,
          entryNumber: makeEntryNumber("ORD", o.orderNumber, o._id),
          entityType: "business",
          entityId: bizId,
          entityName: bizName,
          userId: bizInfo?.ownerId ?? null,
          businessId: bizId,
          businessName: bizName,
          direction: "credit",
          category: "product_order_revenue",
          status: isDelivered ? "posted" : "pending",
          grossAmount: grandTotal,
          platformFee,
          deliveryDeduction: deliveryFee,
          netAmount: netBizRevenue,
          sourceType: "order",
          sourceId: o._id,
          referenceNumber: o.orderNumber,
          title: `Product Order ${o.orderNumber}`,
          description: isDelivered
            ? `Delivered · Commission ₹${platformFee}${deliveryFee > 0 ? ` · Delivery ₹${deliveryFee}` : ""}`
            : `Order ${o.fulfillmentStatus} · Settles on delivery`,
          counterpartyName: custName,
          paymentMethod: o.paymentMethod,
          occurredAt: toDate(o.deliveredAt || o.createdAt),
        })
      );
    }

    // 1B. Delivery Partner Earning
    const delProfileId = toObjectId(o.deliveryPartnerProfileId);
    const delUserId =
      toObjectId(o.deliveryPartnerUserId) ??
      (delProfileId ? delUserByProfile.get(delProfileId.toString()) ?? null : null);
    const riderPayout = toNum(o.deliveryPayoutAmount);

    if (delProfileId && riderPayout > 0 && !isCancelled) {
      const riderName = delUserId
        ? userMap.get(delUserId.toString()) ?? "Delivery Partner"
        : "Delivery Partner";

      ops.push(
        buildUpsertOp({
          idempotencyKey: `order:${o._id.toString()}:delivery`,
          entryNumber: makeEntryNumber("DEL", o.orderNumber, o._id),
          entityType: "delivery_partner",
          entityId: delProfileId,
          entityName: riderName,
          userId: delUserId,
          businessId: bizId,
          businessName: bizName,
          direction: "credit",
          category: "delivery_order_earning",
          status: o.deliveryStatus === "delivered" ? "posted" : "pending",
          grossAmount: riderPayout,
          platformFee: 0,
          deliveryDeduction: 0,
          netAmount: riderPayout,
          sourceType: "order",
          sourceId: o._id,
          referenceNumber: o.orderNumber,
          title: `Delivery Drop ${o.orderNumber}`,
          description:
            o.deliveryStatus === "delivered"
              ? `Delivered (~${toNum(o.deliveryDistanceKm)} km) for ${bizName}`
              : `Assigned (${String(o.deliveryStatus).replace(/_/g, " ")})`,
          counterpartyName: bizName,
          paymentMethod: o.paymentMethod,
          occurredAt: toDate(o.deliveredAt || o.createdAt),
        })
      );
    }

    // 1C. Customer Spend & Refund
    if (custId && grandTotal > 0) {
      ops.push(
        buildUpsertOp({
          idempotencyKey: `order:${o._id.toString()}:customer`,
          entryNumber: makeEntryNumber("CST", o.orderNumber, o._id),
          entityType: "customer",
          entityId: custId,
          entityName: custName,
          userId: custId,
          businessId: bizId,
          businessName: bizName,
          direction: "debit",
          category: "customer_order_spend",
          status: isCancelled ? "reversed" : isPaid ? "posted" : "pending",
          grossAmount: grandTotal,
          platformFee: 0,
          deliveryDeduction: 0,
          netAmount: grandTotal,
          sourceType: "order",
          sourceId: o._id,
          referenceNumber: o.orderNumber,
          title: `Order ${o.orderNumber} · ${bizName}`,
          description: `${o.items?.length ?? 0} item(s) · ${o.paymentMethod.toUpperCase()} (${o.paymentStatus})`,
          counterpartyName: bizName,
          paymentMethod: o.paymentMethod,
          occurredAt: toDate(o.createdAt),
        })
      );

      if (o.paymentStatus === "refunded") {
        ops.push(
          buildUpsertOp({
            idempotencyKey: `order:${o._id.toString()}:customer_refund`,
            entryNumber: makeEntryNumber("RFD", o.orderNumber, o._id),
            entityType: "customer",
            entityId: custId,
            entityName: custName,
            userId: custId,
            businessId: bizId,
            businessName: bizName,
            direction: "credit",
            category: "customer_refund",
            status: "posted",
            grossAmount: grandTotal,
            platformFee: 0,
            deliveryDeduction: 0,
            netAmount: grandTotal,
            sourceType: "order",
            sourceId: o._id,
            referenceNumber: o.orderNumber,
            title: `Refund for ${o.orderNumber}`,
            description: o.cancellationReason || "Order refunded",
            counterpartyName: bizName,
            paymentMethod: o.paymentMethod,
            occurredAt: toDate(o.cancelledAt || o.updatedAt),
          })
        );
      }
    }
  }

  // 2. SERVICE BOOKINGS -> Business Service Revenue + Technician Earning + Customer Spend
  for (const rawBooking of bookings) {
    const b = rawBooking as unknown as RawDoc;
    const bookingId = toObjectId(b._id);
    const bizId = toObjectId(b.businessId);
    const custId = toObjectId(b.customerId);
    if (!bookingId || !bizId) continue;

    const bizInfo = bizMap.get(bizId.toString());
    const bizName = bizInfo?.name ?? "Business";
    const custName = custId ? userMap.get(custId.toString()) ?? "Customer" : "Customer";

    const pricing = (b.pricing as RawDoc | undefined) ?? {};
    const statusStr = String(b.status ?? "").toLowerCase();
    const isCancelled = statusStr === "cancelled" || statusStr === "rejected";
    const isCompleted = statusStr === "completed";
    const bookingRef = String(
      b.bookingNumber ?? b.referenceNumber ?? bookingId.toString().slice(-6).toUpperCase()
    );

    const gross = toNum(
      pricing.grandTotal ?? pricing.finalTotal ?? pricing.totalAmount ?? b.finalAmount ?? b.totalAmount ?? pricing.basePrice
    );
    const platformFee = toNum(
      pricing.platformCommissionAmount ?? pricing.commissionAmount ?? 0
    );
    const techPayout = toNum(
      pricing.technicianPayoutAmount ??
        pricing.technicianEarning ??
        pricing.technicianShare ??
        b.technicianPayoutAmount ??
        0
    );
    const bizNet = toNum(
      pricing.businessNetAmount ?? Math.max(0, gross - platformFee - techPayout)
    );
    const payStatus = String(b.paymentStatus ?? "").toLowerCase();
    const isPaid = payStatus === "paid" || isCompleted;

    if (!isCancelled && gross > 0) {
      ops.push(
        buildUpsertOp({
          idempotencyKey: `booking:${bookingId.toString()}:business`,
          entryNumber: makeEntryNumber("BKG", bookingRef, bookingId),
          entityType: "business",
          entityId: bizId,
          entityName: bizName,
          userId: bizInfo?.ownerId ?? null,
          businessId: bizId,
          businessName: bizName,
          direction: "credit",
          category: "service_booking_revenue",
          status: isCompleted ? "posted" : "pending",
          grossAmount: gross,
          platformFee,
          deliveryDeduction: techPayout,
          netAmount: bizNet,
          sourceType: "booking",
          sourceId: bookingId,
          referenceNumber: bookingRef,
          title: `Service Booking ${bookingRef}`,
          description: isCompleted
            ? `Completed · Commission ₹${platformFee}${techPayout > 0 ? ` · Tech Share ₹${techPayout}` : ""}`
            : `Status: ${statusStr.replace(/_/g, " ")}`,
          counterpartyName: custName,
          paymentMethod: String(b.paymentMethod ?? "service"),
          occurredAt: toDate(b.completedAt || b.createdAt),
        })
      );
    }

    // 2B. Technician Job Earning
    const techProfileId = toObjectId(
      b.technicianProfileId ?? b.assignedTechnicianProfileId ?? b.technicianId
    );
    const techUserId =
      toObjectId(b.technicianUserId ?? b.assignedTechnicianUserId) ??
      (techProfileId ? techUserByProfile.get(techProfileId.toString()) ?? null : null);

    if (techProfileId && techPayout > 0 && !isCancelled) {
      const techName = techUserId
        ? userMap.get(techUserId.toString()) ?? "Technician"
        : "Technician";

      ops.push(
        buildUpsertOp({
          idempotencyKey: `booking:${bookingId.toString()}:technician`,
          entryNumber: makeEntryNumber("TCH", bookingRef, bookingId),
          entityType: "technician",
          entityId: techProfileId,
          entityName: techName,
          userId: techUserId,
          businessId: bizId,
          businessName: bizName,
          direction: "credit",
          category: "technician_job_earning",
          status: isCompleted ? "posted" : "pending",
          grossAmount: techPayout,
          platformFee: 0,
          deliveryDeduction: 0,
          netAmount: techPayout,
          sourceType: "booking",
          sourceId: bookingId,
          referenceNumber: bookingRef,
          title: `Service Job ${bookingRef}`,
          description: isCompleted
            ? `Job completed for ${bizName}`
            : `Assigned job (${statusStr.replace(/_/g, " ")})`,
          counterpartyName: bizName,
          paymentMethod: "wallet",
          occurredAt: toDate(b.completedAt || b.createdAt),
        })
      );
    }

    // 2C. Customer Service Spend
    if (custId && gross > 0) {
      ops.push(
        buildUpsertOp({
          idempotencyKey: `booking:${bookingId.toString()}:customer`,
          entryNumber: makeEntryNumber("CSV", bookingRef, bookingId),
          entityType: "customer",
          entityId: custId,
          entityName: custName,
          userId: custId,
          businessId: bizId,
          businessName: bizName,
          direction: "debit",
          category: "customer_service_spend",
          status: isCancelled ? "reversed" : isPaid ? "posted" : "pending",
          grossAmount: gross,
          platformFee: 0,
          deliveryDeduction: 0,
          netAmount: gross,
          sourceType: "booking",
          sourceId: bookingId,
          referenceNumber: bookingRef,
          title: `Service ${bookingRef} · ${bizName}`,
          description: `Status: ${statusStr.replace(/_/g, " ")}`,
          counterpartyName: bizName,
          paymentMethod: String(b.paymentMethod ?? "service"),
          occurredAt: toDate(b.completedAt || b.createdAt),
        })
      );
    }
  }

  // 3. STANDALONE PAID INVOICES (manual / quotation invoices not linked to an Order or Booking)
  for (const rawInv of invoices) {
    const inv = rawInv as unknown as RawDoc;
    const invId = toObjectId(inv._id);
    const bizId = toObjectId(inv.businessId);
    if (!invId || !bizId) continue;

    const amountPaid = toNum(inv.amountPaid);
    if (amountPaid <= 0) continue;

    const bizInfo = bizMap.get(bizId.toString());
    const bizName = bizInfo?.name ?? "Business";
    const invNum = String(inv.invoiceNumber ?? invId.toString().slice(-6));
    const snap = (inv.customerSnapshot as RawDoc | undefined) ?? {};
    const custName = String(snap.name ?? "Customer");
    const custUserId = toObjectId(inv.customerUserId);

    ops.push(
      buildUpsertOp({
        idempotencyKey: `invoice:${invId.toString()}:business`,
        entryNumber: makeEntryNumber("INV", invNum, invId),
        entityType: "business",
        entityId: bizId,
        entityName: bizName,
        userId: bizInfo?.ownerId ?? null,
        businessId: bizId,
        businessName: bizName,
        direction: "credit",
        category: "direct_invoice_revenue",
        status: "posted",
        grossAmount: amountPaid,
        platformFee: 0,
        deliveryDeduction: 0,
        netAmount: amountPaid,
        sourceType: "invoice",
        sourceId: invId,
        referenceNumber: invNum,
        title: `Direct Invoice ${invNum}`,
        description: String(inv.title ?? "Manual invoice settlement"),
        counterpartyName: custName,
        paymentMethod: "invoice",
        occurredAt: toDate(inv.paidAt || inv.createdAt),
      })
    );

    if (custUserId) {
      ops.push(
        buildUpsertOp({
          idempotencyKey: `invoice:${invId.toString()}:customer`,
          entryNumber: makeEntryNumber("CIN", invNum, invId),
          entityType: "customer",
          entityId: custUserId,
          entityName: userMap.get(custUserId.toString()) ?? custName,
          userId: custUserId,
          businessId: bizId,
          businessName: bizName,
          direction: "debit",
          category: "customer_invoice_payment",
          status: "posted",
          grossAmount: amountPaid,
          platformFee: 0,
          deliveryDeduction: 0,
          netAmount: amountPaid,
          sourceType: "invoice",
          sourceId: invId,
          referenceNumber: invNum,
          title: `Invoice Payment ${invNum}`,
          description: String(inv.title ?? `Paid to ${bizName}`),
          counterpartyName: bizName,
          paymentMethod: "invoice",
          occurredAt: toDate(inv.paidAt || inv.createdAt),
        })
      );
    }
  }

  // 4. PAYOUT REQUESTS -> Business, Technician & Delivery Partner Debits
  for (const p of payouts) {
    const bizId = toObjectId(p.businessId);
    const bizName = bizId ? bizMap.get(bizId.toString())?.name ?? "Business" : "Business";
    const reqUserId = toObjectId(p.requestedByUserId);

    let entityType: LedgerEntityType = "business";
    let entityId: mongoose.Types.ObjectId | null = bizId;

    if (p.recipientType === "technician") {
      entityType = "technician";
      entityId = toObjectId(p.technicianProfileId) ?? reqUserId;
    } else if (p.recipientType === "delivery_partner") {
      entityType = "delivery_partner";
      entityId = toObjectId(p.deliveryPartnerProfileId) ?? reqUserId;
    }

    if (!entityId) continue;

    const ledgerStatus: LedgerStatus =
      p.status === "paid"
        ? "posted"
        : p.status === "rejected"
        ? "reversed"
        : "pending";

    ops.push(
      buildUpsertOp({
        idempotencyKey: `payout:${p._id.toString()}:${entityType}`,
        entryNumber: makeEntryNumber("PAY", p.payoutNumber, p._id),
        entityType,
        entityId,
        entityName:
          entityType === "business" ? bizName : p.recipientName || "Partner",
        userId: reqUserId,
        businessId: bizId,
        businessName: bizName,
        direction: "debit",
        category: "payout_withdrawal",
        status: ledgerStatus,
        grossAmount: toNum(p.amount),
        platformFee: 0,
        deliveryDeduction: 0,
        netAmount: toNum(p.amount),
        sourceType: "payout",
        sourceId: p._id,
        referenceNumber: p.payoutNumber,
        title: `Payout ${p.payoutNumber}`,
        description:
          p.status === "paid"
            ? `Settled via ${p.method.replace(/_/g, " ")}${p.transactionReference ? ` · Ref ${p.transactionReference}` : ""}`
            : p.status === "rejected"
            ? `Rejected & refunded: ${p.rejectionReason || "N/A"}`
            : `Withdrawal ${p.status} (${p.method.replace(/_/g, " ")})`,
        counterpartyName: "ServiceHub Settlement",
        paymentMethod: p.method,
        occurredAt: toDate(p.paidAt || p.createdAt),
      })
    );
  }

  if (ops.length > 0) {
    await LedgerEntry.bulkWrite(ops, { ordered: false });
  }

  return ops.length;
}

/**
 * Queries ledger entries with chronological running balances and KPI summary.
 */
export async function queryLedgerEntries(params: {
  entityType?: LedgerEntityType | "all";
  entityId?: string;
  userId?: string;
  businessId?: string;
  direction?: "all" | "credit" | "debit";
  category?: string;
  status?: string;
  search?: string;
  dateFrom?: string;
  dateTo?: string;
  limit?: number;
  walletBalance?: number | null;
}): Promise<{ summary: LedgerSummaryDTO; entries: LedgerRowDTO[] }> {
  const baseFilter: RawDoc = {};

  if (params.entityType && params.entityType !== "all") {
    baseFilter.entityType = params.entityType;
  }
  if (params.entityId && mongoose.Types.ObjectId.isValid(params.entityId)) {
    baseFilter.entityId = new mongoose.Types.ObjectId(params.entityId);
  }
  if (params.userId && mongoose.Types.ObjectId.isValid(params.userId)) {
    baseFilter.userId = new mongoose.Types.ObjectId(params.userId);
  }
  if (params.businessId && mongoose.Types.ObjectId.isValid(params.businessId)) {
    baseFilter.businessId = new mongoose.Types.ObjectId(params.businessId);
  }

  // Fetch chronologically so running balance is always exact
  const allDocs = await LedgerEntry.find(baseFilter)
    .sort({ occurredAt: 1, _id: 1 })
    .lean();

  let running = 0;
  let grossVolume = 0;
  let totalCredits = 0;
  let totalDebits = 0;
  let totalPlatformFees = 0;
  let totalDeliveryDeductions = 0;
  let pendingCredits = 0;
  let pendingPayouts = 0;
  let paidPayouts = 0;

  const fromMs = params.dateFrom ? new Date(params.dateFrom).getTime() : null;
  const toMs = params.dateTo
    ? new Date(`${params.dateTo}T23:59:59.999Z`).getTime()
    : null;
  const q = (params.search || "").trim().toLowerCase();

  const enriched: LedgerRowDTO[] = [];

  for (const doc of allDocs) {
    // Update running balance for non-reversed entries
    if (doc.status !== "reversed") {
      if (doc.direction === "credit" && doc.status === "posted") {
        running = round2(running + doc.netAmount);
      } else if (doc.direction === "debit") {
        // Deduct pending & posted payouts/spends from balance
        if (doc.category === "payout_withdrawal" || doc.status === "posted") {
          running = round2(running - doc.netAmount);
        }
      }
    }

    const ts = new Date(doc.occurredAt).getTime();
    if (fromMs && Number.isFinite(fromMs) && ts < fromMs) continue;
    if (toMs && Number.isFinite(toMs) && ts > toMs) continue;

    if (
      params.direction &&
      params.direction !== "all" &&
      doc.direction !== params.direction
    ) {
      continue;
    }
    if (
      params.category &&
      params.category !== "all" &&
      doc.category !== params.category
    ) {
      continue;
    }
    if (
      params.status &&
      params.status !== "all" &&
      doc.status !== params.status
    ) {
      continue;
    }

    if (q) {
      const hay = [
        doc.entryNumber,
        doc.referenceNumber,
        doc.title,
        doc.description,
        doc.entityName,
        doc.businessName,
        doc.counterpartyName,
      ]
        .join(" ")
        .toLowerCase();
      if (!hay.includes(q)) continue;
    }

    // Aggregate KPIs across matching filtered entries
    if (doc.status !== "reversed") {
      if (doc.direction === "credit") {
        if (doc.status === "posted") {
          totalCredits = round2(totalCredits + doc.netAmount);
          grossVolume = round2(grossVolume + doc.grossAmount);
          totalPlatformFees = round2(totalPlatformFees + doc.platformFee);
          totalDeliveryDeductions = round2(
            totalDeliveryDeductions + doc.deliveryDeduction
          );
        } else {
          pendingCredits = round2(pendingCredits + doc.netAmount);
        }
      } else {
        if (doc.category === "payout_withdrawal") {
          if (doc.status === "posted") {
            paidPayouts = round2(paidPayouts + doc.netAmount);
            totalDebits = round2(totalDebits + doc.netAmount);
          } else if (doc.status === "pending") {
            pendingPayouts = round2(pendingPayouts + doc.netAmount);
            totalDebits = round2(totalDebits + doc.netAmount);
          }
        } else if (doc.status === "posted") {
          totalDebits = round2(totalDebits + doc.netAmount);
          grossVolume = round2(grossVolume + doc.grossAmount);
        }
      }
    }

    enriched.push({
      id: doc._id.toString(),
      entryNumber: doc.entryNumber,
      entityType: doc.entityType,
      entityId: doc.entityId.toString(),
      entityName: doc.entityName,
      businessName: doc.businessName,
      direction: doc.direction,
      category: doc.category,
      status: doc.status,
      grossAmount: doc.grossAmount,
      platformFee: doc.platformFee,
      deliveryDeduction: doc.deliveryDeduction,
      netAmount: doc.netAmount,
      runningBalance: running,
      sourceType: doc.sourceType,
      sourceId: doc.sourceId.toString(),
      referenceNumber: doc.referenceNumber,
      title: doc.title,
      description: doc.description,
      counterpartyName: doc.counterpartyName,
      paymentMethod: doc.paymentMethod,
      occurredAt: new Date(doc.occurredAt).toISOString(),
    });
  }

  // Return newest first
  const limit = Math.min(500, Math.max(10, params.limit ?? 200));
  const entries = enriched.reverse().slice(0, limit);

  return {
    summary: {
      totalEntries: enriched.length,
      grossVolume,
      totalCredits,
      totalDebits,
      totalPlatformFees,
      totalDeliveryDeductions,
      pendingCredits,
      pendingPayouts,
      paidPayouts,
      netBalance: round2(totalCredits - totalDebits),
      walletBalance:
        typeof params.walletBalance === "number"
          ? round2(params.walletBalance)
          : null,
    },
    entries,
  };
}

/**
 * Builds the Admin directory of EVERY Business, Technician, Delivery Partner,
 * or Customer with their aggregated ledger totals.
 */
export async function buildAdminEntitySummaries(
  entityType: LedgerEntityType
): Promise<AdminEntityLedgerSummary[]> {
  const aggRows = await LedgerEntry.aggregate<{
    _id: mongoose.Types.ObjectId;
    entryCount: number;
    grossVolume: number;
    totalCredits: number;
    totalDebits: number;
    platformFees: number;
    pendingPayouts: number;
    paidPayouts: number;
    lastActivityAt: Date | null;
  }>([
    { $match: { entityType, status: { $ne: "reversed" } } },
    {
      $group: {
        _id: "$entityId",
        entryCount: { $sum: 1 },
        grossVolume: {
          $sum: {
            $cond: [
              {
                $and: [
                  { $eq: ["$status", "posted"] },
                  { $ne: ["$category", "payout_withdrawal"] },
                ],
              },
              "$grossAmount",
              0,
            ],
          },
        },
        totalCredits: {
          $sum: {
            $cond: [
              {
                $and: [
                  { $eq: ["$direction", "credit"] },
                  { $eq: ["$status", "posted"] },
                ],
              },
              "$netAmount",
              0,
            ],
          },
        },
        totalDebits: {
          $sum: {
            $cond: [
              {
                $and: [
                  { $eq: ["$direction", "debit"] },
                  {
                    $or: [
                      { $eq: ["$status", "posted"] },
                      { $eq: ["$category", "payout_withdrawal"] },
                    ],
                  },
                ],
              },
              "$netAmount",
              0,
            ],
          },
        },
        platformFees: {
          $sum: {
            $cond: [{ $eq: ["$status", "posted"] }, "$platformFee", 0],
          },
        },
        pendingPayouts: {
          $sum: {
            $cond: [
              {
                $and: [
                  { $eq: ["$category", "payout_withdrawal"] },
                  { $eq: ["$status", "pending"] },
                ],
              },
              "$netAmount",
              0,
            ],
          },
        },
        paidPayouts: {
          $sum: {
            $cond: [
              {
                $and: [
                  { $eq: ["$category", "payout_withdrawal"] },
                  { $eq: ["$status", "posted"] },
                ],
              },
              "$netAmount",
              0,
            ],
          },
        },
        lastActivityAt: { $max: "$occurredAt" },
      },
    },
  ]);

  const statsMap = new Map(aggRows.map((r) => [r._id.toString(), r]));

  if (entityType === "business") {
    const businesses = await Business.find({})
      .select("name contactEmail address.city kyc.status walletBalance isActive ownerId")
      .sort({ name: 1 })
      .lean();

    return businesses.map((b) => {
      const id = b._id.toString();
      const s = statsMap.get(id);
      return {
        entityType: "business",
        entityId: id,
        userId: b.ownerId?.toString() ?? "",
        name: b.name,
        subtitle: `${b.address?.city || "India"} · ${b.contactEmail}`,
        status: b.isActive ? b.kyc?.status || "active" : "suspended",
        entryCount: s?.entryCount ?? 0,
        grossVolume: round2(s?.grossVolume ?? 0),
        totalCredits: round2(s?.totalCredits ?? 0),
        totalDebits: round2(s?.totalDebits ?? 0),
        platformFees: round2(s?.platformFees ?? 0),
        pendingPayouts: round2(s?.pendingPayouts ?? 0),
        paidPayouts: round2(s?.paidPayouts ?? 0),
        netBalance: round2((s?.totalCredits ?? 0) - (s?.totalDebits ?? 0)),
        walletBalance: round2(b.walletBalance ?? 0),
        lastActivityAt: s?.lastActivityAt
          ? new Date(s.lastActivityAt).toISOString()
          : null,
      };
    });
  }

  if (entityType === "technician") {
    const profiles = await TechnicianProfile.find({})
      .populate("userId", "name email phone status")
      .populate("businessId", "name")
      .sort({ createdAt: -1 })
      .lean();

    return profiles.map((p) => {
      const id = p._id.toString();
      const s = statsMap.get(id);
      const u = p.userId as unknown as {
        _id?: { toString(): string };
        name?: string;
        email?: string;
        status?: string;
      } | null;
      const biz = p.businessId as unknown as { name?: string } | null;
      const wallet = toNum((p as unknown as RawDoc).walletBalance);

      return {
        entityType: "technician",
        entityId: id,
        userId: u?._id?.toString() ?? "",
        name: u?.name || "Technician",
        subtitle: `${biz?.name || "Business"} · ${u?.email || ""}`,
        status: u?.status || "active",
        entryCount: s?.entryCount ?? 0,
        grossVolume: round2(s?.grossVolume ?? 0),
        totalCredits: round2(s?.totalCredits ?? 0),
        totalDebits: round2(s?.totalDebits ?? 0),
        platformFees: 0,
        pendingPayouts: round2(s?.pendingPayouts ?? 0),
        paidPayouts: round2(s?.paidPayouts ?? 0),
        netBalance: round2((s?.totalCredits ?? 0) - (s?.totalDebits ?? 0)),
        walletBalance: wallet,
        lastActivityAt: s?.lastActivityAt
          ? new Date(s.lastActivityAt).toISOString()
          : null,
      };
    });
  }

  if (entityType === "delivery_partner") {
    const profiles = await DeliveryPartnerProfile.find({})
      .populate("userId", "name email phone status")
      .populate("businessId", "name")
      .sort({ createdAt: -1 })
      .lean();

    return profiles.map((p) => {
      const id = p._id.toString();
      const s = statsMap.get(id);
      const u = p.userId as unknown as {
        _id?: { toString(): string };
        name?: string;
        email?: string;
        status?: string;
      } | null;
      const biz = p.businessId as unknown as { name?: string } | null;

      return {
        entityType: "delivery_partner",
        entityId: id,
        userId: u?._id?.toString() ?? "",
        name: u?.name || "Delivery Partner",
        subtitle: `${biz?.name || "Fleet"} · ${u?.email || ""}`,
        status: p.approvalStatus,
        entryCount: s?.entryCount ?? 0,
        grossVolume: round2(s?.grossVolume ?? 0),
        totalCredits: round2(s?.totalCredits ?? 0),
        totalDebits: round2(s?.totalDebits ?? 0),
        platformFees: 0,
        pendingPayouts: round2(s?.pendingPayouts ?? 0),
        paidPayouts: round2(s?.paidPayouts ?? 0),
        netBalance: round2((s?.totalCredits ?? 0) - (s?.totalDebits ?? 0)),
        walletBalance: round2(p.walletBalance ?? 0),
        lastActivityAt: s?.lastActivityAt
          ? new Date(s.lastActivityAt).toISOString()
          : null,
      };
    });
  }

  // entityType === "customer"
  const customers = await User.find({ role: "customer" })
    .select("name email phone status")
    .sort({ createdAt: -1 })
    .lean();

  return customers.map((c) => {
    const id = c._id.toString();
    const s = statsMap.get(id);
    return {
      entityType: "customer",
      entityId: id,
      userId: id,
      name: c.name || "Customer",
      subtitle: `${c.email}${c.phone ? ` · ${c.phone}` : ""}`,
      status: c.status,
      entryCount: s?.entryCount ?? 0,
      grossVolume: round2(s?.grossVolume ?? 0),
      totalCredits: round2(s?.totalCredits ?? 0), // Refunds received
      totalDebits: round2(s?.totalDebits ?? 0),   // Total paid spend
      platformFees: 0,
      pendingPayouts: 0,
      paidPayouts: 0,
      netBalance: round2((s?.totalDebits ?? 0) - (s?.totalCredits ?? 0)), // Net spend
      walletBalance: null,
      lastActivityAt: s?.lastActivityAt
        ? new Date(s.lastActivityAt).toISOString()
        : null,
    };
  });
}
