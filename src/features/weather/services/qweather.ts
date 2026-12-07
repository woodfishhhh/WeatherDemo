import { appEnv } from "@/config/env";
import { httpClient, isHttpError } from "@/lib/http/client";
import type {
  AirQualityState,
  CityWeatherBundle,
  CurrentConditions,
  DailyForecastPoint,
  HistoricalTrendState,
  HourlyForecastPoint,
  LocationRecord,
  SavedCityWeatherSummary,
} from "@/features/weather/types";
import {
  normalizeAirQuality,
  normalizeCurrent,
  normalizeDaily,
  normalizeHistoricalTrendPoint,
  normalizeHourly,
  normalizeLocation,
  type QWeatherLocation,
} from "./qweather.mappers";

export type QWeatherDataset =
  "location" | "current" | "hourly" | "daily" | "air-quality" | "historical-trends";
export type QWeatherAdapterErrorCode = "invalid-payload" | "provider-error" | "unauthorized";

export class QWeatherAdapterError extends Error {
  readonly name = "QWeatherAdapterError";
  constructor(
    readonly dataset: QWeatherDataset,
    readonly code: QWeatherAdapterErrorCode,
    message: string
  ) {
    super(message);
  }
}

type QWRes<T = never> = {
  code?: string;
  location?: T[];
  now?: Record<string, string>;
  hourly?: Array<Record<string, string>>;
  daily?: Array<Record<string, string>>;
  weatherDaily?: Record<string, string> | Array<Record<string, string>>;
  weatherHourly?: Array<Record<string, string>>;
};
type SwrDataset = Exclude<QWeatherDataset, "location"> | "resolved-location";
type SwrEntry<T> = { value: T; freshUntil: number; staleUntil: number };

const SWR_PREFIX = "wthr_swr_v1:";
const AQI_CAP_KEY = "qweather_air_quality_capability";
const DAY_MS = 86_400_000;
const MAX_DISK_SWR_ENTRIES = 60;
const FRESH_MS: Record<SwrDataset, number> = {
  "resolved-location": DAY_MS,
  current: 600_000,
  hourly: 1_800_000,
  daily: 3_600_000,
  "air-quality": 3_600_000,
  "historical-trends": DAY_MS,
};

let aqiCap: "unknown" | "available" | "unauthorized" = "unknown";
const memCache = new Map<string, SwrEntry<unknown>>();
const inflight = new Map<string, Promise<unknown>>();
const hasWin = () => typeof window !== "undefined";
const isAuthErr = (e: unknown) => isHttpError(e) && (e.status === 401 || e.status === 403);
const locQuery = (loc: Pick<LocationRecord, "id" | "latitude" | "longitude">) =>
  loc.id || `${loc.longitude},${loc.latitude}`;
const utcDateKey = (d: Date) => d.toISOString().slice(0, 10).replace(/-/g, "");

const removeDisk = (key: string) => {
  if (!hasWin()) return;
  try {
    window.localStorage.removeItem(SWR_PREFIX + key);
  } catch {
    // Ignore storage removal errors.
  }
};

const readSession = (key: string): string | null => {
  if (!hasWin()) return null;
  try {
    return window.sessionStorage.getItem(key);
  } catch {
    return null;
  }
};

const writeSession = (key: string, value: string) => {
  if (!hasWin()) return;
  try {
    window.sessionStorage.setItem(key, value);
  } catch {
    // Ignore sessionStorage quota or privacy-mode errors.
  }
};

const evictDiskEntries = (now: number, reserve = 0): void => {
  if (!hasWin()) return;
  try {
    const live: Array<{ k: string; staleUntil: number }> = [];
    for (const k of Object.keys(window.localStorage)) {
      if (!k.startsWith(SWR_PREFIX)) continue;
      try {
        const p = JSON.parse(window.localStorage.getItem(k) ?? "null") as SwrEntry<unknown> | null;
        if (!p || typeof p.staleUntil !== "number" || p.staleUntil <= now) {
          window.localStorage.removeItem(k);
        } else {
          live.push({ k, staleUntil: p.staleUntil });
        }
      } catch {
        window.localStorage.removeItem(k);
      }
    }
    const maxKeep = Math.max(MAX_DISK_SWR_ENTRIES - reserve, 0);
    if (live.length > maxKeep) {
      live.sort((a, b) => a.staleUntil - b.staleUntil);
      for (const item of live.slice(0, live.length - maxKeep)) {
        window.localStorage.removeItem(item.k);
      }
    }
  } catch {
    // Ignore storage enumeration errors.
  }
};

