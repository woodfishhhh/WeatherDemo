<script setup lang="ts">
import SwissSvgChart from "@/components/charts/SwissSvgChart.vue";
import { buildSvgChartGeometry } from "@/components/charts/svgChartGeometry";
import { toSvgTrendSeries } from "@/components/charts/trendChartConfig";
import PlatformEmptyState from "@/components/platform/PlatformEmptyState.vue";
import PlatformErrorState from "@/components/platform/PlatformErrorState.vue";
import PlatformPanel from "@/components/platform/PlatformPanel.vue";
import PlatformPanelSkeleton from "@/components/platform/PlatformPanelSkeleton.vue";
import PlatformStatRow from "@/components/platform/PlatformStatRow.vue";
import DualCityHourlyChart from "@/features/workspace/components/DualCityHourlyChart.vue";
import type { SavedCity } from "@/features/locations/services/persistence";
import { useWeatherDisplayPreferences } from "@/features/settings/composables/useWeatherDisplayPreferences";
import type { TemperatureUnit } from "@/features/settings/stores/settings";
import type { HistoricalTrendPoint } from "@/features/weather/types";
import type {
  CompareItem,
  TravelAttireBrief,
  WorkspaceCompareRecord,
  WorkspaceTrendInsight,
} from "@/features/workspace/utils/compareInsights";

const props = defineProps<{
  deltas: CompareItem[];
  records: WorkspaceCompareRecord[];
  metrics: CompareItem[];
  preset: { label: string; description: string; cityNames: string[]; compareQuery: string } | null;
  reducedMotion: boolean;
  shareCopied?: boolean;
  temperatureUnit?: TemperatureUnit;
  travelBrief?: TravelAttireBrief | null;
  trendInsights: WorkspaceTrendInsight[];
}>();

const emit = defineEmits<{
  openCity: [city: SavedCity];
  shareUrl: [];
  toggleCompare: [locationId: string];
}>();

const { formatTemperature, formatWind } = useWeatherDisplayPreferences();
const findInsight = (id: string) => props.trendInsights.find((i) => i.locationId === id);
const miniGeo = (pts: HistoricalTrendPoint[]) => {
  const { labels, series } = toSvgTrendSeries(pts, [
    { key: "temperatureMax", label: "Max", color: "currentColor", dashed: false },
    { key: "temperatureMin", label: "Min", color: "currentColor", dashed: true },
  ]);
  return buildSvgChartGeometry(labels, series, {
    width: 320,
    height: 96,
    padding: { top: 8, right: 8, bottom: 8, left: 8 },
  });
};
</script>

