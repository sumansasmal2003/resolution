import { connectDB } from "@/lib/db";
import { ok, handleApiError } from "@/lib/api-response";
import { Sector } from "@/models/Sector";

export async function GET() {
  try {
    await connectDB();

    const sectors = await Sector.find({ isActive: true })
      .select("name slug description icon subCategories defaultCommissionRate")
      .sort({ name: 1 })
      .lean();

    return ok({
      sectors: sectors.map((s) => ({
        id: s._id.toString(),
        name: s.name,
        slug: s.slug,
        description: s.description,
        icon: s.icon,
        subCategories: s.subCategories,
        defaultCommissionRate: s.defaultCommissionRate,
      })),
    });
  } catch (error) {
    return handleApiError(error);
  }
}