const readDisk = <T>(key: string): SwrEntry<T> | null => {
  if (!hasWin()) return null;
  try {
    const parsed = JSON.parse(
      window.localStorage.getItem(SWR_PREFIX + key) ?? "null"
    ) as SwrEntry<T> | null;
    return typeof parsed?.freshUntil === "number" && typeof parsed?.staleUntil === "number"
      ? parsed
      : null;
  } catch {
    removeDisk(key);
    return null;
  }
};

const writeDisk = <T>(key: string, entry: SwrEntry<T>) => {
  if (!hasWin()) return;
  const serialized = JSON.stringify(entry);
  try {
    if (window.localStorage.length >= MAX_DISK_SWR_ENTRIES) {
      evictDiskEntries(Date.now(), 1);
    }
    window.localStorage.setItem(SWR_PREFIX + key, serialized);
  } catch {
    evictDiskEntries(Date.now(), 1);
    try {
      window.localStorage.setItem(SWR_PREFIX + key, serialized);
    } catch {
      // Ignore persistent storage quota errors.
    }
  }
};

const toQWError = (err: unknown, dataset: QWeatherDataset, fallback: string): Error => {
  if (err instanceof QWeatherAdapterError) return err;
  if (isHttpError(err) && err.data && typeof err.data === "object") {
    const info = (err.data as { error?: { detail?: unknown; title?: unknown } }).error;
    if (typeof info?.detail === "string" && /invalid or unauthorized api host/i.test(info.detail)) {
      return new QWeatherAdapterError(
        dataset,
        "provider-error",
        "QWeather API Host is invalid for this key. Please set VITE_QWEATHER_API_HOST to your dedicated host."
      );
    }
    if (typeof info?.title === "string") {
      return new QWeatherAdapterError(
        dataset,
        isAuthErr(err) ? "unauthorized" : "provider-error",
        `QWeather error: ${info.title}`
      );
    }
  }
  return new QWeatherAdapterError(
    dataset,
    "provider-error",
    err instanceof Error ? err.message : fallback
  );
};

const fetchQW = async <T extends { code?: string }>(
  url: string,
  params: Record<string, string | number | undefined>,
  dataset: QWeatherDataset,
  fallbackMsg: string,
  signal?: AbortSignal
): Promise<T> => {
  const { data } = await httpClient.get<T>(url, { params, signal });
  if (data?.code && data.code !== "200")
    throw new QWeatherAdapterError(dataset, "provider-error", fallbackMsg);
  return data;
};

const withSwr = async <T>(
  dataset: SwrDataset,
  keyId: string,
  loader: () => Promise<T>
): Promise<T> => {
  const key = `${dataset}:${keyId}`;
  const now = Date.now();
  const entry = (memCache.get(key) as SwrEntry<T> | undefined) ?? readDisk<T>(key);

  const fetchFresh = (): Promise<T> => {
    const existing = inflight.get(key);
    if (existing) return existing as Promise<T>;
    const req = loader()
      .then((value) => {
        const cacheable =
          value != null &&
          (dataset !== "air-quality" && dataset !== "historical-trends"
            ? true
            : (value as { status?: string }).status === "available");
        if (cacheable) {
          const ts = Date.now();
          const next: SwrEntry<T> = {
            value,
            freshUntil: ts + FRESH_MS[dataset],
            staleUntil: ts + Math.max(FRESH_MS[dataset], DAY_MS),
          };
          memCache.set(key, next);
          writeDisk(key, next);
        }
        return value;
      })
      .finally(() => inflight.delete(key));
    inflight.set(key, req);
    return req;
  };

  if (entry) {
    memCache.set(key, entry);
    if (entry.freshUntil > now) return entry.value;
    if (entry.staleUntil > now) {
      void fetchFresh().catch(() => undefined);
      return entry.value;
    }
    memCache.delete(key);
    removeDisk(key);
  }
  return fetchFresh();
};

