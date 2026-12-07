import { shallowRef } from "vue";
import { defineStore } from "pinia";
import type {
  CityWeatherBundle,
  LocationRecord,
  SavedCityWeatherSummary,
} from "@/features/weather/types";
import {
  getCityWeatherBundle,
  getSavedCityWeatherSummary,
  resolveLocation,
} from "@/features/weather/services/qweather";
import type { SavedCity } from "@/features/locations/services/persistence";
import { getSavedCityKey } from "@/features/locations/utils/locationKeys";
import { resolveSavedCityLocation } from "@/features/weather/utils/savedCityLocation";

type SummaryResult = { key: string; summary: SavedCityWeatherSummary | null; cacheable: boolean };
const SUMMARY_TTL_MS = 600_000;

export const useWeatherStore = defineStore("weather", () => {
  const activeLocation = shallowRef<LocationRecord | null>(null);
  const activeCityWeather = shallowRef<CityWeatherBundle | null>(null);
  const activeCityStatus = shallowRef<"idle" | "loading" | "ready" | "error">("idle");
  const activeCityError = shallowRef("");
  const savedCitySummaries = shallowRef<Record<string, SavedCityWeatherSummary | null>>({});
  const fetchedAt = shallowRef<Record<string, number>>({});
  const pending = new Map<string, Promise<SummaryResult>>();
  let cityReqId = 0;
  let hydrationReqId = 0;

  const isFresh = (k: string) =>
    typeof fetchedAt.value[k] === "number" && Date.now() - fetchedAt.value[k]! < SUMMARY_TTL_MS;

  const loadCityWeather = async (query: { id?: string; city?: string; province?: string }) => {
    const id = ++cityReqId;
    activeCityStatus.value = "loading";
    activeCityError.value = "";
    try {
      const loc = await resolveLocation(query);
      if (id !== cityReqId) return activeCityWeather.value;
      activeLocation.value = loc;
      if (!loc) {
        activeCityWeather.value = null;
        activeCityStatus.value = "error";
        activeCityError.value =
          "Unable to resolve this location in QWeather. / 无法在和风天气中解析该城市。";
        return null;
      }
      const bundle = await getCityWeatherBundle(loc);
      if (id !== cityReqId) return activeCityWeather.value;
      activeCityWeather.value = bundle;
      activeCityStatus.value = "ready";
      return bundle;
    } catch (err) {
      if (id !== cityReqId) return activeCityWeather.value;
      activeCityWeather.value = null;
      activeCityStatus.value = "error";
      activeCityError.value =
        err instanceof Error ? err.message : "Failed to load weather data. / 加载天气失败。";
      return null;
    }
  };

  const loadSummary = (city: SavedCity): Promise<SummaryResult> => {
    const key = getSavedCityKey(city);
    const existing = pending.get(key);
    if (existing) return existing;
    const req = (async (): Promise<SummaryResult> => {
      try {
        const loc = await resolveSavedCityLocation(city);
        if (!loc) return { key, summary: null, cacheable: true };
        const summary = await getSavedCityWeatherSummary(loc);
        return { key, summary, cacheable: summary !== null };
      } catch {
        return { key, summary: null, cacheable: false };
      } finally {
        pending.delete(key);
      }
    })();
    pending.set(key, req);
    return req;
  };

  const hydrateSavedCitySummaries = async (
    cities: SavedCity[],
    options: { force?: boolean } = {}
  ) => {
    const id = ++hydrationReqId;
    if (!cities.length) {
      savedCitySummaries.value = {};
      fetchedAt.value = {};
      return savedCitySummaries.value;
    }
    const valid = new Set(cities.map(getSavedCityKey));
    const filterValid = <T>(rec: Record<string, T>) =>
      Object.fromEntries(Object.entries(rec).filter(([k]) => valid.has(k)));
    savedCitySummaries.value = filterValid(savedCitySummaries.value);
    fetchedAt.value = filterValid(fetchedAt.value);

    const stale = cities.filter((c) => {
      const k = getSavedCityKey(c);
      return options.force || !(k in savedCitySummaries.value) || !isFresh(k);
    });
    if (!stale.length) return savedCitySummaries.value;

    const entries = await Promise.all(stale.map(loadSummary));
    if (id !== hydrationReqId) return savedCitySummaries.value;

    const now = Date.now();
    const nextS = { ...savedCitySummaries.value };
    const nextF = { ...fetchedAt.value };
    for (const { key, summary, cacheable } of entries) {
      if (!valid.has(key)) continue;
      nextS[key] = summary;
      if (cacheable) nextF[key] = now;
      else delete nextF[key];
    }
    savedCitySummaries.value = nextS;
    fetchedAt.value = nextF;
    return savedCitySummaries.value;
  };

  return {
    activeLocation,
    activeCityWeather,
    activeCityStatus,
    activeCityError,
    savedCitySummaries,
    loadCityWeather,
    hydrateSavedCitySummaries,
    getSavedCitySummary: (c: SavedCity) => savedCitySummaries.value[getSavedCityKey(c)],
  };
});
