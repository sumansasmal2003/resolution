import { Suspense } from "react";
import type { Metadata } from "next";
import { connection } from "next/server";
import { connectDB } from "@/lib/db";
import { Business } from "@/models/Business";
import { PublicStorefrontClient } from "@/components/store/PublicStorefrontClient";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  await connection();
  const { slug } = await params;

  try {
    await connectDB();
    const business = await Business.findOne({
      slug: slug.toLowerCase(),
      isActive: true,
      "kyc.status": "approved",
    })
      .select("name description address.city")
      .lean();

    if (!business) {
      return { title: "Business Storefront | ServiceHub" };
    }

    return {
      title: `${business.name} — Services & Online Store`,
      description:
        business.description ||
        `Book verified services and order products directly from ${business.name}${
          business.address?.city ? ` in ${business.address.city}` : ""
        }.`,
    };
  } catch {
    return { title: "Business Storefront | ServiceHub" };
  }
}

async function StorefrontContent({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  await connection();
  const { slug } = await params;
  return <PublicStorefrontClient slug={slug} />;
}

export default function PublicBusinessStorefrontPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center bg-white text-sm text-zinc-500">
          Loading business storefront...
        </div>
      }
    >
      <StorefrontContent params={params} />
    </Suspense>
  );
}