<template>
  <PlatformPanel
    as="aside"
    data-testid="compare-panel"
    tone="elevated"
    class="overflow-hidden px-5 py-6 md:px-6 md:py-7"
  >
    <div class="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
      <div class="min-w-0">
        <p class="swiss-kicker">Compare Module / 快速对比</p>
        <h2 class="mt-2 break-words text-2xl md:text-3xl font-light tracking-tight">
          Cross-city 24h overlay &amp; signals.
        </h2>
      </div>
      <button
        v-if="props.records.length"
        type="button"
        data-testid="workspace-share-url-button"
        class="swiss-btn"
        @click="emit('shareUrl')"
      >
        {{ props.shareCopied ? "Copied / 已复制链接" : "Share URL / 分享对比" }}
      </button>
    </div>

    <div
      v-if="props.preset"
      data-testid="workspace-compare-preset"
      class="mt-6 rounded-[1.6rem] border border-brand-primary/10 bg-brand-accent/10 p-4"
    >
      <p class="swiss-kicker">Active Preset / 当前预设</p>
      <p class="mt-2 break-words text-2xl font-light tracking-tight">{{ props.preset.label }}</p>
      <p class="mt-1 text-xs leading-6 text-brand-muted/70">{{ props.preset.description }}</p>
      <div class="mt-3 flex flex-wrap gap-2">
        <span v-for="name in props.preset.cityNames" :key="name" class="swiss-chip">{{
          name
        }}</span>
      </div>
    </div>

    <div v-if="props.records.length" class="mt-6 space-y-4">
      <DualCityHourlyChart
        v-if="props.records[0] && props.records[1]"
        :primary="props.records[0]"
        :secondary="props.records[1]"
        :temperature-unit="props.temperatureUnit ?? 'celsius'"
        :travel-brief="props.travelBrief ?? null"
      />

      <PlatformPanel
        v-for="r in props.records"
        :key="r.locationId"
        tone="soft"
        shape="card"
        class="p-4"
      >
        <div class="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
          <div class="min-w-0">
            <p class="swiss-kicker truncate">{{ r.city.province }}</p>
            <p class="mt-1 break-words text-2xl font-light">{{ r.city.city }}</p>
            <p v-if="r.summary" class="mt-2 text-xs text-brand-muted/75">
              {{ r.summary.textBilingual.en }} / {{ r.summary.textBilingual.zh }} ·
              {{ r.summary.humidity }}% · {{ formatWind({ scale: r.summary.windScale }) }}
            </p>
            <p v-else class="mt-2 text-xs text-brand-muted/65">
              {{
                r.summary === null
                  ? "Summary unavailable / 概览不可用"
                  : "Summary loading... / 概览加载中..."
              }}
            </p>
          </div>
          <p class="text-[clamp(2.75rem,12vw,3.75rem)] font-light tracking-tighter">
            {{ r.summary ? formatTemperature(r.summary.temperature) : "--" }}
          </p>
        </div>
        <div class="mt-4 flex flex-wrap gap-2">
          <button type="button" class="swiss-btn" @click="emit('openCity', r.city)">
            OPEN 打开
          </button>
          <button
            type="button"
            class="swiss-btn-muted"
            @click="emit('toggleCompare', r.locationId)"
          >
            RELEASE 移出
          </button>
        </div>
      </PlatformPanel>

      <div class="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <div v-for="m in props.metrics" :key="m.id" data-testid="workspace-ranking-card">
          <PlatformStatRow
            :label="m.label"
            :value="m.value"
            :detail="m.detail"
            tone="transparent"
          />
        </div>
      </div>

      <div v-if="props.deltas.length" class="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <div v-for="d in props.deltas" :key="d.id" data-testid="workspace-delta-card">
          <PlatformStatRow
            :label="d.label"
            :value="d.value"
            :detail="d.detail"
            tone="transparent"
          />
        </div>
      </div>

      <div v-for="r in props.records.slice(0, 2)" :key="`${r.locationId}-trend`" class="space-y-3">
        <PlatformPanel data-testid="workspace-trend-insight" tone="soft" shape="card" class="p-4">
          <p class="swiss-kicker">Trend Insight / 趋势速览</p>
          <p class="mt-2 text-2xl font-light">
            {{ findInsight(r.locationId)?.headline ?? "Trend snapshot" }}
          </p>
          <p class="mt-1 text-sm text-brand-muted/72">
            {{ findInsight(r.locationId)?.summary ?? "Trend insight is hydrating." }}
          </p>
          <p class="mt-1 text-[11px] text-brand-muted/65">
            {{ findInsight(r.locationId)?.detail ?? r.city.city }}
          </p>
        </PlatformPanel>

        <article
          v-if="r.trendState.status === 'available' && r.trendState.data.length"
          data-testid="workspace-trend-panel"
          :data-motion="props.reducedMotion ? 'reduced' : 'full'"
          class="rounded-[1.6rem] border border-brand-primary/10 bg-brand-accent/14 p-4"
        >
          <p class="swiss-kicker">{{ r.city.city }} / 温度节奏</p>
          <p class="mt-2 text-xs text-brand-muted/68">
            Five-day high and low temperature cadence for {{ r.city.city }}.
          </p>
          <div class="mt-4 h-24">
            <SwissSvgChart
              :geometry="miniGeo(r.trendState.data)"
              :label="`${r.city.city} trend`"
              :interactive="false"
              :show-axes="false"
            />
          </div>
        </article>
        <PlatformPanelSkeleton
          v-else-if="r.trendState.status === 'loading'"
          shape="card"
          :lines="2"
        />
        <PlatformErrorState
          v-else
          eyebrow="Trend State / 趋势状态"
          :title="`${r.city.city} / Trend unavailable`"
          :description="r.trendState.status === 'unavailable' ? r.trendState.reason : ''"
        />
      </div>
    </div>

    <div v-else class="mt-8" data-testid="workspace-compare-empty">
      <PlatformEmptyState
        eyebrow="Compare Module / 快速对比"
        title="No compare set yet / 还没有对比集合"
        description="Toggle “Compare” on saved city cards to build a compact monitoring lane here."
      />
    </div>
  </PlatformPanel>
</template>
