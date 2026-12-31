import { z } from "zod";
import { requireOwnedBusiness } from "@/lib/business-guard";
import { normalizePhone } from "@/lib/portal";
import { ok, fail, handleApiError } from "@/lib/api-response";
import { BusinessCustomer } from "@/models/BusinessCustomer";
import { Booking } from "@/models/Booking";
import { Invoice } from "@/models/Invoice";
import { User } from "@/models/User";

const createCustomerSchema = z.object({
  name: z.string().trim().min(2, "Customer name is required").max(120),
  email: z.string().trim().email("Valid email required").toLowerCase(),
  phone: z.string().trim().max(20).optional().default(""),
  companyName: z.string().trim().max(120).optional().default(""),
  gstNumber: z.string().trim().max(20).optional().default(""),
  address: z
    .object({
      line1: z.string().trim().optional().default(""),
      city: z.string().trim().optional().default(""),
      state: z.string().trim().optional().default(""),
      pincode: z.string().trim().optional().default(""),
    })
    .optional()
    .default({ line1: "", city: "", state: "", pincode: "" }),
  tags: z.array(z.string().trim().min(1)).optional().default([]),
  notes: z.string().trim().max(1500).optional().default(""),
});

export async function GET(
  _request: Request,
  context: { params: Promise<{ businessId: string }> }
) {
  try {
    const { businessId } = await context.params;
    const guard = await requireOwnedBusiness(businessId);
    if (!guard.ok) return guard.response;

    // Sync any marketplace booking customers not yet in CRM
    const recentBookings = await Booking.find({ businessId: guard.business._id })
      .populate("customerId", "name email phone")
      .select("customerId customerPhone address")
      .sort({ createdAt: -1 })
      .limit(100)
      .lean();

    for (const b of recentBookings) {
      const cust = b.customerId as unknown as {
        _id?: { toString(): string };
        name?: string;
        email?: string;
        phone?: string;
      } | null;
      if (!cust?.email) continue;

      await BusinessCustomer.updateOne(
        { businessId: guard.business._id, email: cust.email.toLowerCase() },
        {
          $setOnInsert: {
            businessId: guard.business._id,
            customerUserId: cust._id,
            name: cust.name || "Marketplace Customer",
            email: cust.email.toLowerCase(),
            phone: normalizePhone(b.customerPhone || cust.phone),
            address: {
              line1: b.address?.line1 || "",
              city: b.address?.city || "",
              state: b.address?.state || "",
              pincode: b.address?.pincode || "",
            },
            source: "marketplace",
            tags: ["marketplace"],
          },
        },
        { upsert: true }
      );
    }

    const [customers, invoiceAgg] = await Promise.all([
      BusinessCustomer.find({ businessId: guard.business._id })
        .sort({ createdAt: -1 })
        .lean(),
      Invoice.aggregate([
        {
          $match: {
            businessId: guard.business._id,
            status: { $ne: "void" },
          },
        },
        {
          $group: {
            _id: "$customerSnapshot.email",
            totalBilled: { $sum: "$grandTotal" },
            outstanding: { $sum: "$balanceDue" },
            invoiceCount: { $sum: 1 },
          },
        },
      ]),
    ]);

    const billingByEmail = new Map<
      string,
      { totalBilled: number; outstanding: number; invoiceCount: number }
    >();
    for (const row of invoiceAgg) {
      billingByEmail.set(String(row._id).toLowerCase(), {
        totalBilled: row.totalBilled,
        outstanding: row.outstanding,
        invoiceCount: row.invoiceCount,
      });
    }

    return ok({
      customers: customers.map((c) => {
        const stats = billingByEmail.get(c.email.toLowerCase()) ?? {
          totalBilled: 0,
          outstanding: 0,
          invoiceCount: 0,
        };
        return {
          id: c._id.toString(),
          customerUserId: c.customerUserId?.toString() ?? null,
          name: c.name,
          email: c.email,
          phone: c.phone,
          companyName: c.companyName || "",
          gstNumber: c.gstNumber || "",
          address: c.address,
          source: c.source,
          tags: c.tags,
          notes: c.notes,
          totalBilled: stats.totalBilled,
          outstanding: stats.outstanding,
          invoiceCount: stats.invoiceCount,
          createdAt: c.createdAt,
        };
      }),
    });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(request: Request, context: { params: Promise<{ businessId: string }> }) {
  try {
    const { businessId } = await context.params;
    const guard = await requireOwnedBusiness(businessId);
    if (!guard.ok) return guard.response;

    const body = await request.json();
    const parsed = createCustomerSchema.parse(body);

    const exists = await BusinessCustomer.findOne({
      businessId: guard.business._id,
      email: parsed.email,
    }).lean();

    if (exists) {
      return fail("A customer with this email is already in your CRM.", 409);
    }

    // Automatically link if this email belongs to a registered Customer Portal user
    const portalUser = await User.findOne({
      email: parsed.email,
      portal: "customer",
    })
      .select("_id")
      .lean();

    const created = await BusinessCustomer.create({
      businessId: guard.business._id,
      customerUserId: portalUser?._id ?? null,
      name: parsed.name,
      email: parsed.email,
      phone: normalizePhone(parsed.phone),
      companyName: parsed.companyName,
      gstNumber: parsed.gstNumber.toUpperCase(),
      address: parsed.address,
      source: "manual",
      tags: parsed.tags,
      notes: parsed.notes,
    });

    return ok(
      {
        message: "Customer added to your CRM.",
        customer: {
          id: created._id.toString(),
          name: created.name,
          email: created.email,
        },
      },
      201
    );
  } catch (error) {
    return handleApiError(error);
  }
}
