import {
  isCloudSyncEnabled,
  loadCloudSavedCities,
  saveCloudSavedCities,
} from "./persistence.cloud";
import { dedupeSavedCities } from "@/features/locations/utils/locationKeys";

export const STORAGE_SCHEMA_VERSION = 2;
const STORAGE_KEY = "savedCities";
const COOKIE_KEY = "weather_client_id";

export type SavedCity = {
  id: string;
  province: string;
  city: string;
  adcode?: string;
  locationId?: string;
  latitude?: string;
  longitude?: string;
  timezone?: string;
  country?: string;
  countryCode?: string;
};
export type SavedCitiesSyncStatus = "ready" | "recoverable-error";
export type SavedCitiesSyncResult = {
  cities: SavedCity[];
  syncStatus: SavedCitiesSyncStatus;
  reason?: string;
};
export type SavedCitiesEnvelope = { version: number; cities: SavedCity[] };

const trimStr = (v: unknown) => (typeof v === "string" && v.trim() ? v.trim() : undefined);

export const createPersistenceId = () =>
  typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
    ? crypto.randomUUID()
    : `cid_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;

const safeReadStorage = (key: string): string | null => {
  try {
    return typeof localStorage !== "undefined" ? localStorage.getItem(key) : null;
  } catch {
    return null;
  }
};

const safeWriteStorage = (key: string, value: string): void => {
  try {
    if (typeof localStorage !== "undefined") localStorage.setItem(key, value);
  } catch {
    // Ignore storage quota or privacy-mode errors.
  }
};

export const getOrCreateClientId = (): string => {
  const prefix = `${COOKIE_KEY}=`;
  try {
    const hit = document.cookie
      .split(";")
      .map((p) => p.trim())
      .find((p) => p.startsWith(prefix));
    if (hit) {
      const decoded = decodeURIComponent(hit.slice(prefix.length)).trim();
      if (decoded) return decoded;
    }
  } catch {
    // Ignore malformed cookie percent-encoding or blocked cookie access.
  }
  const id = createPersistenceId();
  try {
    document.cookie = `${COOKIE_KEY}=${encodeURIComponent(id)}; path=/; max-age=63072000; samesite=lax`;
  } catch {
    // Ignore cookie write restrictions.
  }
  return id;
};

export const normalizeSavedCities = (input: unknown): SavedCity[] => {
  if (!Array.isArray(input)) return [];
  const mapped: SavedCity[] = [];
  for (const item of input) {
    if (!item || typeof item !== "object") continue;
    const c = item as Record<string, unknown>;
    const province = trimStr(c.province);
    const city = trimStr(c.city);
    if (!province || !city) continue;
    const adcode = trimStr(c.adcode);
    const locationId = trimStr(c.locationId) ?? trimStr(c.qweatherId);
    mapped.push({
      id: trimStr(c.id) ?? adcode ?? locationId ?? createPersistenceId(),
      province,
      city,
      adcode,
      locationId,
      latitude: trimStr(c.latitude),
      longitude: trimStr(c.longitude),
      timezone: trimStr(c.timezone),
      country: trimStr(c.country),
      countryCode: trimStr(c.countryCode),
    });
  }
  return dedupeSavedCities(mapped);
};

export const writeLocalSavedCities = (cities: SavedCity[]): SavedCity[] => {
  const env: SavedCitiesEnvelope = {
    version: STORAGE_SCHEMA_VERSION,
    cities: normalizeSavedCities(cities),
  };
  safeWriteStorage(STORAGE_KEY, JSON.stringify(env));
  return env.cities;
};

export const getSavedCitiesSnapshot = (): SavedCity[] => {
  const raw = safeReadStorage(STORAGE_KEY);
  if (!raw) return [];
  try {
    const p = JSON.parse(raw) as unknown;
    const isEnv = Boolean(
      p &&
      !Array.isArray(p) &&
      typeof p === "object" &&
      Array.isArray((p as SavedCitiesEnvelope).cities)
    );
    const list = Array.isArray(p) ? p : isEnv ? (p as SavedCitiesEnvelope).cities : [];
    const env: SavedCitiesEnvelope = {
      version: STORAGE_SCHEMA_VERSION,
      cities: normalizeSavedCities(list),
    };
    if (!isEnv || (p as SavedCitiesEnvelope).version !== STORAGE_SCHEMA_VERSION) {
      safeWriteStorage(STORAGE_KEY, JSON.stringify(env));
    }
    return env.cities;
  } catch {
    return [];
  }
};

const ok = (cities: SavedCity[]): SavedCitiesSyncResult => ({ cities, syncStatus: "ready" });
const fail = (cities: SavedCity[], err: unknown, fb: string): SavedCitiesSyncResult => ({
  cities,
  syncStatus: "recoverable-error",
  reason: err instanceof Error ? err.message : fb,
});

export const saveSavedCities = async (cities: SavedCity[]): Promise<SavedCitiesSyncResult> => {
  const normalized = writeLocalSavedCities(cities);
  if (!isCloudSyncEnabled()) return ok(normalized);
  try {
    await saveCloudSavedCities(normalized);
    return ok(normalized);
  } catch (err) {
    console.error("Failed to sync saved cities to Firebase:", err);
    return fail(normalized, err, "Failed to sync saved cities to Firebase.");
  }
};

export const loadSavedCities = () => loadSavedCitiesWithSync();

export const loadSavedCitiesWithSync = async (
  options: { onCloudUpdate?: (cities: SavedCity[]) => void } = {}
): Promise<SavedCitiesSyncResult> => {
  const local = getSavedCitiesSnapshot();
  if (!isCloudSyncEnabled()) {
    options.onCloudUpdate?.(local);
    return ok(local);
  }
  try {
    const cloud = await loadCloudSavedCities();
    if (cloud.length) {
      const merged = writeLocalSavedCities(cloud);
      options.onCloudUpdate?.(merged);
      return ok(merged);
    }
    if (local.length) {
      const persisted = await saveSavedCities(local);
      options.onCloudUpdate?.(persisted.cities);
      return persisted;
    }
    options.onCloudUpdate?.([]);
    return ok([]);
  } catch (err) {
    console.error("Failed to load saved cities from Firebase:", err);
    options.onCloudUpdate?.(local);
    return fail(local, err, "Failed to load saved cities from Firebase.");
  }
};
