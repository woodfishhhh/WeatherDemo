import { computed, onBeforeUnmount, onMounted, shallowRef, watch } from "vue";
import { storeToRefs } from "pinia";
import { useRouter } from "vue-router";
import {
  buildHighestRiskSavedCity,
  buildHomeComparePreset,
} from "@/features/home/utils/homeWorkspaceIntelligence";
import type { SavedCity } from "@/features/locations/services/persistence";
import type { LocationRecord } from "@/features/weather/types";
import { useLocationsStore } from "@/features/locations/stores/locations";
import { useWeatherDisplayPreferences } from "@/features/settings/composables/useWeatherDisplayPreferences";
import { useWorkspaceStore } from "@/features/workspace/stores/workspace";
import { useWeatherStore } from "@/features/weather/stores/weather";

export const useHomeLocationSearch = () => {
  const router = useRouter();
  const locationsStore = useLocationsStore();
  const weatherStore = useWeatherStore();
  const workspaceStore = useWorkspaceStore();
  const { formatTemperature, formatWind } = useWeatherDisplayPreferences();
  const {
    currentLocation,
    currentLocationError,
    currentLocationStatus,
    savedCities,
    searchError,
    searchResults,
    searchStatus,
  } = storeToRefs(locationsStore);
  const { compareLocationIds, recentLocationIds } = storeToRefs(workspaceStore);

  const searchQuery = shallowRef("");
  const showTips = shallowRef(false);
  let debounceTimer: ReturnType<typeof setTimeout> | null = null;
  let blurTimer: ReturnType<typeof setTimeout> | null = null;
  let activeSearchController: AbortController | null = null;
  let reqId = 0;

  const findById = (id: string) => savedCities.value.find((c) => (c.locationId || c.id) === id);
  const mapIds = (ids: string[], max: number) =>
    ids
      .map(findById)
      .filter((c): c is SavedCity => Boolean(c))
      .slice(0, max);

  const recentLocations = computed(() => mapIds(recentLocationIds.value, 4));
  const persistedCompare = computed(() => mapIds(compareLocationIds.value, 4));
  const comparePreview = computed(() =>
    (persistedCompare.value.length ? persistedCompare.value : savedCities.value).slice(0, 2)
  );
  const compareQuery = computed(
    () =>
      (persistedCompare.value.length ? persistedCompare.value : savedCities.value.slice(0, 2))
        .map((c) => c.locationId || c.id)
        .join(",") || undefined
  );

  const comparePreset = computed(() => buildHomeComparePreset(persistedCompare.value));
  const savedCityIntelligence = computed(() =>
    buildHighestRiskSavedCity(
      savedCities.value.map((city) => ({ city, summary: weatherStore.getSavedCitySummary(city) }))
    )
  );

  const pushCity = (
    params: { province: string; city: string },
    query: { id?: string; qid?: string; lat?: string; lon?: string; group: "all" | "recent" }
  ) => router.push({ name: "cityview", params, query: { ...query, compare: compareQuery.value } });

  const openLocation = (loc: LocationRecord, group: "all" | "recent" = "recent") => {
    workspaceStore.rememberRecentLocation(loc.id);
    void pushCity(
      { province: loc.province || loc.name, city: loc.name },
      { id: findById(loc.id)?.id, qid: loc.id, lat: loc.latitude, lon: loc.longitude, group }
    );
  };

  const openSavedCity = (city: SavedCity, group: "all" | "recent" = "all") => {
    const qid = city.locationId || city.id;
    workspaceStore.rememberRecentLocation(qid);
    void pushCity(
      { province: city.province, city: city.city },
      { id: city.id, qid, lat: city.latitude, lon: city.longitude, group }
    );
  };

  const selectTip = (loc: LocationRecord) => {
    openLocation(loc);
    searchQuery.value = loc.name;
    showTips.value = false;
  };

  onMounted(() => {
    workspaceStore.hydrate();
    void locationsStore.loadSavedCities();
  });
  watch(savedCities, (cities) => void weatherStore.hydrateSavedCitySummaries(cities), {
    immediate: true,
  });

  watch(searchQuery, (value) => {
    if (debounceTimer) clearTimeout(debounceTimer);
    activeSearchController?.abort();
    activeSearchController = null;
    const kw = value.trim();
    if (!kw) {
      reqId += 1;
      locationsStore.clearSearch();
      showTips.value = false;
      return;
    }
    debounceTimer = setTimeout(async () => {
      const id = ++reqId;
      const ctrl = new AbortController();
      activeSearchController = ctrl;
      const res = await locationsStore.searchByKeyword(kw, { signal: ctrl.signal });
      if (!ctrl.signal.aborted && id === reqId) showTips.value = res.length > 0;
    }, 400);
  });

  onBeforeUnmount(() => {
    if (debounceTimer) clearTimeout(debounceTimer);
    if (blurTimer) clearTimeout(blurTimer);
    activeSearchController?.abort();
  });

  const isSearching = computed(() => searchStatus.value === "loading");
  return {
    comparePreset,
    comparePreview,
    currentLocation,
    errorMessage: searchError,
    formatTemperature,
    formatWind,
    isLoading: isSearching,
    isLocating: computed(() => currentLocationStatus.value === "loading"),
    isSearching,
    locationErrorMessage: currentLocationError,
    onInputBlur: () => {
      blurTimer = setTimeout(() => (showTips.value = false), 120);
    },
    onInputFocus: () => {
      if (blurTimer) clearTimeout(blurTimer);
      blurTimer = null;
      if (searchResults.value.length) showTips.value = true;
    },
    openComparePreset: () =>
      comparePreset.value
        ? router.push({
            name: "workspace",
            query: { group: "all", compare: comparePreset.value.compareQuery },
          })
        : Promise.resolve(),
    openCompareCity: (c: SavedCity) => openSavedCity(c, "all"),
    openCurrentLocation: () =>
      currentLocation.value && openLocation(currentLocation.value.location, "recent"),
    openRecentCity: (c: SavedCity) => openSavedCity(c, "recent"),
    openSavedCity,
    openWorkspace: (group: "all" | "recent" = "all") =>
      router.push({ name: "workspace", query: { group, compare: compareQuery.value } }),
    recentLocations,
    requestCurrentLocation: locationsStore.requestCurrentLocation,
    searchQuery,
    searchResults,
    savedCityIntelligence,
    savedCities,
    selectTip,
    selectFirstTip: () => {
      if (searchResults.value[0]) selectTip(searchResults.value[0]);
    },
    showTips,
    workspaceShortcutSummary: computed(() => ({
      savedCount: savedCities.value.length,
      recentCount: recentLocations.value.length,
      compareCount: comparePreview.value.length,
    })),
  };
};
