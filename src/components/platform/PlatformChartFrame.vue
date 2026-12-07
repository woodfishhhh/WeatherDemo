<script setup lang="ts">
import PlatformPanel from "@/components/platform/PlatformPanel.vue";

defineProps<{
  eyebrow: string;
  title: string;
  description: string;
  testId?: string;
  reducedMotion?: boolean;
}>();
</script>

<template>
  <PlatformPanel
    :data-testid="testId"
    :data-motion="reducedMotion ? 'reduced' : 'full'"
    tone="elevated"
    class="px-5 py-6 md:px-6 md:py-7"
  >
    <p class="text-[10px] uppercase tracking-[0.32em] font-bold text-brand-muted/72">
      {{ eyebrow }}
    </p>
    <h3 class="mt-2 text-xl md:text-2xl font-light tracking-tight">{{ title }}</h3>
    <p class="mt-2 text-xs leading-6 text-brand-muted/68">{{ description }}</p>
    <div class="mt-6"><slot /></div>
    <div v-if="$slots.footer" class="mt-5"><slot name="footer" /></div>
  </PlatformPanel>
</template>
