import { shallowRef } from "vue";
import { defineStore } from "pinia";
import { isRequestCanceled } from "@/lib/http/client";
import type { LocationRecord, SavedCityWeatherSummary } from "@/features/weather/types";
import {
  getSavedCityWeatherSummary,
  lookupLocationByCoordinates,
  searchLocations,
} from "@/features/weather/services/qweather";
import {
  getSavedCitiesSnapshot,
  loadSavedCitiesWithSync,
  saveSavedCities,
  type SavedCitiesSyncStatus,
  type SavedCity,
} from "@/features/locations/services/persistence";
import {
  areEquivalentInBatch,
  matchesSavedCityLocation,
} from "@/features/locations/utils/locationKeys";

export type CurrentLocationWeather = {
  location: LocationRecord;
  weather: SavedCityWeatherSummary;
};
type Status = "idle" | "loading" | "ready" | "error";

export const useLocationsStore = defineStore("locations", () => {
  const savedCities = shallowRef<SavedCity[]>(getSavedCitiesSnapshot());
  const hasLoadedSavedCities = shallowRef(savedCities.value.length > 0);
  const syncStatus = shallowRef<"idle" | "syncing" | SavedCitiesSyncStatus>("idle");
  const syncErrorReason = shallowRef("");
  const searchResults = shallowRef<LocationRecord[]>([]);
  const searchStatus = shallowRef<Status>("idle");
  const searchError = shallowRef("");
  const currentLocation = shallowRef<CurrentLocationWeather | null>(null);
  const currentLocationStatus = shallowRef<Status>("idle");
  const currentLocationError = shallowRef("");
  let mutationVersion = 0;

  const loadSavedCities = async (force = false): Promise<SavedCity[]> => {
    if (hasLoadedSavedCities.value && !force) return savedCities.value;
    syncStatus.value = "syncing";
    syncErrorReason.value = "";
    const version = mutationVersion;
    const apply = (next: SavedCity[]) => {
      if (mutationVersion !== version) return false;
      savedCities.value = next;
      hasLoadedSavedCities.value = true;
      return true;
    };
    const res = await loadSavedCitiesWithSync({ onCloudUpdate: apply });
    if (!apply(res.cities)) return savedCities.value;
    syncStatus.value = res.syncStatus;
    syncErrorReason.value = res.reason ?? "";
    return res.cities;
  };

  const persistSavedCities = async (cities: SavedCity[]): Promise<SavedCity[]> => {
    const version = ++mutationVersion;
    syncErrorReason.value = "";
    savedCities.value = cities;
    hasLoadedSavedCities.value = true;
    const res = await saveSavedCities(cities);
    if (mutationVersion !== version) return savedCities.value;
    savedCities.value = res.cities;
    hasLoadedSavedCities.value = true;
    syncStatus.value = res.syncStatus;
    syncErrorReason.value = res.reason ?? "";
    return res.cities;
  };

  const clearSearch = () => {
    searchResults.value = [];
    searchError.value = "";
    searchStatus.value = "idle";
  };

  const searchByKeyword = async (keyword: string, options: { signal?: AbortSignal } = {}) => {
    const q = keyword.trim();
    if (!q) {
      clearSearch();
      return [];
    }
    searchStatus.value = "loading";
    searchError.value = "";
    try {
      const lower = q.toLowerCase();
      searchResults.value = (await searchLocations(q, options))
        .filter((l) => l.name.toLowerCase().includes(lower))
        .sort(
          (a, b) =>
            Number(b.name.toLowerCase().startsWith(lower)) -
            Number(a.name.toLowerCase().startsWith(lower))
        );
      searchStatus.value = "ready";
      return searchResults.value;
    } catch (err) {
      if (isRequestCanceled(err)) return searchResults.value;
      searchResults.value = [];
      searchError.value = err instanceof Error ? err.message : "Search failed / 搜索失败";
      searchStatus.value = "error";
      return [];
    }
  };

  const failLoc = (msg: string) => {
    currentLocation.value = null;
    currentLocationStatus.value = "error";
    currentLocationError.value = msg;
    return null;
  };

  const requestCurrentLocation = async (): Promise<CurrentLocationWeather | null> => {
    if (typeof navigator === "undefined" || !navigator.geolocation) {
      return failLoc("Geolocation is not supported in this browser. / 当前浏览器不支持定位。");
    }
    currentLocationStatus.value = "loading";
    currentLocationError.value = "";
    try {
      const pos = await new Promise<GeolocationPosition>((res, rej) =>
        navigator.geolocation.getCurrentPosition(res, rej, {
          enableHighAccuracy: true,
          timeout: 12000,
          maximumAge: 300000,
        })
      );
      const location = await lookupLocationByCoordinates(pos.coords.longitude, pos.coords.latitude);
      if (!location) {
        return failLoc(
          "Unable to match your coordinates to a QWeather city. / 无法将坐标匹配到和风天气城市。"
        );
      }
      const weather = await getSavedCityWeatherSummary(location);
      if (!weather) {
        return failLoc(
          "Current location resolved, but weather data is unavailable right now. / 已解析当前位置，但暂时无法获取天气。"
        );
      }
      currentLocation.value = { location, weather };
      currentLocationStatus.value = "ready";
      return currentLocation.value;
    } catch (err) {
      if (err instanceof GeolocationPositionError) {
        const msgs: Record<number, string> = {
          [err.PERMISSION_DENIED]: "Location permission was denied. / 定位权限已被拒绝。",
          [err.POSITION_UNAVAILABLE]: "Your location could not be determined. / 无法确定当前位置。",
          [err.TIMEOUT]: "Location request timed out. / 定位请求超时。",
        };
        return failLoc(msgs[err.code] ?? "Location request failed. / 定位请求失败。");
      }
      return failLoc(
        err instanceof Error ? err.message : "Location request failed. / 定位请求失败。"
      );
    }
  };

  return {
    savedCities,
    hasLoadedSavedCities,
    syncStatus,
    syncErrorReason,
    searchResults,
    searchStatus,
    searchError,
    currentLocation,
    currentLocationStatus,
    currentLocationError,
    loadSavedCities,
    persistSavedCities,
    removeSavedCityById: (id: string) =>
      persistSavedCities(savedCities.value.filter((c) => c.id !== id)),
    toggleSavedCity: (city: SavedCity) => {
      const batch = [...savedCities.value, city];
      const remaining = savedCities.value.filter(
        (_, i) => !areEquivalentInBatch(batch, i, savedCities.value.length)
      );
      return persistSavedCities(
        remaining.length < savedCities.value.length ? remaining : [...savedCities.value, city]
      );
    },
    isLocationSaved: (loc: LocationRecord | null) =>
      Boolean(loc && savedCities.value.some((c) => matchesSavedCityLocation(c, loc))),
    searchByKeyword,
    clearSearch,
    requestCurrentLocation,
  };
});
