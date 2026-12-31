import { inflateRawSync } from "zlib";
import { connectDB } from "@/lib/db";
import { haversineDistanceKm } from "@/lib/location";
import { PincodeCentroid } from "@/models/PincodeCentroid";

export interface NearbyPincodeMatch {
  pincode: string;
  placeName: string;
  district: string;
  state: string;
  distanceKm: number;
  lat: number;
  lng: number;
}

interface CachedCentroid {
  pincode: string;
  placeName: string;
  district: string;
  state: string;
  lat: number;
  lng: number;
}

const GEONAMES_IN_ZIP_URL = "https://download.geonames.org/export/zip/IN.zip";
const INDIA_PINCODE_API_BASE = "https://aniket-thapa.github.io/india-pincode-api";
const MIN_EXPECTED_PINCODES = 5000;

declare global {
  var __indiaPincodeCentroidsCache: CachedCentroid[] | undefined;
  var __indiaPincodeLoadPromise: Promise<CachedCentroid[]> | undefined;
}

/**
 * Extracts a named text file from a standard ZIP archive using only Node's built-in zlib.
 */
function extractFileFromZipBuffer(
  zipBuf: Buffer,
  targetFileName: string
): string | null {
  // Locate End of Central Directory (EOCD) signature 0x06054b50
  const minPos = Math.max(0, zipBuf.length - 65557);
  let eocdPos = -1;
  for (let i = zipBuf.length - 22; i >= minPos; i--) {
    if (zipBuf.readUInt32LE(i) === 0x06054b50) {
      eocdPos = i;
      break;
    }
  }
  if (eocdPos === -1) return null;

  const totalEntries = zipBuf.readUInt16LE(eocdPos + 10);
  let cdPos = zipBuf.readUInt32LE(eocdPos + 16);

  for (let i = 0; i < totalEntries; i++) {
    if (cdPos + 46 > zipBuf.length) break;
    if (zipBuf.readUInt32LE(cdPos) !== 0x02014b50) break;

    const compressionMethod = zipBuf.readUInt16LE(cdPos + 10);
    const compressedSize = zipBuf.readUInt32LE(cdPos + 20);
    const nameLen = zipBuf.readUInt16LE(cdPos + 28);
    const extraLen = zipBuf.readUInt16LE(cdPos + 30);
    const commentLen = zipBuf.readUInt16LE(cdPos + 32);
    const localHeaderOffset = zipBuf.readUInt32LE(cdPos + 42);

    const fileName = zipBuf.toString("utf8", cdPos + 46, cdPos + 46 + nameLen);
    cdPos += 46 + nameLen + extraLen + commentLen;

    if (fileName.toLowerCase() === targetFileName.toLowerCase()) {
      if (
        localHeaderOffset + 30 > zipBuf.length ||
        zipBuf.readUInt32LE(localHeaderOffset) !== 0x04034b50
      ) {
        return null;
      }

      const lhNameLen = zipBuf.readUInt16LE(localHeaderOffset + 26);
      const lhExtraLen = zipBuf.readUInt16LE(localHeaderOffset + 28);
      const dataStart = localHeaderOffset + 30 + lhNameLen + lhExtraLen;
      const compressedData = zipBuf.subarray(
        dataStart,
        dataStart + compressedSize
      );

      if (compressionMethod === 0) {
        return compressedData.toString("utf8");
      }
      if (compressionMethod === 8) {
        return inflateRawSync(compressedData).toString("utf8");
      }
      return null;
    }
  }

  return null;
}

/**
 * Parses GeoNames tab-separated IN.txt and averages coordinates per 6-digit PIN code.
 * Columns: [0]country, [1]postalCode, [2]placeName, [3]state, [5]district, [9]lat, [10]lng
 */
function parseGeoNamesIndiaText(rawText: string): CachedCentroid[] {
  const buckets = new Map<
    string,
    {
      placeName: string;
      district: string;
      state: string;
      latSum: number;
      lngSum: number;
      count: number;
    }
  >();

  const lines = rawText.split(/\r?\n/);
  for (const line of lines) {
    if (!line) continue;
    const cols = line.split("\t");
    if (cols.length < 11) continue;

    const pin = (cols[1] || "").trim();
    if (!/^\d{6}$/.test(pin)) continue;

    const lat = Number(cols[9]);
    const lng = Number(cols[10]);
    // Keep strictly within India's geographic bounding box
    if (
      !Number.isFinite(lat) ||
      !Number.isFinite(lng) ||
      lat < 6 ||
      lat > 38 ||
      lng < 68 ||
      lng > 98
    ) {
      continue;
    }

    const existing = buckets.get(pin);
    if (existing) {
      existing.latSum += lat;
      existing.lngSum += lng;
      existing.count += 1;
    } else {
      buckets.set(pin, {
        placeName: (cols[2] || "").trim(),
        state: (cols[3] || "").trim(),
        district: (cols[5] || "").trim(),
        latSum: lat,
        lngSum: lng,
        count: 1,
      });
    }
  }

  const results: CachedCentroid[] = [];
  for (const [pincode, b] of buckets.entries()) {
    results.push({
      pincode,
      placeName: b.placeName,
      district: b.district,
      state: b.state,
      lat: Number((b.latSum / b.count).toFixed(6)),
      lng: Number((b.lngSum / b.count).toFixed(6)),
    });
  }

  return results;
}

