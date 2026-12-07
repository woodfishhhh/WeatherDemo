import { computed, onMounted, shallowRef, watch } from "vue";
import { storeToRefs } from "pinia";
import { useRoute, useRouter } from "vue-router";
import { buildComfortMetrics } from "@/features/air-quality/utils/comfortMetrics";
import { useLocationsStore } from "@/features/locations/stores/locations";
import { toSavedCityRecord } from "@/features/locations/utils/locationKeys";
import { useSystemReducedMotionPreference } from "@/features/settings/composables/useSystemReducedMotionPreference";
import {
  resolveReducedMotionPreference,
  useWeatherDisplayPreferences,
} from "@/features/settings/composables/useWeatherDisplayPreferences";
import { useSettingsStore } from "@/features/settings/stores/settings";
import { getHistoricalTrends } from "@/features/weather/services/qweather";
import { useWeatherStore } from "@/features/weather/stores/weather";
import type { HistoricalTrendState } from "@/features/weather/types";
import { buildCityWeatherIntelligence } from "@/features/weather/utils/weatherIntelligence";
import {
  buildSwissPostcardSvg,
  downloadPostcardPng,
  downloadPostcardSvg,
} from "@/features/weather/utils/swissPostcard";
import { useWorkspaceStore, type WorkspaceGroup } from "@/features/workspace/stores/workspace";
import {
  encodeCitiesQuery,
  resolveWorkspaceCitiesQuery,
} from "@/features/workspace/utils/shareableWorkspaceUrl";

const asGroup = (v: unknown): WorkspaceGroup =>
  v === "all" || v === "favorites" || v === "recent" ? v : "recent";

