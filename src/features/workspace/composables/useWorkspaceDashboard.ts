import { computed, shallowRef, watch } from "vue";
import { storeToRefs } from "pinia";
import { useRoute, useRouter } from "vue-router";
import type { SavedCity } from "@/features/locations/services/persistence";
import { useLocationsStore } from "@/features/locations/stores/locations";
import { toSavedCityRecord } from "@/features/locations/utils/locationKeys";
import { useSystemReducedMotionPreference } from "@/features/settings/composables/useSystemReducedMotionPreference";
import {
  resolveReducedMotionPreference,
  useWeatherDisplayPreferences,
} from "@/features/settings/composables/useWeatherDisplayPreferences";
import { useSettingsStore } from "@/features/settings/stores/settings";
import {
  useWorkspaceStore,
  WORKSPACE_STORAGE_KEY,
  type WorkspaceGroup,
} from "@/features/workspace/stores/workspace";
import {
  getHistoricalTrends,
  getHourlyForecast,
  resolveLocation,
} from "@/features/weather/services/qweather";
import { useWeatherStore } from "@/features/weather/stores/weather";
import type { HourlyForecastPoint } from "@/features/weather/types";
import {
  getSavedCityLocationId,
  resolveSavedCityLocation,
} from "@/features/weather/utils/savedCityLocation";
import {
  buildCompareDeltas,
  buildCompareMetrics,
  buildCompareTrendInsights,
  buildTravelAttireBrief,
  type CompareTrendPanelState,
  type WorkspaceCompareRecord,
} from "@/features/workspace/utils/compareInsights";
import {
  decodeCitiesQuery,
  encodeCitiesQuery,
  resolveWorkspaceCitiesQuery,
} from "@/features/workspace/utils/shareableWorkspaceUrl";

const GROUP_COPY: Record<WorkspaceGroup, { title: string; description: string }> = {
  all: {
    title: "All saved cities / 全部收藏城市",
    description: "Grouped cards, live 24h overlay comparison, and shareable URL context.",
  },
  favorites: {
    title: "Favorited monitoring lane / 关注城市",
    description: "Pinned cities stay in a quieter lane so key places remain visible.",
  },
  recent: {
    title: "Recently reopened cities / 最近查看",
    description: "Recent city entries pulled forward from your latest visits.",
  },
};

const LOADING_TREND: CompareTrendPanelState = {
  status: "loading",
  data: null,
  reason: "Loading workspace trend data. / 正在加载工作台趋势数据。",
};

const shouldUseDefaultCompare = (hasCompare: boolean, hasQuery: boolean) => {
  if (hasCompare || hasQuery) return false;
  if (typeof window === "undefined") return true;
  try {
    return !window.localStorage.getItem(WORKSPACE_STORAGE_KEY);
  } catch {
    return true;
  }
};

