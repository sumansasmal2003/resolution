import mongoose from "mongoose";
import { z } from "zod";
import { requireOwnedBusiness } from "@/lib/business-guard";
import { ok, fail, handleApiError } from "@/lib/api-response";
import { Product } from "@/models/Product";
import { Order } from "@/models/Order";

const updateProductSchema = z.object({
  title: z.string().trim().min(2).max(160).optional(),
  price: z.coerce.number().min(0).optional(),
  compareAtPrice: z.coerce.number().min(0).optional(),
  taxRate: z.coerce.number().min(0).max(28).optional(),
  stockQty: z.coerce.number().int().min(0).optional(),
  stockDelta: z.coerce.number().int().optional(),
  lowStockThreshold: z.coerce.number().int().min(0).optional(),
  shippingFee: z.coerce.number().min(0).optional(),
  isActive: z.boolean().optional(),
});

export async function PATCH(
  request: Request,
  context: { params: Promise<{ businessId: string; productId: string }> }
) {
  try {
    const { businessId, productId } = await context.params;
    const guard = await requireOwnedBusiness(businessId);
    if (!guard.ok) return guard.response;

    if (!mongoose.Types.ObjectId.isValid(productId)) {
      return fail("Invalid product ID.", 400);
    }

    const body = await request.json();
    const parsed = updateProductSchema.parse(body);

    const product = await Product.findOne({
      _id: productId,
      businessId: guard.business._id,
    });
    if (!product) return fail("Product not found.", 404);

    if (parsed.title !== undefined) product.title = parsed.title;
    if (parsed.price !== undefined) product.price = parsed.price;
    if (parsed.compareAtPrice !== undefined) {
      product.compareAtPrice = parsed.compareAtPrice;
    }
    if (parsed.taxRate !== undefined) product.taxRate = parsed.taxRate;
    if (parsed.lowStockThreshold !== undefined) {
      product.lowStockThreshold = parsed.lowStockThreshold;
    }
    if (parsed.shippingFee !== undefined) product.shippingFee = parsed.shippingFee;
    if (parsed.isActive !== undefined) product.isActive = parsed.isActive;

    if (parsed.stockQty !== undefined) {
      product.stockQty = parsed.stockQty;
    } else if (parsed.stockDelta !== undefined) {
      product.stockQty = Math.max(0, product.stockQty + parsed.stockDelta);
    }

    await product.save();

    return ok({
      message: "Product updated.",
      stockQty: product.stockQty,
      isActive: product.isActive,
    });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ businessId: string; productId: string }> }
) {
  try {
    const { businessId, productId } = await context.params;
    const guard = await requireOwnedBusiness(businessId);
    if (!guard.ok) return guard.response;

    const hasOrders = await Order.exists({
      businessId: guard.business._id,
      "items.productId": productId,
    });

    if (hasOrders) {
      return fail(
        "This product is referenced in existing orders. Pause it instead of deleting.",
        400
      );
    }

    const deleted = await Product.findOneAndDelete({
      _id: productId,
      businessId: guard.business._id,
    });
    if (!deleted) return fail("Product not found.", 404);

    return ok({ message: "Product removed from inventory." });
  } catch (error) {
    return handleApiError(error);
  }
}
