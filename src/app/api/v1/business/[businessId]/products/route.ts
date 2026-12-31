import { z } from "zod";
import { requireOwnedBusiness } from "@/lib/business-guard";
import { toSlug, withRandomSuffix } from "@/lib/slug";
import { ok, fail, handleApiError } from "@/lib/api-response";
import { Product } from "@/models/Product";

const createProductSchema = z.object({
  title: z.string().trim().min(2, "Product title is required").max(160),
  sku: z.string().trim().max(40).optional().default(""),
  category: z.string().trim().max(80).optional().default(""),
  brand: z.string().trim().max(80).optional().default(""),
  description: z.string().trim().max(2000).optional().default(""),
  price: z.coerce.number().min(0, "Price cannot be negative"),
  compareAtPrice: z.coerce.number().min(0).optional().default(0),
  taxRate: z.coerce.number().min(0).max(28).optional().default(18),
  stockQty: z.coerce.number().int().min(0, "Stock cannot be negative").default(0),
  lowStockThreshold: z.coerce.number().int().min(0).optional().default(5),
  unit: z.string().trim().min(1).max(30).optional().default("piece"),
  imageUrl: z.string().trim().max(500).optional().default(""),
  warrantyMonths: z.coerce.number().int().min(0).max(120).optional().default(0),
  shippingFee: z.coerce.number().min(0).optional().default(0),
});

export async function GET(
  _request: Request,
  context: { params: Promise<{ businessId: string }> }
) {
  try {
    const { businessId } = await context.params;
    const guard = await requireOwnedBusiness(businessId);
    if (!guard.ok) return guard.response;

    const products = await Product.find({ businessId: guard.business._id })
      .sort({ createdAt: -1 })
      .lean();

    const summary = products.reduce(
      (acc, p) => {
        if (p.isActive) acc.activeCount++;
        if (p.stockQty === 0) acc.outOfStockCount++;
        else if (p.stockQty <= p.lowStockThreshold) acc.lowStockCount++;
        acc.totalUnitsSold += p.totalSold || 0;
        return acc;
      },
      { activeCount: 0, lowStockCount: 0, outOfStockCount: 0, totalUnitsSold: 0 }
    );

    return ok({
      summary,
      products: products.map((p) => ({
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
        lowStockThreshold: p.lowStockThreshold,
        unit: p.unit,
        imageUrl: p.imageUrl,
        warrantyMonths: p.warrantyMonths,
        shippingFee: p.shippingFee,
        isActive: p.isActive,
        totalSold: p.totalSold,
        createdAt: p.createdAt,
      })),
    });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(
  request: Request,
  context: { params: Promise<{ businessId: string }> }
) {
  try {
    const { businessId } = await context.params;
    const guard = await requireOwnedBusiness(businessId);
    if (!guard.ok) return guard.response;

    const body = await request.json();
    const parsed = createProductSchema.parse(body);

    const cleanSku = parsed.sku.toUpperCase().trim();
    if (cleanSku) {
      const skuExists = await Product.findOne({
        businessId: guard.business._id,
        sku: cleanSku,
      }).lean();
      if (skuExists) {
        return fail(`SKU "${cleanSku}" is already used in this business.`, 409);
      }
    }

    let slug = toSlug(parsed.title) || "product";
    const slugExists = await Product.findOne({
      businessId: guard.business._id,
      slug,
    }).lean();
    if (slugExists) {
      slug = withRandomSuffix(slug);
    }

    const product = await Product.create({
      businessId: guard.business._id,
      sectorId: guard.business.sectorId,
      title: parsed.title,
      slug,
      sku: cleanSku,
      category: parsed.category,
      brand: parsed.brand,
      description: parsed.description,
      price: parsed.price,
      compareAtPrice: parsed.compareAtPrice,
      taxRate: parsed.taxRate,
      stockQty: parsed.stockQty,
      lowStockThreshold: parsed.lowStockThreshold,
      unit: parsed.unit,
      imageUrl: parsed.imageUrl,
      warrantyMonths: parsed.warrantyMonths,
      shippingFee: parsed.shippingFee,
      isActive: true,
    });

    return ok(
      {
        message: `Product "${product.title}" added to inventory.`,
        product: {
          id: product._id.toString(),
          title: product.title,
          slug: product.slug,
        },
      },
      201
    );
  } catch (error) {
    return handleApiError(error);
  }
}
