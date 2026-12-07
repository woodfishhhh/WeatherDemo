<script setup lang="ts">
import { computed } from "vue";
import type { SvgChartGeometry } from "@/components/charts/svgChartGeometry";

const props = withDefaults(
  defineProps<{
    geometry: SvgChartGeometry;
    label: string;
    interactive?: boolean;
    showAxes?: boolean;
    showVerticalGrid?: boolean;
    activeIndex?: number | null;
  }>(),
  { interactive: true, showAxes: true, showVerticalGrid: false, activeIndex: null }
);

const emit = defineEmits<{ hover: [index: number | null] }>();

const pointCount = computed(() =>
  Math.max(
    0,
    ...props.geometry.series.map((s) => s.points.reduce((m, p) => Math.max(m, p.index + 1), 0))
  )
);

const activeX = computed(() => {
  if (props.activeIndex === null) return null;
  for (const s of props.geometry.series) {
    const pt = s.points.find((p) => p.index === props.activeIndex);
    if (pt) return pt.x;
  }
  return null;
});

const onMove = (e: PointerEvent) => {
  if (!props.interactive || pointCount.value === 0) return;
  const rect = (e.currentTarget as SVGSVGElement).getBoundingClientRect();
  if (rect.width <= 0) return;
  const { width, padding } = props.geometry;
  const svgX = ((e.clientX - rect.left) / rect.width) * width;
  const innerWidth = Math.max(width - padding.left - padding.right, 1);
  const ratio = Math.min(Math.max((svgX - padding.left) / innerWidth, 0), 1);
  emit("hover", pointCount.value === 1 ? 0 : Math.round(ratio * (pointCount.value - 1)));
};
</script>

<template>
  <svg
    :viewBox="`0 0 ${geometry.width} ${geometry.height}`"
    class="h-full w-full select-none overflow-visible text-brand-primary"
    role="img"
    :aria-label="label"
    @pointermove="onMove"
    @pointerleave="interactive && emit('hover', null)"
  >
    <g v-if="showAxes" stroke="currentColor" stroke-opacity="0.1" stroke-width="1">
      <line
        v-for="(t, i) in geometry.yTicks"
        :key="`y${i}`"
        :x1="geometry.padding.left"
        :x2="geometry.width - geometry.padding.right"
        :y1="t.position"
        :y2="t.position"
      />
      <line
        v-for="(t, i) in showVerticalGrid ? geometry.xTicks : []"
        :key="`x${i}`"
        :x1="t.position"
        :x2="t.position"
        :y1="geometry.padding.top"
        :y2="geometry.height - geometry.padding.bottom"
        stroke-dasharray="2 4"
      />
    </g>

    <g v-if="showAxes" fill="currentColor" fill-opacity="0.52" font-size="10" font-family="inherit">
      <text
        v-for="(t, i) in geometry.yTicks"
        :key="`yl${i}`"
        :x="geometry.padding.left - 8"
        :y="t.position + 3"
        text-anchor="end"
      >
        {{ t.label }}
      </text>
      <text
        v-for="(t, i) in geometry.xTicks"
        :key="`xl${i}`"
        :x="t.position"
        :y="geometry.height - 8"
        text-anchor="middle"
      >
        {{ t.label }}
      </text>
    </g>

    <line
      v-if="activeX !== null"
      :x1="activeX"
      :x2="activeX"
      :y1="geometry.padding.top"
      :y2="geometry.height - geometry.padding.bottom"
      stroke="currentColor"
      stroke-opacity="0.34"
      stroke-dasharray="3 3"
      stroke-width="1"
    />

    <g v-for="s in geometry.series" :key="s.id">
      <path v-if="s.areaPath" :d="s.areaPath" fill="currentColor" fill-opacity="0.06" />
      <path
        v-if="s.path"
        :d="s.path"
        fill="none"
        stroke="currentColor"
        :stroke-opacity="s.dashed ? 0.56 : 0.95"
        :stroke-dasharray="s.dashed ? '6 4' : undefined"
        stroke-width="2"
        stroke-linecap="round"
        stroke-linejoin="round"
      />
      <circle
        v-for="pt in showAxes ? s.points : []"
        :key="`${s.id}-${pt.index}`"
        :cx="pt.x"
        :cy="pt.y"
        :r="activeIndex === pt.index ? 4 : 2"
        :fill="activeIndex === pt.index ? 'currentColor' : 'var(--color-surface)'"
        stroke="currentColor"
        :stroke-opacity="s.dashed ? 0.65 : 1"
        stroke-width="1.5"
      />
    </g>
  </svg>
</template>