export const __resetQWeatherRequestCache = (): void => {
  memCache.clear();
  inflight.clear();
  aqiCap = "unknown";
  if (hasWin()) {
    try {
      window.sessionStorage.removeItem(AQI_CAP_KEY);
    } catch {
      // Ignore sessionStorage errors.
    }
    try {
      Object.keys(window.localStorage)
        .filter((k) => k.startsWith(SWR_PREFIX))
        .forEach((k) => window.localStorage.removeItem(k));
    } catch {
      // Ignore localStorage errors.
    }
  }
};

const geoLookup = async (
  params: Record<string, string | number>,
  fallback: string,
  signal?: AbortSignal
): Promise<LocationRecord[]> => {
  try {
    const res = await fetchQW<QWRes<QWeatherLocation>>(
      `${appEnv.qweather.geoBaseUrl}/v2/city/lookup`,
      params,
      "location",
      fallback,
      signal
    );
    return (res.location ?? [])
      .map(normalizeLocation)
      .filter((x): x is LocationRecord => x !== null);
  } catch (err) {
    throw toQWError(err, "location", fallback);
  }
};

const cachedWeather = <T>(
  dataset: "current" | "hourly" | "daily",
  path: string,
  loc: LocationRecord,
  map: (res: QWRes) => T
): Promise<T> =>
  withSwr(dataset, locQuery(loc), async () => {
    const msg = `QWeather ${dataset} request failed.`;
    try {
      return map(
        await fetchQW<QWRes>(
          `${appEnv.qweather.weatherBaseUrl}${path}`,
          { location: locQuery(loc) },
          dataset,
          msg
        )
      );
    } catch (err) {
      throw toQWError(err, dataset, msg);
    }
  });

export const searchLocations = (
  keyword: string,
  options: { signal?: AbortSignal } = {}
): Promise<LocationRecord[]> => {
  const q = keyword.trim();
  return q
    ? geoLookup(
        { location: q, range: "cn", number: 10 },
        "QWeather location search failed.",
        options.signal
      )
    : Promise.resolve([]);
};

export const lookupLocationByCoordinates = async (
  lon: number | string,
  lat: number | string
): Promise<LocationRecord | null> =>
  (await geoLookup({ location: `${lon},${lat}` }, "QWeather coordinate lookup failed."))[0] ?? null;

export const resolveLocation = (q: {
  id?: string;
  city?: string;
  province?: string;
}): Promise<LocationRecord | null> =>
  withSwr("resolved-location", `${q.id ?? ""}|${q.city ?? ""}|${q.province ?? ""}`, async () => {
    if (q.id) {
      try {
        const exact = (await searchLocations(q.id)).find((x) => x.id === q.id);
        if (exact) return exact;
      } catch (err) {
        if (!q.city) throw err;
      }
    }
    if (!q.city) return null;
    const list = await searchLocations(q.province ? `${q.city} ${q.province}` : q.city);
    return (
      list.find((x) => x.name === q.city && (!q.province || x.province === q.province)) ??
      list[0] ??
      null
    );
  });

export const getCurrentWeather = (loc: LocationRecord): Promise<CurrentConditions | null> =>
  cachedWeather("current", "/v7/weather/now", loc, (r) => normalizeCurrent(r.now));

export const getHourlyForecast = (loc: LocationRecord): Promise<HourlyForecastPoint[]> =>
  cachedWeather("hourly", "/v7/weather/24h", loc, (r) => normalizeHourly(r.hourly).slice(0, 24));

export const getDailyForecast = (loc: LocationRecord): Promise<DailyForecastPoint[]> =>
  cachedWeather("daily", "/v7/weather/7d", loc, (r) => normalizeDaily(r.daily));

const setAqiCap = (next: "available" | "unauthorized") => {
  aqiCap = next;
  writeSession(AQI_CAP_KEY, next);
};