async function seedCentroidsIntoMongo(centroids: CachedCentroid[]): Promise<void> {
  if (centroids.length === 0) return;

  const CHUNK_SIZE = 2000;
  for (let i = 0; i < centroids.length; i += CHUNK_SIZE) {
    const slice = centroids.slice(i, i + CHUNK_SIZE);
    await PincodeCentroid.bulkWrite(
      slice.map((c) => ({
        updateOne: {
          filter: { pincode: c.pincode },
          update: {
            $setOnInsert: {
              pincode: c.pincode,
              placeName: c.placeName,
              district: c.district,
              state: c.state,
              location: {
                type: "Point",
                coordinates: [c.lng, c.lat],
              },
            },
          },
          upsert: true,
        },
      })),
      { ordered: false }
    ).catch(() => {});
  }
}

async function loadIndiaPincodeDataset(): Promise<CachedCentroid[]> {
  if (
    globalThis.__indiaPincodeCentroidsCache &&
    globalThis.__indiaPincodeCentroidsCache.length >= MIN_EXPECTED_PINCODES
  ) {
    return globalThis.__indiaPincodeCentroidsCache;
  }

  if (globalThis.__indiaPincodeLoadPromise) {
    return globalThis.__indiaPincodeLoadPromise;
  }

  globalThis.__indiaPincodeLoadPromise = (async () => {
    await connectDB();

    // 1. Check MongoDB cache first
    const existingCount = await PincodeCentroid.estimatedDocumentCount();
    if (existingCount >= MIN_EXPECTED_PINCODES) {
      const docs = await PincodeCentroid.find({})
        .select("pincode placeName district state location.coordinates")
        .lean();

      const mapped: CachedCentroid[] = docs
        .filter((d) => d.location?.coordinates?.length === 2)
        .map((d) => ({
          pincode: d.pincode,
          placeName: d.placeName || "",
          district: d.district || "",
          state: d.state || "",
          lng: d.location.coordinates[0],
          lat: d.location.coordinates[1],
        }));

      globalThis.__indiaPincodeCentroidsCache = mapped;
      return mapped;
    }

    // 2. Download GeoNames IN.zip once and cache into MongoDB + memory
    const res = await fetch(GEONAMES_IN_ZIP_URL, {
      headers: {
        "User-Agent": "ServiceHub-Hyperlocal/1.0",
      },
      signal: AbortSignal.timeout(20000),
    });

    if (!res.ok) {
      throw new Error(`GeoNames dataset download failed (${res.status}).`);
    }

    const arrayBuf = await res.arrayBuffer();
    const rawText = extractFileFromZipBuffer(Buffer.from(arrayBuf), "IN.txt");
    if (!rawText) {
      throw new Error("Could not extract IN.txt from GeoNames archive.");
    }

    const centroids = parseGeoNamesIndiaText(rawText);
    if (centroids.length < MIN_EXPECTED_PINCODES) {
      throw new Error("Parsed GeoNames dataset had unexpectedly few rows.");
    }

    globalThis.__indiaPincodeCentroidsCache = centroids;
    // Persist to MongoDB for fast cold starts
    await seedCentroidsIntoMongo(centroids);

    return centroids;
  })();

  try {
    return await globalThis.__indiaPincodeLoadPromise;
  } finally {
    globalThis.__indiaPincodeLoadPromise = undefined;
  }
}

/**
 * Fallback query using open-source India Pincode API by state if GeoNames is unreachable.
 */
