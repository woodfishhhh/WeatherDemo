<script setup lang="ts">
import { computed, shallowRef } from "vue";
import SwissSvgChart from "@/components/charts/SwissSvgChart.vue";
import { buildSvgChartGeometry } from "@/components/charts/svgChartGeometry";
import { celsiusToFahrenheit } from "@/features/settings/composables/useWeatherDisplayPreferences";
import type { TemperatureUnit } from "@/features/settings/stores/settings";
import type {
  TravelAttireBrief,
  WorkspaceCompareRecord,
} from "@/features/workspace/utils/compareInsights";
import { toFiniteNumber } from "@/features/weather/utils/weatherIntelligence";

const props = defineProps<{
  primary: WorkspaceCompareRecord;
  secondary: WorkspaceCompareRecord;
  temperatureUnit: TemperatureUnit;
  travelBrief: TravelAttireBrief | null;
}>();

const metric = shallowRef<"temp" | "pop">("temp");
const hoverIdx = shallowRef<number | null>(null);
const maxLen = computed(() => Math.max(props.primary.hourly.length, props.secondary.hourly.length));
const unitSuffix = computed(() =>
  metric.value === "pop" ? "%" : props.temperatureUnit === "fahrenheit" ? "°F" : "°C"
);

const labels = computed(() =>
  Array.from({ length: maxLen.value }, (_, i) => {
    const iso = props.primary.hourly[i]?.time ?? props.secondary.hourly[i]?.time ?? "";
    return iso.match(/T(\d{2}:\d{2})/)?.[1] ?? `+${i}h`;
  })
);

const extract = (rec: WorkspaceCompareRecord) =>
  Array.from({ length: maxLen.value }, (_, i) => {
    const pt = rec.hourly[i];
    if (!pt) return null;
    if (metric.value === "pop") return toFiniteNumber(pt.pop);
    const n = toFiniteNumber(pt.temperature);
    if (n === null) return null;
    return props.temperatureUnit === "fahrenheit"
      ? Math.round(celsiusToFahrenheit(n) * 10) / 10
      : n;
  });

const geometry = computed(() =>
  buildSvgChartGeometry(
    labels.value,
    [
      {
        id: `primary-${props.primary.locationId}`,
        label: props.primary.city.city,
        color: "currentColor",
        dashed: false,
        area: true,
        values: extract(props.primary),
      },
      {
        id: `secondary-${props.secondary.locationId}`,
        label: props.secondary.city.city,
        color: "currentColor",
        dashed: true,
        values: extract(props.secondary),
      },
    ],
    { width: 640, height: 220, padding: { top: 18, right: 18, bottom: 28, left: 52 } },
    { formatYTick: (v) => `${Math.round(v)}${unitSuffix.value}` }
  )
);

const hoverReadout = computed(() => {
  const idx = hoverIdx.value;
  if (idx === null) return null;
  const pA = geometry.value.series[0]?.points.find((p) => p.index === idx);
  const pB = geometry.value.series[1]?.points.find((p) => p.index === idx);
  if (!pA && !pB) return null;
  return {
    time: labels.value[idx] ?? "",
    a: pA ? `${Math.round(pA.value)}${unitSuffix.value}` : "--",
    b: pB ? `${Math.round(pB.value)}${unitSuffix.value}` : "--",
    delta:
      pA && pB ? `Δ ${Math.round(Math.abs(pA.value - pB.value) * 10) / 10}${unitSuffix.value}` : "",
  };
});
</script>

<template>
  <section
    data-testid="dual-city-hourly-overlay"
    class="rounded-[1.6rem] border border-brand-primary/14 bg-brand-accent/14 p-5"
  >
    <div
      class="flex flex-wrap items-center justify-between gap-3 border-b border-brand-primary/10 pb-4"
    >
      <div>
        <p class="swiss-kicker">24H Overlay / 双城 24 小时叠加曲线</p>
        <div class="mt-2 flex flex-wrap items-center gap-4 text-xs font-medium">
          <span class="inline-flex items-center gap-2">
            <span class="inline-block w-5 border-t-2 border-solid border-brand-primary" />
            {{ props.primary.city.city }}
          </span>
          <span class="inline-flex items-center gap-2 text-brand-muted">
            <span class="inline-block w-5 border-t-2 border-dashed border-brand-muted" />
            {{ props.secondary.city.city }}
          </span>
        </div>
      </div>

      <div
        class="inline-flex rounded-full border border-brand-primary/16 p-1 text-[10px] uppercase tracking-[0.22em] font-bold"
      >
        <button
          v-for="mode in ['temp', 'pop'] as const"
          :key="mode"
          type="button"
          :data-testid="`dual-chart-mode-${mode}`"
          class="rounded-full px-3 py-1.5 transition-colors"
          :class="
            metric === mode
              ? 'bg-brand-primary text-brand-text'
              : 'text-brand-muted hover:text-brand-primary'
          "
          @click="metric = mode"
        >
          {{ mode === "temp" ? "TEMP 温度" : "POP 降水%" }}
        </button>
      </div>
    </div>

    <div v-if="maxLen > 0" class="mt-4 h-52 w-full">
      <SwissSvgChart
        :geometry="geometry"
        label="24-hour dual city weather comparison chart"
        :show-vertical-grid="true"
        :active-index="hoverIdx"
        @hover="hoverIdx = $event"
      />
    </div>
    <p v-else class="mt-4 text-xs text-brand-muted/70">
      Loading 24h comparison curves... / 正在加载双城 24 小时对比曲线...
    </p>

    <div
      v-if="hoverReadout"
      data-testid="dual-chart-tooltip"
      class="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-brand-primary/10 pt-3 text-xs font-mono text-brand-secondary"
    >
      <span>{{ hoverReadout.time }}</span>
      <span>{{ props.primary.city.city }} {{ hoverReadout.a }}</span>
      <span>{{ props.secondary.city.city }} {{ hoverReadout.b }}</span>
      <span v-if="hoverReadout.delta" class="font-bold text-brand-primary">{{
        hoverReadout.delta
      }}</span>
    </div>

    <div
      v-if="props.travelBrief"
      data-testid="travel-attire-brief"
      class="mt-4 border-t border-brand-primary/12 pt-4"
    >
      <div class="flex items-center justify-between gap-2">
        <span class="swiss-kicker">Travel Brief / 出行温差穿衣简报</span>
        <span class="font-mono text-xs font-semibold">{{ props.travelBrief.tempGapLabel }}</span>
      </div>
      <p class="mt-2 text-sm leading-6 text-brand-primary">{{ props.travelBrief.zh }}</p>
      <p class="mt-1 text-xs leading-5 text-brand-muted/75">{{ props.travelBrief.en }}</p>
    </div>
  </section>
</template>
