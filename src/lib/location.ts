import mongoose from "mongoose";
import { round2 } from "@/lib/billing-math";
import {
  DeliveryPartnerProfile,
  type GeoPoint,
} from "@/models/DeliveryPartnerProfile";
import "@/models/User";

export interface GeocodeResult {
  lat: number;
  lng: number;
  geoPoint: GeoPoint;
  displayName: string;
  precision?: "exact" | "locality" | "pincode";
}

export interface StructuredAddressResult {
  line1: string;
  line2: string;
  city: string;
  state: string;
  pincode: string;
  lat: number;
  lng: number;
  displayName: string;
}

export interface RankedDeliveryCandidate {
  profileId: string;
  userId: string;
  name: string;
  phone: string;
  email: string;
  vehicleType: string;
  vehicleNumber: string;
  availabilityStatus: "online" | "busy" | "offline";
  activeOrderCount: number;
  maxConcurrentOrders: number;
  ratingAvg: number;
  distanceToPickupKm: number | null;
  distanceToDropoffKm: number | null;
  totalTripKm: number | null;
  estimatedRouteKm: number;
  estimatedPayout: number;
  pincodeMatch: "exact" | "prefix" | "none";
  withinRadius: boolean;
  dropoffWithinRadius: boolean;
  gpsFresh: boolean;
  score: number;
  matchReasons: string[];
}

interface NominatimAddress {
  house_number?: string;
  road?: string;
  pedestrian?: string;
  residential?: string;
  neighbourhood?: string;
  suburb?: string;
  quarter?: string;
  village?: string;
  hamlet?: string;
  town?: string;
  city?: string;
  municipality?: string;
  county?: string;
  state_district?: string;
  state?: string;
  postcode?: string;
}

interface NominatimItem {
  lat?: string;
  lon?: string;
  display_name?: string;
  address?: NominatimAddress;
}

const NOMINATIM_HEADERS = {
  "User-Agent": "ServiceHub-Hyperlocal-Dispatch/1.0 (contact@servicehub.local)",
  Accept: "application/json",
  "Accept-Language": "en-IN,en;q=0.9",
};

export function toGeoPoint(lng: number, lat: number): GeoPoint {
  return {
    type: "Point",
    coordinates: [Number(lng.toFixed(6)), Number(lat.toFixed(6))],
  };
}

/**
 * Great-circle distance in kilometers between two coordinates.
 */
export function haversineDistanceKm(
  lat1: number,
  lng1: number,
  lat2: number,
  lng2: number
): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) *
      Math.cos(toRad(lat2)) *
      Math.sin(dLng / 2) *
      Math.sin(dLng / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return round2(R * c);
}

function parseNominatimAddress(item: NominatimItem): StructuredAddressResult | null {
  const lat = Number(item.lat);
  const lng = Number(item.lon);
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;

  const addr = item.address ?? {};
  const displayName = (item.display_name || "").trim();

  const streetParts = [
    addr.house_number,
    addr.road || addr.pedestrian || addr.residential,
    addr.neighbourhood || addr.quarter,
  ]
    .map((p) => (p || "").trim())
    .filter(Boolean);

  const areaParts = [addr.suburb, addr.village || addr.hamlet]
    .map((p) => (p || "").trim())
    .filter(Boolean);

  const fallbackFirst = displayName
    .split(",")
    .slice(0, 2)
    .map((s) => s.trim())
    .filter(Boolean)
    .join(", ");

  const line1 =
    streetParts.join(", ") ||
    areaParts[0] ||
    fallbackFirst ||
    "Pinned Location";

  const city = (
    addr.city ||
    addr.town ||
    addr.village ||
    addr.municipality ||
    addr.state_district ||
    addr.county ||
    ""
  ).trim();

  const line2Candidate = areaParts
    .filter(
      (part) =>
        !line1.toLowerCase().includes(part.toLowerCase()) &&
        part.toLowerCase() !== city.toLowerCase()
    )
    .join(", ");

  const state = (addr.state || "").trim();
  const pincode = (addr.postcode || "").replace(/\D/g, "").slice(0, 6);

  return {
    line1,
    line2: line2Candidate,
    city,
    state,
    pincode,
    lat: Number(lat.toFixed(6)),
    lng: Number(lng.toFixed(6)),
    displayName: displayName || [line1, city, state, pincode].filter(Boolean).join(", "),
  };
}

