<script setup lang="ts">
import { computed } from "vue";

const TONE_CLASS: Record<string, string> = {
  subtle: "bg-brand-accent/12",
  soft: "bg-brand-accent/16",
  elevated: "bg-brand-accent/18",
  wash: "bg-brand-accent/20",
  glass: "bg-brand-accent/72 backdrop-blur-xl",
  transparent: "",
};
const SHAPE_CLASS: Record<string, string> = {
  panel: "rounded-[2rem]",
  card: "rounded-[1.6rem]",
  chip: "rounded-[1.4rem]",
};

const props = withDefaults(
  defineProps<{
    as?: string;
    tone?: "subtle" | "soft" | "elevated" | "wash" | "glass" | "transparent";
    shape?: "panel" | "card" | "chip";
    interactive?: boolean;
  }>(),
  { as: "article", tone: "soft", shape: "panel", interactive: false }
);

const panelClasses = computed(() => [
  "border border-brand-primary/10",
  SHAPE_CLASS[props.shape],
  TONE_CLASS[props.tone],
  props.interactive
    ? "transition-colors duration-300 hover:border-brand-primary/30 hover:bg-brand-accent/24"
    : "",
]);
</script>

<template>
  <component :is="props.as" :class="panelClasses"><slot /></component>
</template>
