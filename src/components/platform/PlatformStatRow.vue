<script setup lang="ts">
import PlatformPanel from "@/components/platform/PlatformPanel.vue";

const props = withDefaults(
  defineProps<{
    label: string;
    value: string | number;
    detail?: string;
    tone?: "subtle" | "soft" | "elevated" | "wash" | "transparent";
    size?: "sm" | "md" | "lg";
    align?: "start" | "end";
  }>(),
  { detail: undefined, tone: "soft", size: "md", align: "start" }
);

const SIZE_CLASS = { sm: "text-2xl", md: "text-3xl", lg: "text-3xl md:text-4xl" };
</script>

<template>
  <PlatformPanel
    :tone="props.tone"
    shape="card"
    class="px-4 py-4 flex flex-col justify-center"
    :class="props.align === 'end' ? 'text-right' : ''"
  >
    <p class="text-[10px] uppercase tracking-[0.22em] font-bold text-brand-muted/70">
      {{ props.label }}
    </p>
    <p class="mt-3 font-light tracking-tight" :class="SIZE_CLASS[props.size]">{{ props.value }}</p>
    <p v-if="props.detail" class="mt-2 text-xs leading-6 text-brand-muted/68">{{ props.detail }}</p>
    <div v-if="$slots.default" class="mt-3"><slot /></div>
  </PlatformPanel>
</template>