/**
 * Reverse geocode browser GPS coordinates into structured Indian address fields.
 */
export async function reverseGeocode(
  lat: number,
  lng: number
): Promise<StructuredAddressResult | null> {
  try {
    const url = new URL("https://nominatim.openstreetmap.org/reverse");
    url.searchParams.set("lat", String(lat));
    url.searchParams.set("lon", String(lng));
    url.searchParams.set("format", "jsonv2");
    url.searchParams.set("addressdetails", "1");
    url.searchParams.set("zoom", "18");

    const res = await fetch(url.toString(), {
      headers: NOMINATIM_HEADERS,
      signal: AbortSignal.timeout(5000),
    });
    if (!res.ok) return null;

    const item = (await res.json()) as NominatimItem;
    const parsed = parseNominatimAddress(item);
    if (!parsed) return null;

    // Keep the exact GPS coordinates passed in rather than snapped road center
    return {
      ...parsed,
      lat: Number(lat.toFixed(6)),
      lng: Number(lng.toFixed(6)),
    };
  } catch {
    return null;
  }
}

/**
 * Autocomplete search for landmarks, streets, localities, and pincodes in India.
 */
export async function searchAddressSuggestions(
  query: string,
  limit = 5
): Promise<StructuredAddressResult[]> {
  const clean = query.trim();
  if (clean.length < 3) return [];

  try {
    const url = new URL("https://nominatim.openstreetmap.org/search");
    url.searchParams.set("q", clean);
    url.searchParams.set("format", "jsonv2");
    url.searchParams.set("addressdetails", "1");
    url.searchParams.set("countrycodes", "in");
    url.searchParams.set("limit", String(Math.min(8, Math.max(1, limit))));

    const res = await fetch(url.toString(), {
      headers: NOMINATIM_HEADERS,
      signal: AbortSignal.timeout(5000),
    });
    if (!res.ok) return [];

    const items = (await res.json()) as NominatimItem[];
    return items
      .map((item) => parseNominatimAddress(item))
      .filter((x): x is StructuredAddressResult => x !== null);
  } catch {
    return [];
  }
}

/**
 * OpenStreetMap Nominatim forward geocoder with full-address -> locality -> pincode fallback.
 */
export async function geocodeAddress(params: {
  line1?: string;
  line2?: string;
  city?: string;
  state?: string;
  pincode?: string;
  country?: string;
}): Promise<GeocodeResult | null> {
  const country = params.country || "India";
  const queries: Array<{ q: string; precision: "exact" | "locality" | "pincode" }> =
    [];

  const fullParts = [
    params.line1,
    params.line2,
    params.city,
    params.state,
    params.pincode,
    country,
  ]
    .map((p) => (p || "").trim())
    .filter(Boolean);

  if (fullParts.length >= 2) {
    queries.push({ q: fullParts.join(", "), precision: "exact" });
  }

  const localityParts = [params.pincode, params.city, params.state, country]
    .map((p) => (p || "").trim())
    .filter(Boolean);
  if (localityParts.length >= 2) {
    const q = localityParts.join(", ");
    if (!queries.some((item) => item.q === q)) {
      queries.push({ q, precision: "locality" });
    }
  }

  if (params.pincode?.trim()) {
    const pinQ = `${params.pincode.trim()}, ${country}`;
    if (!queries.some((item) => item.q === pinQ)) {
      queries.push({ q: pinQ, precision: "pincode" });
    }
  }

  const cityState = [params.city, params.state, country]
    .map((p) => (p || "").trim())
    .filter(Boolean);
  if (cityState.length >= 2) {
    const q = cityState.join(", ");
    if (!queries.some((item) => item.q === q)) {
      queries.push({ q, precision: "locality" });
    }
  }

  for (const entry of queries) {
    try {
      const url = new URL("https://nominatim.openstreetmap.org/search");
      url.searchParams.set("q", entry.q);
      url.searchParams.set("format", "json");
      url.searchParams.set("limit", "1");
      url.searchParams.set("countrycodes", "in");

      const res = await fetch(url.toString(), {
        headers: NOMINATIM_HEADERS,
        signal: AbortSignal.timeout(4500),
      });

      if (!res.ok) continue;
      const results = (await res.json()) as Array<{
        lat?: string;
        lon?: string;
        display_name?: string;
      }>;

      if (results.length > 0 && results[0].lat && results[0].lon) {
        const lat = Number(results[0].lat);
        const lng = Number(results[0].lon);
        if (Number.isFinite(lat) && Number.isFinite(lng)) {
          return {
            lat,
            lng,
            geoPoint: toGeoPoint(lng, lat),
            displayName: results[0].display_name || entry.q,
            precision: entry.precision,
          };
        }
      }
    } catch {
      // Try next fallback query silently
    }
  }

  return null;
}

