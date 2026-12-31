import { NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { geocodeAddress } from "@/lib/location";
import { findPincodesWithinRadius } from "@/lib/pincode-radius";
import { fail, handleApiError } from "@/lib/api-response";

export async function GET(request: Request) {
  try {
    const session = await getSession();
    if (!session) {
      return fail("Authentication required.", 401);
    }

    const { searchParams } = new URL(request.url);

    let lat = Number(searchParams.get("lat"));
    let lng = Number(searchParams.get("lng"));
    const radiusKm = Number(searchParams.get("radiusKm") || "100");
    const storePincode = (searchParams.get("pincode") || "").trim();
    const stateHint = (searchParams.get("state") || "").trim();
    const city = (searchParams.get("city") || "").trim();
    const line1 = (searchParams.get("line1") || "").trim();

    let resolvedByGeocode = false;

    if (
      !Number.isFinite(lat) ||
      !Number.isFinite(lng) ||
      (lat === 0 && lng === 0) ||
      lat < -90 ||
      lat > 90 ||
      lng < -180 ||
      lng > 180
    ) {
      if (!storePincode && !city && !line1) {
        return fail(
          "Pin your store GPS location or enter your store pincode/city first.",
          400
        );
      }

      const geo = await geocodeAddress({
        line1,
        city,
        state: stateHint,
        pincode: storePincode,
      });

      if (!geo) {
        return fail(
          "Could not locate coordinates for this store address. Click 'Use My Current Location' or search a nearby landmark first.",
          404
        );
      }

      lat = geo.lat;
      lng = geo.lng;
      resolvedByGeocode = true;
    }

    const result = await findPincodesWithinRadius({
      lat,
      lng,
      radiusKm: Number.isFinite(radiusKm) ? radiusKm : 100,
      stateHint,
      includePincode: storePincode,
    });

    if (result.pincodes.length === 0) {
      return fail(
        "No Indian PIN codes were found within the requested radius. Verify your store GPS pin.",
        404
      );
    }

    const sampleAreas = Array.from(
      new Set(
        result.matches
          .slice(0, 12)
          .map((m) => [m.placeName, m.district].filter(Boolean).join(", "))
          .filter(Boolean)
      )
    ).slice(0, 8);

    const districtsCovered = Array.from(
      new Set(result.matches.map((m) => m.district).filter(Boolean))
    );

    return NextResponse.json(
      {
        success: true,
        data: {
          center: { lat, lng },
          resolvedByGeocode,
          source: result.source,
          radiusKm: result.radiusKm,
          total: result.total,
          pincodes: result.pincodes,
          commaSeparated: result.pincodes.join(", "),
          districtsCovered,
          sampleAreas,
        },
      },
      { status: 200, headers: { "Cache-Control": "no-store" } }
    );
  } catch (error) {
    return handleApiError(error);
  }
}
