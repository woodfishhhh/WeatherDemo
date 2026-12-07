<script setup lang="ts">
import { computed } from "vue";
import PlatformPanel from "@/components/platform/PlatformPanel.vue";
import type { SelectOption } from "@/features/settings/composables/useSettingsDashboard";

const props = defineProps<{
  label: string;
  descriptionEn: string;
  descriptionZh: string;
  testId: string;
  value: string;
  options: SelectOption[];
}>();
const emit = defineEmits<{ change: [value: string] }>();

const active = computed(() => props.options.find((o) => o.value === props.value));
const activeIndex = computed(() =>
  Math.max(
    0,
    props.options.findIndex((o) => o.value === props.value)
  )
);
</script>

<template>
  <PlatformPanel class="flex h-full flex-col justify-between px-5 py-6 md:px-6 md:py-7">
    <div>
      <p class="swiss-kicker">{{ props.label }}</p>
      <label class="sr-only" :for="props.testId">{{ props.label }}</label>
      <select
        :id="props.testId"
        :data-testid="props.testId"
        class="sr-only"
        :value="props.value"
        @change="emit('change', ($event.target as HTMLSelectElement).value)"
      >
        <option v-for="o in props.options" :key="`native-${o.value}`" :value="o.value">
          {{ o.label }}
        </option>
      </select>

      <div
        class="relative mt-6 flex rounded-2xl border border-brand-primary/10 bg-brand-primary/5 p-1"
      >
        <div class="absolute inset-y-1 left-1" style="width: calc(100% - 8px)">
          <div
            class="h-full rounded-xl bg-brand-primary shadow-md transition-all duration-300"
            :style="{
              width: `${100 / props.options.length}%`,
              transform: `translateX(calc(${activeIndex} * 100%))`,
            }"
          />
        </div>
        <button
          v-for="o in props.options"
          :key="o.value"
          :data-testid="`${props.testId}-${o.value}`"
          class="relative z-10 flex-1 rounded-xl px-4 py-2 text-sm tracking-[0.1em] transition-colors"
          :class="
            props.value === o.value
              ? 'font-medium text-brand-text'
              : 'text-brand-muted hover:text-brand-primary'
          "
          @click="emit('change', o.value)"
        >
          {{ o.label }}
        </button>
      </div>
    </div>

    <div class="mt-8 flex min-h-[4rem] flex-col gap-1 border-t border-brand-primary/10 pt-5">
      <p class="text-sm text-brand-muted/80">{{ active?.descriptionEn ?? props.descriptionEn }}</p>
      <p class="text-sm font-light text-brand-muted/60">
        {{ active?.descriptionZh ?? props.descriptionZh }}
      </p>
    </div>
  </PlatformPanel>
</template>
