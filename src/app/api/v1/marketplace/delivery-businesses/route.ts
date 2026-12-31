import { NextResponse } from "next/server";
import { connectDB } from "@/lib/db";
import { handleApiError } from "@/lib/api-response";
import { Business } from "@/models/Business";
import { Product } from "@/models/Product";

export async function GET(request: Request) {
  try {
    await connectDB();

    const { searchParams } = new URL(request.url);
    const search = (searchParams.get("q") || "").trim().toLowerCase();

    // Find businesses that have at least one active product
    const productCounts = await Product.aggregate<{
      _id: string;
      productCount: number;
    }>([
      { $match: { isActive: true } },
      { $group: { _id: "$businessId", productCount: { $sum: 1 } } },
    ]);

    if (productCounts.length === 0) {
      return NextResponse.json(
        { success: true, data: { businesses: [] } },
        { status: 200, headers: { "Cache-Control": "no-store" } }
      );
    }

    const countMap = new Map(
      productCounts.map((p) => [String(p._id), p.productCount])
    );
    const eligibleBizIds = productCounts.map((p) => p._id);

    const businesses = await Business.find({
      _id: { $in: eligibleBizIds },
      isActive: true,
      "kyc.status": "approved",
    })
      .select("name slug address servicePincodes storeLocation")
      .sort({ name: 1 })
      .lean();

    const filtered = businesses
      .filter((b) => {
        if (!search) return true;
        const haystack = [
          b.name,
          b.address?.city,
          b.address?.state,
          b.address?.pincode,
        ]
          .filter(Boolean)
          .join(" ")
          .toLowerCase();
        return haystack.includes(search);
      })
      .map((b) => ({
        id: b._id.toString(),
        name: b.name,
        city: b.address?.city || "",
        state: b.address?.state || "",
        pincode: b.address?.pincode || "",
        servicePincodes: b.servicePincodes || [],
        productCount: countMap.get(b._id.toString()) ?? 0,
        hasCoordinates: Boolean(b.storeLocation?.coordinates?.length === 2),
      }));

    return NextResponse.json(
      { success: true, data: { businesses: filtered } },
      { status: 200, headers: { "Cache-Control": "no-store" } }
    );
  } catch (error) {
    return handleApiError(error);
  }
}
