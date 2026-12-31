import mongoose from "mongoose";
import { connectDB } from "@/lib/db";
import { ok, handleApiError } from "@/lib/api-response";
import { Business } from "@/models/Business";
import { Product } from "@/models/Product";
import "@/models/Sector";

export async function GET(request: Request) {
  try {
    await connectDB();

    const { searchParams } = new URL(request.url);
    const q = (searchParams.get("q") || "").trim();
    const sectorId = (searchParams.get("sectorId") || "").trim();
    const pincode = (searchParams.get("pincode") || "").trim();
    const inStockOnly = searchParams.get("inStockOnly") !== "false";

    const bizFilter: Record<string, unknown> = {
      isActive: true,
      "kyc.status": "approved",
    };

    if (
      sectorId &&
      sectorId !== "all" &&
      mongoose.Types.ObjectId.isValid(sectorId)
    ) {
      bizFilter.sectorId = new mongoose.Types.ObjectId(sectorId);
    }

    if (pincode) {
      bizFilter.servicePincodes = pincode;
    }

    const approvedBusinesses = await Business.find(bizFilter)
      .select("_id name slug address servicePincodes ratingAvg")
      .lean();

    if (approvedBusinesses.length === 0) {
      return ok({ products: [] });
    }

    const bizMap = new Map(approvedBusinesses.map((b) => [b._id.toString(), b]));

    const prodFilter: Record<string, unknown> = {
      businessId: { $in: approvedBusinesses.map((b) => b._id) },
      isActive: true,
    };

    if (inStockOnly) {
      prodFilter.stockQty = { $gt: 0 };
    }

    if (q) {
      const regex = new RegExp(q.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i");
      prodFilter.$or = [
        { title: regex },
        { category: regex },
        { brand: regex },
        { description: regex },
      ];
    }

    const products = await Product.find(prodFilter)
      .populate("sectorId", "name slug")
      .sort({ totalSold: -1, createdAt: -1 })
      .limit(60)
      .lean();

    return ok({
      products: products.map((p) => {
        const biz = bizMap.get(p.businessId.toString());
        const sector = p.sectorId as unknown as {
          _id?: { toString(): string };
          name?: string;
        } | null;

        return {
          id: p._id.toString(),
          title: p.title,
          slug: p.slug,
          sku: p.sku,
          category: p.category,
          brand: p.brand,
          description: p.description,
          price: p.price,
          compareAtPrice: p.compareAtPrice,
          taxRate: p.taxRate,
          stockQty: p.stockQty,
          unit: p.unit,
          imageUrl: p.imageUrl,
          warrantyMonths: p.warrantyMonths,
          shippingFee: p.shippingFee,
          totalSold: p.totalSold,
          sector: sector
            ? {
                id: sector._id?.toString() ?? "",
                name: sector.name ?? "Sector",
              }
            : null,
          business: biz
            ? {
                id: biz._id.toString(),
                name: biz.name,
                city: biz.address.city,
                state: biz.address.state,
                servicePincodes: biz.servicePincodes,
              }
            : null,
        };
      }),
    });
  } catch (error) {
    return handleApiError(error);
  }
}