export function calculateDeliveryPayout(params: {
  payoutType: "fixed_per_delivery" | "base_plus_km";
  basePayoutAmount: number;
  perKmRate: number;
  distanceKm: number;
}): number {
  if (params.payoutType === "base_plus_km") {
    const roadKm = Math.max(1, params.distanceKm);
    return round2(params.basePayoutAmount + roadKm * params.perKmRate);
  }
  return round2(params.basePayoutAmount);
}

/**
 * Intelligent Multi-Factor Delivery Partner Ranking Engine
 *
 * Scoring breakdown (max ~110 pts):
 *  - Pickup Proximity (Rider -> Store GPS):             up to 35 pts
 *  - Customer Drop-off Proximity & Route Efficiency:    up to 20 pts
 *  - Customer Pincode / Postal Zone Match:              up to 20 pts
 *  - Current Workload (fewer active orders):            up to 15 pts
 *  - Availability Status (online vs busy):              up to 10 pts
 *  - Rating + Fresh GPS Heartbeat (<15 min):            up to 10 pts
 */
export async function rankDeliveryPartnersForOrder(params: {
  businessId: mongoose.Types.ObjectId | string;
  pickupLocation?: GeoPoint | null;
  dropoffLocation?: GeoPoint | null;
  customerPincode: string;
  includeOffline?: boolean;
}): Promise<RankedDeliveryCandidate[]> {
  const query: Record<string, unknown> = {
    businessId: new mongoose.Types.ObjectId(params.businessId),
    approvalStatus: "approved",
    isActive: true,
  };

  if (!params.includeOffline) {
    query.availabilityStatus = { $in: ["online", "busy"] };
  }

  const profiles = await DeliveryPartnerProfile.find(query)
    .populate("userId", "name email phone status")
    .lean();

  const cleanPin = params.customerPincode.trim();
  const pinPrefix3 = cleanPin.slice(0, 3);
  const nowMs = Date.now();

  const pickupCoords = params.pickupLocation?.coordinates ?? null;
  const dropoffCoords = params.dropoffLocation?.coordinates ?? null;

  // Store -> Customer base route distance (1.25x road factor over straight-line)
  const storeToCustomerKm =
    pickupCoords && dropoffCoords
      ? round2(
          haversineDistanceKm(
            pickupCoords[1],
            pickupCoords[0],
            dropoffCoords[1],
            dropoffCoords[0]
          ) * 1.25
        )
      : 3;

  const candidates: RankedDeliveryCandidate[] = [];

  for (const p of profiles) {
    const user = p.userId as unknown as {
      _id?: { toString(): string };
      name?: string;
      email?: string;
      phone?: string;
      status?: string;
    } | null;

    if (!user || user.status !== "active") continue;
    if (p.activeOrderCount >= p.maxConcurrentOrders && !params.includeOffline) {
      continue;
    }

    const matchReasons: string[] = [];
    let score = 0;

    // 1. Rider -> Store Pickup Proximity (up to 35 pts)
    let distanceToPickupKm: number | null = null;
    let distanceToDropoffKm: number | null = null;
    let totalTripKm: number | null = null;
    let withinRadius = true;
    let dropoffWithinRadius = true;

    const riderCoords = p.currentLocation?.coordinates ?? null;
    if (riderCoords && pickupCoords) {
      distanceToPickupKm = haversineDistanceKm(
        riderCoords[1],
        riderCoords[0],
        pickupCoords[1],
        pickupCoords[0]
      );
      if (distanceToPickupKm <= p.maxRadiusKm) {
        score += 35 * Math.exp(-distanceToPickupKm / 6);
        matchReasons.push(`${distanceToPickupKm} km from store`);
      } else {
        withinRadius = false;
        score += Math.max(0, 8 - (distanceToPickupKm - p.maxRadiusKm));
        matchReasons.push(
          `${distanceToPickupKm} km from store (outside ${p.maxRadiusKm} km)`
        );
      }
    }

    // 2. Customer Drop-off Proximity & Total Trip Efficiency (up to 20 pts)
    if (riderCoords && dropoffCoords) {
      distanceToDropoffKm = haversineDistanceKm(
        riderCoords[1],
        riderCoords[0],
        dropoffCoords[1],
        dropoffCoords[0]
      );

      // Total road trip: rider -> store + store -> customer
      const riderToStoreRoad =
        distanceToPickupKm !== null ? distanceToPickupKm * 1.25 : 0;
      totalTripKm = round2(riderToStoreRoad + storeToCustomerKm);

      if (distanceToDropoffKm <= p.maxRadiusKm) {
        score += 20 * Math.exp(-distanceToDropoffKm / 8);
        matchReasons.push(`${distanceToDropoffKm} km from customer`);
      } else {
        dropoffWithinRadius = false;
        score += Math.max(0, 4 - (distanceToDropoffKm - p.maxRadiusKm) * 0.5);
        matchReasons.push(
          `Customer ${distanceToDropoffKm} km away`
        );
      }
    } else if (pickupCoords && dropoffCoords) {
      totalTripKm = storeToCustomerKm;
    }

    // 3. Customer Pincode / Postal Zone Match (up to 20 pts)
    const servedPins = (p.servicePincodes || []).map((pin) => pin.trim());
    let pincodeMatch: "exact" | "prefix" | "none" = "none";

    if (cleanPin && servedPins.includes(cleanPin)) {
      pincodeMatch = "exact";
      score += 20;
      matchReasons.push(`Covers pincode ${cleanPin}`);
    } else if (
      pinPrefix3.length === 3 &&
      servedPins.some((pin) => pin.startsWith(pinPrefix3))
    ) {
      pincodeMatch = "prefix";
      score += 9;
      matchReasons.push(`Covers ${pinPrefix3}xxx zone`);
    }

    // 4. Workload Balancing (up to 15 pts)
    if (p.activeOrderCount === 0) {
      score += 15;
      matchReasons.push("Free (0 active)");
    } else if (p.activeOrderCount === 1) {
      score += 8;
      matchReasons.push("1 active order");
    } else {
      score += 2;
      matchReasons.push(`${p.activeOrderCount} active orders`);
    }

    // 5. Availability Status (up to 10 pts)
    if (p.availabilityStatus === "online") {
      score += 10;
    } else if (p.availabilityStatus === "busy") {
      score += 4;
    } else {
      score -= 40;
    }

    // 6. Rating & Fresh GPS Heartbeat (up to 10 pts)
    const gpsFresh = Boolean(
      p.locationUpdatedAt &&
        nowMs - new Date(p.locationUpdatedAt).getTime() <= 15 * 60 * 1000
    );
    if (gpsFresh) {
      score += 5;
      matchReasons.push("Live GPS active");
    }
    score += Math.min(5, p.ratingAvg || 0);

    const estimatedPayout = calculateDeliveryPayout({
      payoutType: p.payoutType,
      basePayoutAmount: p.basePayoutAmount,
      perKmRate: p.perKmRate,
      distanceKm: storeToCustomerKm,
    });

    candidates.push({
      profileId: p._id.toString(),
      userId: user._id?.toString() ?? "",
      name: user.name ?? "Delivery Partner",
      phone: user.phone ?? "",
      email: user.email ?? "",
      vehicleType: p.vehicle.vehicleType,
      vehicleNumber: p.vehicle.vehicleNumber,
      availabilityStatus: p.availabilityStatus,
      activeOrderCount: p.activeOrderCount,
      maxConcurrentOrders: p.maxConcurrentOrders,
      ratingAvg: p.ratingAvg,
      distanceToPickupKm,
      distanceToDropoffKm,
      totalTripKm,
      estimatedRouteKm: storeToCustomerKm,
      estimatedPayout,
      pincodeMatch,
      withinRadius,
      dropoffWithinRadius,
      gpsFresh,
      score: round2(score),
      matchReasons,
    });
  }

  return candidates.sort((a, b) => b.score - a.score);
}