export const getAirQuality = (loc: LocationRecord): Promise<AirQualityState> =>
  withSwr("air-quality", locQuery(loc), async () => {
    const saved = readSession(AQI_CAP_KEY);
    if (saved === "available" || saved === "unauthorized") aqiCap = saved;
    if (aqiCap === "unauthorized") {
      return {
        status: "unavailable",
        data: null,
        reason: "Air quality unavailable. / 当前和风天气权限暂不包含空气质量数据。",
      };
    }
    try {
      const res = await fetchQW<QWRes>(
        `${appEnv.qweather.weatherBaseUrl}/v7/air/now`,
        { location: locQuery(loc) },
        "air-quality",
        "QWeather air quality request failed."
      );
      setAqiCap("available");
      return { status: "available", data: normalizeAirQuality(res.now) };
    } catch (err) {
      if (isAuthErr(err)) {
        setAqiCap("unauthorized");
        return {
          status: "unavailable",
          data: null,
          reason: "Air quality unavailable for this plan. / 当前和风天气套餐暂不支持空气质量。",
        };
      }
      const invalid = err instanceof QWeatherAdapterError && err.code === "invalid-payload";
      return {
        status: "unavailable",
        data: null,
        reason: invalid
          ? err.message
          : "Air quality data is temporarily unavailable. / 空气质量数据暂时不可用。",
      };
    }
  });

export const getHistoricalTrends = (
  loc: LocationRecord,
  options: { days?: number; endDate?: Date } = {}
): Promise<HistoricalTrendState> => {
  const n = Math.min(Math.max(options.days ?? 5, 1), 10);
  const end = options.endDate ?? new Date();
  const base = Date.UTC(end.getUTCFullYear(), end.getUTCMonth(), end.getUTCDate());
  const dates = Array.from({ length: n }, (_, i) => utcDateKey(new Date(base - (n - i) * DAY_MS)));

  return withSwr("historical-trends", `${locQuery(loc)}|${dates.join(",")}`, async () => {
    try {
      const list = await Promise.all(
        dates.map((date) =>
          fetchQW<QWRes>(
            `${appEnv.qweather.weatherBaseUrl}/v7/historical/weather`,
            { location: locQuery(loc), date },
            "historical-trends",
            "QWeather historical weather request failed."
          )
        )
      );
      return {
        status: "available",
        data: list.map((res, idx) => {
          const daily = Array.isArray(res.weatherDaily) ? res.weatherDaily[0] : res.weatherDaily;
          return normalizeHistoricalTrendPoint(
            daily?.fxDate?.trim() || dates[idx] || utcDateKey(new Date()),
            daily,
            Array.isArray(res.weatherHourly) ? res.weatherHourly : []
          );
        }),
      };
    } catch (err) {
      if (err instanceof QWeatherAdapterError && err.code === "invalid-payload") throw err;
      return {
        status: "unavailable",
        data: null,
        reason:
          isHttpError(err) || err instanceof QWeatherAdapterError
            ? err.message
            : "Historical trend data is temporarily unavailable. / 历史趋势数据暂时不可用。",
      };
    }
  });
};

export const getCityWeatherBundle = async (loc: LocationRecord): Promise<CityWeatherBundle> => {
  const [current, hourly, daily, airQuality] = await Promise.all([
    getCurrentWeather(loc),
    getHourlyForecast(loc),
    getDailyForecast(loc),
    getAirQuality(loc),
  ]);
  return { location: loc, current, hourly, daily, airQuality };
};

export const getSavedCityWeatherSummary = async (
  loc: LocationRecord
): Promise<SavedCityWeatherSummary | null> => {
  const [current, daily] = await Promise.all([
    getCurrentWeather(loc),
    getDailyForecast(loc).catch(() => [] as DailyForecastPoint[]),
  ]);
  if (!current) return null;
  return {
    temperature: current.temperature,
    text: current.text,
    textBilingual: current.textBilingual,
    icon: current.icon,
    humidity: current.humidity,
    windScale: current.windScale,
    windSpeed: current.windSpeed,
    precipitation: daily[0]?.precip ?? "--",
    province: loc.province,
  };
};