async function fallbackStatePincodesWithinRadius(params: {
  lat: number;
  lng: number;
  radiusKm: number;
  stateName?: string;
}): Promise<NearbyPincodeMatch[]> {
  if (!params.stateName) return [];

  const slug = params.stateName
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  if (!slug) return [];

  const stateRes = await fetch(`${INDIA_PINCODE_API_BASE}/states/${slug}.json`, {
    signal: AbortSignal.timeout(8000),
  });
  if (!stateRes.ok) return [];

  const stateJson = (await stateRes.json()) as {
    name?: string;
    districts?: Array<{ name: string; slug: string }>;
  };

  const districts = stateJson.districts ?? [];
  const seen = new Map<string, NearbyPincodeMatch>();

  // Fetch districts in parallel batches of 8
  const BATCH = 8;
  for (let i = 0; i < districts.length; i += BATCH) {
    const chunk = districts.slice(i, i + BATCH);
    const responses = await Promise.allSettled(
      chunk.map(async (d) => {
        const r = await fetch(
          `${INDIA_PINCODE_API_BASE}/districts/${slug}/${d.slug}.json`,
          { signal: AbortSignal.timeout(6000) }
        );
        if (!r.ok) return null;
        return (await r.json()) as {
          state?: string;
          district?: string;
          offices?: Array<{
            officeName?: string;
            pincode?: string;
            latitude?: number | null;
            longitude?: number | null;
          }>;
        };
      })
    );

    for (const item of responses) {
      if (item.status !== "fulfilled" || !item.value) continue;
      const dData = item.value;
      for (const office of dData.offices ?? []) {
        const pin = (office.pincode || "").trim();
        if (
          !/^\d{6}$/.test(pin) ||
          typeof office.latitude !== "number" ||
          typeof office.longitude !== "number"
        ) {
          continue;
        }
        const dist = haversineDistanceKm(
          params.lat,
          params.lng,
          office.latitude,
          office.longitude
        );
        if (dist <= params.radiusKm) {
          const prev = seen.get(pin);
          if (!prev || dist < prev.distanceKm) {
            seen.set(pin, {
              pincode: pin,
              placeName: office.officeName || "",
              district: dData.district || "",
              state: dData.state || params.stateName || "",
              distanceKm: dist,
              lat: office.latitude,
              lng: office.longitude,
            });
          }
        }
      }
    }
  }

  return Array.from(seen.values()).sort((a, b) => a.distanceKm - b.distanceKm);
}

/**
 * Finds all Indian 6-digit PIN codes within `radiusKm` of `(lat, lng)`,
 * sorted by exact Haversine distance (closest first).
 */
export async function findPincodesWithinRadius(params: {
  lat: number;
  lng: number;
  radiusKm?: number;
  stateHint?: string;
  includePincode?: string;
}): Promise<{
  source: "geonames_cache" | "india_pincode_api_fallback";
  radiusKm: number;
  total: number;
  matches: NearbyPincodeMatch[];
  pincodes: string[];
}> {
  const radiusKm = Math.min(150, Math.max(1, params.radiusKm ?? 100));

  let matches: NearbyPincodeMatch[] = [];
  let source: "geonames_cache" | "india_pincode_api_fallback" =
    "geonames_cache";

  try {
    const dataset = await loadIndiaPincodeDataset();

    // Fast bounding-box pre-filter before Haversine
    const latDelta = radiusKm / 111.0;
    const cosLat = Math.max(0.1, Math.cos((params.lat * Math.PI) / 180));
    const lngDelta = radiusKm / (111.32 * cosLat);

    const minLat = params.lat - latDelta;
    const maxLat = params.lat + latDelta;
    const minLng = params.lng - lngDelta;
    const maxLng = params.lng + lngDelta;

    for (const row of dataset) {
      if (
        row.lat < minLat ||
        row.lat > maxLat ||
        row.lng < minLng ||
        row.lng > maxLng
      ) {
        continue;
      }

      const dist = haversineDistanceKm(params.lat, params.lng, row.lat, row.lng);
      if (dist <= radiusKm) {
        matches.push({
          pincode: row.pincode,
          placeName: row.placeName,
          district: row.district,
          state: row.state,
          distanceKm: dist,
          lat: row.lat,
          lng: row.lng,
        });
      }
    }

    matches.sort((a, b) => a.distanceKm - b.distanceKm);
  } catch {
    source = "india_pincode_api_fallback";
    matches = await fallbackStatePincodesWithinRadius({
      lat: params.lat,
      lng: params.lng,
      radiusKm,
      stateName: params.stateHint,
    });
  }

  // Always guarantee the store's own 6-digit pincode sits at index 0
  const cleanOwnPin = (params.includePincode || "").trim();
  const orderedPins: string[] = [];
  const pinSet = new Set<string>();

  if (/^\d{6}$/.test(cleanOwnPin)) {
    orderedPins.push(cleanOwnPin);
    pinSet.add(cleanOwnPin);
  }

  for (const m of matches) {
    if (!pinSet.has(m.pincode)) {
      pinSet.add(m.pincode);
      orderedPins.push(m.pincode);
    }
  }

  return {
    source,
    radiusKm,
    total: orderedPins.length,
    matches,
    pincodes: orderedPins,
  };
}
