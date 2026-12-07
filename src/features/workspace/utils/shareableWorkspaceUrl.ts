const MAX_SHARED_CITIES = 4;
export const MAX_CITIES_QUERY_LENGTH = 512;
export const MAX_CITY_TOKEN_LENGTH = 64;
const SAFE_CITY_TOKEN = /^[A-Za-z0-9_.:-]{1,64}$/;

const toRawString = (value: unknown): string | undefined => {
  if (Array.isArray(value)) return value.join(",");
  return typeof value === "string" ? value : undefined;
};

/**
 * Decodes `?cities=...` (or legacy `?compare=...`) into a deduplicated, bounded
 * array of safe location tokens. Rejects oversized query strings and tokens.
 */
export const decodeCitiesQuery = (value: unknown, limit = MAX_SHARED_CITIES): string[] => {
  const raw = toRawString(value);
  if (!raw || raw.length > MAX_CITIES_QUERY_LENGTH) return [];

  const result: string[] = [];
  for (const part of raw.split(",")) {
    const trimmed = part.trim();
    if (!trimmed || trimmed.length > MAX_CITY_TOKEN_LENGTH * 3) continue;
    let decoded: string;
    try {
      decoded = decodeURIComponent(trimmed).trim();
    } catch {
      continue;
    }
    if (
      !decoded ||
      decoded.length > MAX_CITY_TOKEN_LENGTH ||
      !SAFE_CITY_TOKEN.test(decoded) ||
      result.includes(decoded)
    ) {
      continue;
    }
    result.push(decoded);
    if (result.length >= limit) break;
  }

  return result;
};

/**
 * Encodes a list of city location IDs into a canonical comma-separated query string.
 */
export const encodeCitiesQuery = (ids: string[], limit = MAX_SHARED_CITIES): string => {
  const result: string[] = [];
  for (const id of ids) {
    if (typeof id !== "string") continue;
    const trimmed = id.trim();
    if (
      !trimmed ||
      trimmed.length > MAX_CITY_TOKEN_LENGTH ||
      !SAFE_CITY_TOKEN.test(trimmed) ||
      result.includes(trimmed)
    ) {
      continue;
    }
    result.push(trimmed);
    if (result.length >= limit) break;
  }
  const encoded = result.join(",");
  return encoded.length <= MAX_CITIES_QUERY_LENGTH ? encoded : "";
};

/**
 * Resolves the active compare city list from URL query parameters,
 * preferring `?cities=` and falling back to `?compare=` for backwards compatibility.
 */
export const resolveWorkspaceCitiesQuery = (
  query: Record<string, unknown>,
  limit = MAX_SHARED_CITIES
): string[] => {
  const fromCities = decodeCitiesQuery(query.cities, limit);
  if (fromCities.length > 0) return fromCities;
  return decodeCitiesQuery(query.compare, limit);
};
