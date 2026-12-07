<script setup lang="ts">
import type { SavedCity } from "@/features/locations/services/persistence";
import { useWeatherDisplayPreferences } from "@/features/settings/composables/useWeatherDisplayPreferences";
import type { SavedCityWeatherSummary } from "@/features/weather/types";

const props = defineProps<{
  city: SavedCity;
  locationId: string;
  summary: SavedCityWeatherSummary | null | undefined;
  isFavorite: boolean;
  isCompared: boolean;
  isRecent: boolean;
}>();

const emit = defineEmits<{
  open: [city: SavedCity];
  toggleCompare: [locationId: string];
  toggleFavorite: [locationId: string];
  remove: [cityId: string];
}>();

const { formatTemperature, formatWind } = useWeatherDisplayPreferences();
</script>

<template>
  <article
    data-testid="workspace-city-card"
    class="group flex cursor-pointer flex-col rounded-[2rem] border border-brand-primary/10 bg-brand-accent/16 p-6 transition-colors hover:border-brand-primary/30 hover:bg-brand-accent/24"
    @click="emit('open', props.city)"
  >
    <div class="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
      <div class="min-w-0">
        <p class="swiss-kicker truncate">{{ props.city.province }}</p>
        <h3 class="mt-2 break-words text-3xl md:text-4xl font-light tracking-tight">
          {{ props.city.city }}
        </h3>
      </div>
      <div class="flex flex-wrap gap-2">
        <span v-if="props.isRecent" class="swiss-chip">RECENT 最近</span>
        <span v-if="props.isFavorite" class="swiss-chip">FAVORITE 关注</span>
      </div>
    </div>

    <div class="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-[1.15fr_0.85fr] sm:items-end">
      <div v-if="props.summary" class="min-w-0 space-y-2">
        <div class="flex items-center gap-3">
          <i :class="`qi-${props.summary.icon}`" class="leading-none shrink-0 text-3xl"></i>
          <div class="min-w-0">
            <p class="swiss-kicker truncate">{{ props.summary.textBilingual.en }}</p>
            <p class="truncate text-lg font-light">{{ props.summary.textBilingual.zh }}</p>
          </div>
        </div>
        <p class="text-xs text-brand-muted/72">
          Humidity {{ props.summary.humidity }}% · Wind
          {{ formatWind({ scale: props.summary.windScale }) }}
        </p>
      </div>
      <p v-else class="text-sm text-brand-muted/70">
        {{
          props.summary === null
            ? "Summary unavailable / 概览不可用"
            : "Summary loading... / 概览加载中..."
        }}
      </p>

      <div class="sm:text-right">
        <p class="swiss-kicker">Current / 当前</p>
        <p class="mt-1 text-5xl md:text-6xl font-light tracking-tighter">
          {{ props.summary ? formatTemperature(props.summary.temperature) : "--" }}
        </p>
      </div>
    </div>

    <div class="mt-auto flex flex-wrap gap-2 pt-6">
      <button
        type="button"
        class="swiss-btn"
        @click.stop="emit('toggleFavorite', props.locationId)"
      >
        {{ props.isFavorite ? "FAVORITED 已关注" : "FAVORITE 关注" }}
      </button>
      <button type="button" class="swiss-btn" @click.stop="emit('toggleCompare', props.locationId)">
        {{ props.isCompared ? "COMPARING 对比中" : "COMPARE 对比" }}
      </button>
      <button type="button" class="swiss-btn-muted" @click.stop="emit('remove', props.city.id)">
        REMOVE 移除
      </button>
    </div>
  </article>
</template>
