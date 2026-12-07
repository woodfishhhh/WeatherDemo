<script setup lang="ts">
import { computed, shallowRef } from "vue";
import PlatformChartFrame from "@/components/platform/PlatformChartFrame.vue";
import PlatformPanel from "@/components/platform/PlatformPanel.vue";
import SwissSvgChart from "@/components/charts/SwissSvgChart.vue";
import { buildSvgChartGeometry } from "@/components/charts/svgChartGeometry";
import { toSvgTrendSeries, type TrendSeriesDefinition } from "@/components/charts/trendChartConfig";
import type { HistoricalTrendPoint } from "@/features/weather/types";

const props = defineProps<{
  chartTestId: string;
  eyebrow: string;
  title: string;
  description: string;
  points: HistoricalTrendPoint[];
  series: TrendSeriesDefinition[];
  reducedMotion: boolean;
}>();

const activeIndex = shallowRef<number | null>(null);
const geometry = computed(() => {
  const { labels, series } = toSvgTrendSeries(props.points, props.series);
  return buildSvgChartGeometry(labels, series);
});

const tooltip = computed(() => {
  const idx = activeIndex.value;
  if (idx === null || !props.points[idx]) return null;
  return {
    title: props.points[idx]!.date,
    lines: geometry.value.series.map(
      (s) => `${s.label}: ${s.points.find((p) => p.index === idx)?.value ?? "--"}`
    ),
  };
});
</script>

<template>
  <PlatformChartFrame
    :test-id="chartTestId"
    :reduced-motion="reducedMotion"
    :eyebrow="eyebrow"
    :title="title"
    :description="description"
  >
    <div
      class="mb-3 flex flex-wrap items-center gap-5 text-[11px] font-medium tracking-[0.14em] text-brand-muted"
    >
      <div v-for="s in geometry.series" :key="s.id" class="flex items-center gap-2">
        <span
          class="inline-block w-5 border-t-2"
          :class="
            s.dashed ? 'border-dashed border-brand-muted' : 'border-solid border-brand-primary'
          "
        />
        <span>{{ s.label }}</span>
      </div>
    </div>

    <div class="h-64 w-full">
      <SwissSvgChart
        :geometry="geometry"
        :label="title"
        :active-index="activeIndex"
        @hover="activeIndex = $event"
      />
    </div>

    <template #footer>
      <PlatformPanel
        v-if="tooltip"
        data-testid="trend-tooltip"
        tone="wash"
        shape="chip"
        class="px-4 py-4"
      >
        <p class="text-[10px] uppercase tracking-[0.24em] font-bold text-brand-muted/72">
          {{ tooltip.title }}
        </p>
        <p
          v-for="line in tooltip.lines"
          :key="line"
          class="mt-2 text-sm font-light tracking-[0.06em]"
        >
          {{ line }}
        </p>
      </PlatformPanel>
    </template>
  </PlatformChartFrame>
</template>
