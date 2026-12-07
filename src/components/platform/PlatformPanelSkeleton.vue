<script setup lang="ts">
import PlatformPanel from "@/components/platform/PlatformPanel.vue";

withDefaults(defineProps<{ shape?: "panel" | "card" | "chip"; lines?: number; stats?: number }>(), {
  shape: "panel",
  lines: 2,
  stats: 0,
});
</script>

<template>
  <PlatformPanel
    data-testid="platform-panel-skeleton"
    tone="subtle"
    :shape="shape"
    class="animate-pulse px-5 py-6"
  >
    <div class="h-3 w-28 rounded-full bg-brand-primary/14"></div>
    <div class="mt-4 h-7 w-2/3 rounded-full bg-brand-primary/14"></div>
    <div
      v-for="i in lines"
      :key="i"
      class="mt-3 h-3 rounded-full bg-brand-primary/10"
      :class="i === lines ? 'w-3/4' : 'w-full'"
    ></div>
    <div v-if="stats > 0" class="mt-6 grid grid-cols-2 gap-3">
      <div v-for="i in stats" :key="`s-${i}`" class="h-16 rounded-2xl bg-brand-primary/10"></div>
    </div>
  </PlatformPanel>
</template>