export const useCityWeatherView = () => {
  const route = useRoute();
  const router = useRouter();
  const locationsStore = useLocationsStore();
  const weatherStore = useWeatherStore();
  const workspaceStore = useWorkspaceStore();
  const systemReducedMotion = useSystemReducedMotionPreference();
  const {
    formatDateTime: fmtDT,
    formatTemperature,
    formatWind,
    temperatureUnit,
  } = useWeatherDisplayPreferences();

  workspaceStore.hydrate();

  const { savedCities } = storeToRefs(locationsStore);
  const { activeCityError, activeCityStatus, activeCityWeather, activeLocation } =
    storeToRefs(weatherStore);
  const { reducedMotion } = storeToRefs(useSettingsStore());
  const { compareLocationIds } = storeToRefs(workspaceStore);

  const historicalTrends = shallowRef<HistoricalTrendState>({
    status: "unavailable",
    data: null,
    reason: "Historical trends are not loaded yet.",
  });
  const showPostcardPreview = shallowRef(false);
  const exportNotice = shallowRef("");
  let noticeTimer: ReturnType<typeof setTimeout> | null = null;
  let reqId = 0;

  const loadWeather = async () => {
    const id = ++reqId;
    const bundle = await weatherStore.loadCityWeather({
      id: typeof route.query.qid === "string" ? route.query.qid : undefined,
      city: typeof route.params.city === "string" ? route.params.city : undefined,
      province: typeof route.params.province === "string" ? route.params.province : undefined,
    });
    if (id !== reqId) return;
    if (!bundle?.location.id) {
      historicalTrends.value = {
        status: "unavailable",
        data: null,
        reason: "Historical trends are unavailable for this city.",
      };
      return;
    }
    workspaceStore.rememberRecentLocation(bundle.location.id);
    try {
      const next = await getHistoricalTrends(bundle.location);
      if (id === reqId) historicalTrends.value = next;
    } catch (err) {
      if (id === reqId) {
        historicalTrends.value = {
          status: "unavailable",
          data: null,
          reason: err instanceof Error ? err.message : "Historical trends unavailable.",
        };
      }
    }
  };

  const toggleSaveCity = async () => {
    const loc = activeLocation.value;
    if (!loc) return;
    const next = await locationsStore.toggleSavedCity(
      toSavedCityRecord(loc, typeof route.query.id === "string" ? route.query.id : undefined)
    );
    const saved = next.find((c) => (c.locationId || c.id) === loc.id);
    void router.replace({
      query: { ...route.query, id: saved?.id, qid: loc.id, lat: loc.latitude, lon: loc.longitude },
    });
  };

  const isSaved = computed(() => locationsStore.isLocationSaved(activeLocation.value));
  const compareQuery = computed(() => {
    const q = resolveWorkspaceCitiesQuery(route.query as Record<string, unknown>);
    return encodeCitiesQuery(q.length ? q : compareLocationIds.value) || undefined;
  });

  const workspaceContinuation = computed(() =>
    !isSaved.value
      ? {
          label: "Save To Continue / 收藏后继续",
          description:
            "Save this city first and the workspace recent lane will reopen it. / 先收藏此城市，工作台最近分组才能继续承接。",
        }
      : {
          label: "Continue In Workspace / 在工作台继续",
          description: compareQuery.value
            ? "The active compare set travels with you into the workspace. / 当前对比集合会一并带到工作台。"
            : "This saved city opens inside the workspace recent lane. / 这座已收藏城市会在工作台最近分组中继续承接。",
        }
  );

  const postcardSvg = computed(() =>
    activeCityWeather.value
      ? buildSwissPostcardSvg(activeCityWeather.value, temperatureUnit.value)
      : ""
  );

  const setNotice = (message: string) => {
    exportNotice.value = message;
    if (noticeTimer) clearTimeout(noticeTimer);
    noticeTimer = setTimeout(() => {
      exportNotice.value = "";
      noticeTimer = null;
    }, 2500);
  };

  const exportPostcard = async (format: "svg" | "png") => {
    if (!activeCityWeather.value || !postcardSvg.value) return;
    const rawSlug = activeCityWeather.value.location.name
      .replace(/[^\p{L}\p{N}_-]+/gu, "-")
      .replace(/^-+|-+$/g, "");
    const slug = rawSlug || "city";
    try {
      if (format === "svg") downloadPostcardSvg(postcardSvg.value, `wthr-postcard-${slug}.svg`);
      else await downloadPostcardPng(postcardSvg.value, `wthr-postcard-${slug}.png`);
      setNotice(format === "svg" ? "SVG 已导出" : "PNG 已导出");
    } catch {
      setNotice("导出失败，请重试 / Export failed");
    }
  };

  const tz = () => activeCityWeather.value?.location.timezone ?? activeLocation.value?.timezone;
  onMounted(() => {
    window.scrollTo(0, 0);
    void locationsStore.loadSavedCities();
  });
  watch(
    () => [route.params.province, route.params.city, route.query.qid],
    () => void loadWeather(),
    {
      immediate: true,
    }
  );

  return {
    comfortMetrics: computed(() => buildComfortMetrics(activeCityWeather.value)),
    weatherIntelligence: computed(() => buildCityWeatherIntelligence(activeCityWeather.value)),
    route,
    savedCities,
    weatherData: activeCityWeather,
    historicalTrends,
    resolvedLocation: activeLocation,
    errorMessage: activeCityError,
    isLoading: computed(() => activeCityStatus.value === "loading"),
    isSaved,
    canOpenWorkspace: isSaved,
    prefersReducedMotion: computed(() =>
      resolveReducedMotionPreference({
        reducedMotion: reducedMotion.value,
        systemPrefersReducedMotion: systemReducedMotion.value,
      })
    ),
    postcardSvg,
    showPostcardPreview,
    exportNotice,
    exportPostcard,
    retryLoadWeather: () => void loadWeather(),
    formatTemperature,
    formatWind,
    toggleSaveCity,
    openWorkspace: () =>
      isSaved.value
        ? router.push({
            name: "workspace",
            query: { group: asGroup(route.query.group), compare: compareQuery.value },
          })
        : Promise.resolve(),
    workspaceContinuation,
    formatHour: (v: string) => fmtDT(v, { hour: "2-digit", minute: "2-digit" }, tz()),
    formatDay: (v: string) => fmtDT(v, { month: "long", day: "numeric", weekday: "short" }, tz()),
    formatDateTime: (v: string) =>
      fmtDT(v, { month: "numeric", day: "numeric", hour: "2-digit", minute: "2-digit" }, tz()),
  };
};