export const useWorkspaceDashboard = () => {
  const route = useRoute();
  const router = useRouter();
  const locationsStore = useLocationsStore();
  const settingsStore = useSettingsStore();
  const weatherStore = useWeatherStore();
  const workspaceStore = useWorkspaceStore();
  const systemReducedMotion = useSystemReducedMotionPreference();
  const { formatTemperature, formatWind, temperatureUnit } = useWeatherDisplayPreferences();

  workspaceStore.hydrate();

  const { savedCities, syncErrorReason, syncStatus } = storeToRefs(locationsStore);
  const { reducedMotion, workspaceDefaultGroup } = storeToRefs(settingsStore);
  const { compareLocationIds, favoriteLocationIds, recentLocationIds, selectedGroup } =
    storeToRefs(workspaceStore);

  const trendStates = shallowRef<Record<string, CompareTrendPanelState>>({});
  const hourlyByLocation = shallowRef<Record<string, HourlyForecastPoint[]>>({});
  const sharedUrlCities = shallowRef<SavedCity[]>([]);
  const pendingSharedIds = shallowRef<string[]>([]);
  const shareCopied = shallowRef(false);
  const shouldBackfillCompare = shallowRef(
    shouldUseDefaultCompare(
      compareLocationIds.value.length > 0,
      resolveWorkspaceCitiesQuery(route.query as Record<string, unknown>).length > 0
    )
  );
  let trendReqId = 0;
  let sharedHydrationReqId = 0;

  const prefersReducedMotion = computed(() =>
    resolveReducedMotionPreference({
      reducedMotion: reducedMotion.value,
      systemPrefersReducedMotion: systemReducedMotion.value,
    })
  );

  const cityMap = computed(() => {
    const m = new Map<string, SavedCity>();
    for (const c of [...savedCities.value, ...sharedUrlCities.value]) {
      const id = getSavedCityLocationId(c);
      if (!m.has(id)) m.set(id, c);
    }
    return m;
  });
  const resolveByIds = (ids: string[]) =>
    ids.map((id) => cityMap.value.get(id)).filter((c): c is SavedCity => Boolean(c));
  const savedSet = computed(() => new Set(savedCities.value.map(getSavedCityLocationId)));

  const groupedCities = computed<Record<WorkspaceGroup, SavedCity[]>>(() => ({
    all: savedCities.value,
    favorites: resolveByIds(favoriteLocationIds.value).filter((c) =>
      savedSet.value.has(getSavedCityLocationId(c))
    ),
    recent: resolveByIds(recentLocationIds.value).filter((c) =>
      savedSet.value.has(getSavedCityLocationId(c))
    ),
  }));

  const visibleCityRecords = computed(() =>
    groupedCities.value[selectedGroup.value].map((city) => {
      const locationId = getSavedCityLocationId(city);
      return {
        city,
        locationId,
        summary: weatherStore.getSavedCitySummary(city),
        isFavorite: workspaceStore.isFavoriteLocation(locationId),
        isCompared: workspaceStore.isCompareLocation(locationId),
        isRecent: recentLocationIds.value.includes(locationId),
      };
    })
  );

  const compareRecords = computed<WorkspaceCompareRecord[]>(() =>
    resolveByIds(compareLocationIds.value).map((city) => {
      const locationId = getSavedCityLocationId(city);
      return {
        city,
        locationId,
        summary: weatherStore.getSavedCitySummary(city),
        hourly: hourlyByLocation.value[locationId] ?? [],
        trendState: trendStates.value[locationId] ?? LOADING_TREND,
      };
    })
  );

  const compareTrendCities = computed(() =>
    resolveByIds(compareLocationIds.value)
      .slice(0, 2)
      .map((city) => ({ city, locationId: getSavedCityLocationId(city) }))
  );

  const groupCounts = computed(() => ({
    all: groupedCities.value.all.length,
    favorites: groupedCities.value.favorites.length,
    recent: groupedCities.value.recent.length,
  }));

  const workspaceSummary = computed(() => ({
    savedCount: savedCities.value.length,
    favoriteCount: groupCounts.value.favorites,
    recentCount: groupCounts.value.recent,
    compareCount: compareRecords.value.length,
  }));

  const compareQueryValue = computed(() => encodeCitiesQuery(compareLocationIds.value));
  const comparePreset = computed(() =>
    !compareRecords.value.length || !compareQueryValue.value
      ? null
      : {
          label: compareRecords.value.map((r) => r.city.city).join(" · "),
          description:
            "Synced bidirectionally with ?cities= and ?compare= so sharing restores this view.",
          cityNames: compareRecords.value.map((r) => r.city.city),
          compareQuery: compareQueryValue.value,
        }
  );

  const syncRouteQuery = async () => {
    const nextGroup = selectedGroup.value;
    const nextCompare = compareQueryValue.value || undefined;
    if (
      route.query.group === nextGroup &&
      route.query.compare === nextCompare &&
      route.query.cities === nextCompare
    ) {
      return;
    }
    await router.replace({
      query: { ...route.query, group: nextGroup, compare: nextCompare, cities: nextCompare },
    });
  };

  const hydrateUnknownSharedCities = async (ids: string[]) => {
    const missing = ids.filter((id) => !cityMap.value.has(id));
    if (!missing.length) return;
    const reqId = ++sharedHydrationReqId;
    pendingSharedIds.value = Array.from(new Set([...pendingSharedIds.value, ...missing]));
    try {
      const resolved = await Promise.all(
        missing.map(async (rawId) => {
          try {
            const loc = await resolveLocation(
              /^\d+$/.test(rawId) ? { id: rawId } : { id: rawId, city: rawId }
            );
            return loc ? { rawId, city: toSavedCityRecord(loc) } : null;
          } catch {
            return null;
          }
        })
      );
      if (reqId !== sharedHydrationReqId) return;
      const valid = resolved.filter((x): x is { rawId: string; city: SavedCity } => x !== null);
      if (valid.length) {
        const existingIds = new Set(sharedUrlCities.value.map(getSavedCityLocationId));
        const additions = valid
          .map((v) => v.city)
          .filter((c) => !existingIds.has(getSavedCityLocationId(c)));
        if (additions.length) {
          sharedUrlCities.value = [...sharedUrlCities.value, ...additions];
        }
        const aliasMap = new Map(valid.map((v) => [v.rawId, getSavedCityLocationId(v.city)]));
        const remapped = compareLocationIds.value.map((id) => aliasMap.get(id) ?? id);
        if (remapped.some((id, idx) => id !== compareLocationIds.value[idx])) {
          workspaceStore.syncCompareLocations(remapped);
        }
      }
    } finally {
      if (reqId === sharedHydrationReqId) {
        pendingSharedIds.value = [];
        const combined = [...savedCities.value, ...sharedUrlCities.value];
        if (combined.length) {
          workspaceStore.pruneLocationIds(combined.map(getSavedCityLocationId));
          void weatherStore.hydrateSavedCitySummaries(combined);
        } else {
          workspaceStore.pruneLocationIds([]);
        }
        void syncRouteQuery();
      }
    }
  };

  const backfillCompareSelection = async () => {
    if (
      !shouldBackfillCompare.value ||
      compareLocationIds.value.length ||
      !savedCities.value.length
    ) {
      return;
    }
    workspaceStore.syncCompareLocations(savedCities.value.slice(0, 2).map(getSavedCityLocationId));
    shouldBackfillCompare.value = false;
    await syncRouteQuery();
  };

  const selectGroup = async (group: WorkspaceGroup) => {
    workspaceStore.setSelectedGroup(group);
    await syncRouteQuery();
  };

  const toggleCompareForCity = async (locationId: string) => {
    workspaceStore.toggleCompareLocation(locationId);
    shouldBackfillCompare.value = false;
    await syncRouteQuery();
  };

  const shareCompareUrl = async (): Promise<string> => {
    const q = compareQueryValue.value;
    const base =
      typeof window !== "undefined"
        ? `${window.location.origin}${window.location.pathname}`
        : "/workspace";
    const url = q ? `${base}?cities=${encodeURIComponent(q)}` : base;
    if (typeof navigator !== "undefined")
      await navigator.clipboard?.writeText(url).catch(() => undefined);
    shareCopied.value = true;
    setTimeout(() => (shareCopied.value = false), 1800);
    return url;
  };

  const openCity = async (city: SavedCity) => {
    const locationId = getSavedCityLocationId(city);
    workspaceStore.rememberRecentLocation(locationId);
    await router.push({
      name: "cityview",
      params: { province: city.province, city: city.city },
      query: {
        id: city.id,
        qid: locationId,
        lat: city.latitude,
        lon: city.longitude,
        group: selectedGroup.value,
        compare: compareQueryValue.value || undefined,
      },
    });
  };

  watch(
    () => [route.query.group, route.query.cities, route.query.compare, workspaceDefaultGroup.value],
    ([, nextCities, nextCompare], prev) => {
      workspaceStore.setSelectedGroup(
        typeof route.query.group === "string" ? route.query.group : workspaceDefaultGroup.value
      );
      const compareChanged =
        prev !== undefined && nextCompare !== prev[2] && nextCities === prev[1];
      const explicitCities = decodeCitiesQuery(route.query.cities);
      const queryIds = compareChanged
        ? resolveWorkspaceCitiesQuery({ compare: nextCompare })
        : resolveWorkspaceCitiesQuery(route.query as Record<string, unknown>);
      if (queryIds.length) {
        workspaceStore.syncCompareLocations(queryIds);
        shouldBackfillCompare.value = false;
        if (!compareChanged && explicitCities.length > 0) {
          const missing = queryIds.filter((id) => !cityMap.value.has(id));
          if (missing.length > 0) {
            pendingSharedIds.value = Array.from(new Set([...pendingSharedIds.value, ...missing]));
            void hydrateUnknownSharedCities(queryIds);
          }
        }
      } else {
        shouldBackfillCompare.value = shouldUseDefaultCompare(
          compareLocationIds.value.length > 0,
          false
        );
      }
      void syncRouteQuery();
    },
    { immediate: true }
  );

  watch(
    [savedCities, sharedUrlCities],
    ([cities, shared]) => {
      const combined = [...cities, ...shared];
      const validIds = [...combined.map(getSavedCityLocationId), ...pendingSharedIds.value];
      if (validIds.length) {
        workspaceStore.pruneLocationIds(validIds);
      }
      if (combined.length) {
        void weatherStore.hydrateSavedCitySummaries(combined);
      }
      void backfillCompareSelection();
      void syncRouteQuery();
    },
    { immediate: true }
  );

  watch(
    () => compareTrendCities.value.map((r) => r.locationId).join(","),
    async () => {
      const records = compareTrendCities.value;
      const reqId = ++trendReqId;
      trendStates.value = Object.fromEntries(
        records.map((r) => [r.locationId, trendStates.value[r.locationId] ?? LOADING_TREND])
      );
      if (!records.length) return;
      const results = await Promise.all(
        records.map(async (r): Promise<[string, CompareTrendPanelState]> => {
          try {
            const loc = await resolveSavedCityLocation(r.city);
            if (!loc) {
              return [
                r.locationId,
                { status: "unavailable", data: null, reason: "City unavailable for trends." },
              ];
            }
            void getHourlyForecast(loc)
              .then((pts) => {
                if (reqId === trendReqId) {
                  hourlyByLocation.value = { ...hourlyByLocation.value, [r.locationId]: pts };
                }
              })
              .catch(() => undefined);
            return [r.locationId, await getHistoricalTrends(loc, { days: 5 })];
          } catch (err) {
            return [
              r.locationId,
              {
                status: "unavailable",
                data: null,
                reason: err instanceof Error ? err.message : "Historical trends unavailable.",
              },
            ];
          }
        })
      );
      if (reqId === trendReqId) trendStates.value = Object.fromEntries(results);
    },
    { immediate: true }
  );

  void locationsStore.loadSavedCities();

  return {
    activeGroupCopy: computed(() => GROUP_COPY[selectedGroup.value]),
    compareMetrics: computed(() =>
      buildCompareMetrics(compareRecords.value, formatTemperature, formatWind)
    ),
    compareDeltas: computed(() => buildCompareDeltas(compareRecords.value, temperatureUnit.value)),
    comparePreset,
    compareRecords,
    compareTrendInsights: computed(() =>
      buildCompareTrendInsights(compareRecords.value, temperatureUnit.value)
    ),
    groupCounts,
    openCity,
    prefersReducedMotion,
    removeCity: (id: string) => locationsStore.removeSavedCityById(id),
    selectGroup,
    selectedGroup,
    shareCompareUrl,
    shareCopied,
    syncErrorReason,
    syncStatus,
    temperatureUnit,
    toggleCompareForCity,
    toggleFavoriteForCity: (id: string) => workspaceStore.toggleFavoriteLocation(id),
    travelAttireBrief: computed(() =>
      buildTravelAttireBrief(
        compareRecords.value[0],
        compareRecords.value[1],
        temperatureUnit.value
      )
    ),
    visibleCityRecords,
    workspaceSummary,
  };
};
