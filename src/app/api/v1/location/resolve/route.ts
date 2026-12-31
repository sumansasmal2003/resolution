import { NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import {
  geocodeAddress,
  reverseGeocode,
  searchAddressSuggestions,
} from "@/lib/location";
import { fail, handleApiError } from "@/lib/api-response";

export async function GET(request: Request) {
  try {
    // Allow signed-in users (or remove check if you want public landing usage too)
    const session = await getSession();
    if (!session) {
      return fail("Authentication required.", 401);
    }

    const { searchParams } = new URL(request.url);
    const mode = searchParams.get("mode") || "search";

    if (mode === "reverse") {
      const lat = Number(searchParams.get("lat"));
      const lng = Number(searchParams.get("lng"));

      if (
        !Number.isFinite(lat) ||
        !Number.isFinite(lng) ||
        lat < -90 ||
        lat > 90 ||
        lng < -180 ||
        lng > 180
      ) {
        return fail("Valid latitude and longitude are required.", 400);
      }

      const resolved = await reverseGeocode(lat, lng);
      if (!resolved) {
        return fail(
          "Could not resolve street details for these coordinates. You can enter the address manually while keeping your GPS pin.",
          404
        );
      }

      return NextResponse.json(
        { success: true, data: { location: resolved } },
        { status: 200, headers: { "Cache-Control": "no-store" } }
      );
    }

    if (mode === "geocode") {
      const line1 = (searchParams.get("line1") || "").trim();
      const line2 = (searchParams.get("line2") || "").trim();
      const city = (searchParams.get("city") || "").trim();
      const state = (searchParams.get("state") || "").trim();
      const pincode = (searchParams.get("pincode") || "").trim();

      if (!line1 && !city && !pincode) {
        return fail("Enter an address, city, or pincode to pin on map.", 400);
      }

      const geo = await geocodeAddress({ line1, line2, city, state, pincode });
      if (!geo) {
        return fail(
          "Could not find map coordinates for this address. Try searching a nearby landmark or clicking Detect My Location.",
          404
        );
      }

      return NextResponse.json(
        {
          success: true,
          data: {
            location: {
              lat: geo.lat,
              lng: geo.lng,
              displayName: geo.displayName,
              precision: geo.precision ?? "locality",
            },
          },
        },
        { status: 200, headers: { "Cache-Control": "no-store" } }
      );
    }

    // mode === "search"
    const q = (searchParams.get("q") || "").trim();
    if (q.length < 3) {
      return NextResponse.json(
        { success: true, data: { suggestions: [] } },
        { status: 200, headers: { "Cache-Control": "no-store" } }
      );
    }

    const suggestions = await searchAddressSuggestions(q, 5);
    return NextResponse.json(
      { success: true, data: { suggestions } },
      { status: 200, headers: { "Cache-Control": "no-store" } }
    );
  } catch (error) {
    return handleApiError(error);
  }
}
