const MAX_SHARED_CITIES = 4;
const SAFE_CITY_TOKEN = /^[A-Za-z0-9_.:-]+$/;

const toRawString = (value: unknown): string | undefined => {
  if (Array.isArray(value)) return value.join(",");
  return typeof value === "string" ? value : undefined;
};

/**
 * Decodes `?cities=...` (or legacy `?compare=...`) into a deduplicated, bounded
 * array of safe location tokens.
 */
export const decodeCitiesQuery = (value: unknown, limit = MAX_SHARED_CITIES): string[] => {
  const raw = toRawString(value);
  if (!raw) return [];

  const result: string[] = [];
  for (const part of raw.split(",")) {
    let decoded = part.trim();
    if (!decoded) continue;
    try {
      decoded = decodeURIComponent(decoded).trim();
    } catch {
      continue;
    }
    if (!decoded || !SAFE_CITY_TOKEN.test(decoded) || result.includes(decoded)) {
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
  const normalized = decodeCitiesQuery(ids.join(","), limit);
  return normalized.join(",");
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
