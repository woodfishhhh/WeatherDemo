<template>
  <div
    data-testid="city-card"
    class="relative group cursor-pointer overflow-hidden border-b border-brand-primary/20 transition-colors hover:border-brand-primary"
  >
    <div
      class="flex w-full min-w-0 flex-col gap-6 py-8 md:flex-row md:items-end md:justify-between md:py-14"
    >
      <div class="z-10 flex min-w-0 flex-col md:w-1/2">
        <p
          v-if="weatherData"
          class="mb-3 truncate text-xs uppercase tracking-[0.35em] text-brand-muted/70"
        >
          {{ weatherData.province }} — DOMAIN
        </p>
        <p
          class="truncate text-[clamp(2.5rem,14vw,4.5rem)] md:text-7xl font-bold tracking-tighter leading-none uppercase"
        >
          {{ city.city }}
        </p>
      </div>

      <div class="z-10 flex flex-col gap-5 md:flex-row md:items-end md:gap-12">
        <div v-if="weatherData" class="flex items-center gap-4">
          <i
            :class="`qi-${weatherData.icon}`"
            class="leading-none shrink-0 text-3xl md:text-5xl opacity-80"
          ></i>
          <div>
            <p class="text-sm md:text-lg font-medium uppercase">
              {{ weatherData.textBilingual.en }}
            </p>
            <p class="text-xs md:text-sm font-light text-brand-secondary">
              {{ weatherData.textBilingual.zh || "Details" }}
            </p>
          </div>
        </div>

        <div
          v-if="weatherData"
          class="flex flex-col md:items-end md:border-l md:border-brand-primary/10 md:pl-8"
        >
          <p
            class="text-[clamp(3.25rem,18vw,5.5rem)] md:text-8xl font-medium tracking-tighter tabular-nums leading-none"
          >
            {{ formatTemperature(weatherData.temperature).replace(/[^\d.-]/g, "")
            }}<span class="align-top text-2xl md:text-4xl text-brand-primary/50">°</span>
          </p>
          <p class="mt-2 text-xs uppercase tracking-[0.25em] font-light text-brand-muted">
            H:{{ weatherData.humidity }}% | W:{{ formatWind({ scale: weatherData.windScale }) }}
          </p>
        </div>

        <button
          data-testid="city-card-remove-button"
          type="button"
          aria-label="Remove location"
          @click.stop="emit('delete', city.id)"
          class="self-start md:self-center rounded-full border border-brand-primary/15 px-4 py-2 text-[10px] uppercase tracking-[0.22em] font-bold hover:border-red-500 hover:text-red-500 transition-colors"
        >
          REMOVE 删除
        </button>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed } from "vue";
import type { SavedCity } from "@/features/locations/services/persistence";
import { useWeatherDisplayPreferences } from "@/features/settings/composables/useWeatherDisplayPreferences";
import type { SavedCityWeatherSummary } from "@/features/weather/types";

const props = defineProps<{ city: SavedCity & { weather?: SavedCityWeatherSummary | null } }>();
const emit = defineEmits<{ delete: [id: string] }>();
const { formatTemperature, formatWind } = useWeatherDisplayPreferences();
const weatherData = computed(() => props.city.weather ?? null);
</script>
