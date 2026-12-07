<template>
  <div
    class="app-shell relative flex min-h-screen flex-col overflow-hidden bg-surface font-sans text-surface-text selection:bg-brand-primary selection:text-brand-text"
  >
    <div
      class="app-shell__glow--top pointer-events-none absolute inset-x-0 top-0 z-0 h-[34rem]"
    ></div>
    <div
      class="app-shell__glow--bottom pointer-events-none absolute inset-x-0 bottom-[-12rem] z-0 h-[28rem]"
    ></div>
    <div class="wave-lines pointer-events-none fixed inset-0 z-0 opacity-30">
      <div class="wave-line wave-line--1 top-[20%]"></div>
      <div class="wave-line wave-line--2 top-[50%]"></div>
      <div class="wave-line wave-line--3 top-[80%]"></div>
    </div>

    <SiteNavigation :theme="theme" class="z-50" @toggle-theme="handleThemeToggle" />

    <div class="relative z-10 w-full flex-1">
      <RouterView v-slot="{ Component }">
        <Transition name="page" mode="out-in">
          <component :is="Component" />
        </Transition>
      </RouterView>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, nextTick, onMounted, watch } from "vue";
import { storeToRefs } from "pinia";
import { RouterView } from "vue-router";
import SiteNavigation from "./components/SiteNavigation.vue";
import { useTheme } from "./composables/useTheme";
import { useSystemReducedMotionPreference } from "@/features/settings/composables/useSystemReducedMotionPreference";
import { resolveReducedMotionPreference } from "@/features/settings/composables/useWeatherDisplayPreferences";
import { useSettingsStore } from "@/features/settings/stores/settings";

type DocVT = Document & {
  startViewTransition?: (cb: () => void | Promise<void>) => { finished: Promise<void> };
};

const { theme, initializeTheme, toggleTheme } = useTheme();
const { reducedMotion } = storeToRefs(useSettingsStore());
const systemReducedMotion = useSystemReducedMotionPreference();
const prefersReducedMotion = computed(() =>
  resolveReducedMotionPreference({
    reducedMotion: reducedMotion.value,
    systemPrefersReducedMotion: systemReducedMotion.value,
  })
);

const setOrigin = (x: number, y: number) => {
  const s = document.documentElement.style;
  const r = Math.hypot(Math.max(x, window.innerWidth - x), Math.max(y, window.innerHeight - y));
  s.setProperty("--theme-switch-x", `${x}px`);
  s.setProperty("--theme-switch-y", `${y}px`);
  s.setProperty("--theme-switch-radius", `${r}px`);
};

const clearOrigin = () => {
  const s = document.documentElement.style;
  ["--theme-switch-x", "--theme-switch-y", "--theme-switch-radius"].forEach((k) =>
    s.removeProperty(k)
  );
};

const syncMotion = () => {
  document.documentElement.dataset.motion = prefersReducedMotion.value ? "reduced" : "full";
};

const handleThemeToggle = ({ x, y }: { x: number; y: number }) => {
  setOrigin(x, y);
  const start = (document as DocVT).startViewTransition;
  if (!start || prefersReducedMotion.value) {
    toggleTheme();
    clearOrigin();
    return;
  }
  start
    .call(document, async () => {
      toggleTheme();
      await nextTick();
    })
    .finished.finally(clearOrigin);
};

onMounted(() => {
  initializeTheme();
  setOrigin(window.innerWidth / 2, window.innerHeight / 2);
  syncMotion();
});
watch(prefersReducedMotion, syncMotion);
</script>

<style>
.app-shell {
  background-image:
    linear-gradient(180deg, var(--app-shell-sheen), transparent 28%),
    linear-gradient(120deg, var(--app-shell-start), var(--app-shell-end));
}
.app-shell__glow--top {
  background: radial-gradient(circle at top, var(--app-glow-top), transparent 58%);
}
.app-shell__glow--bottom {
  background: radial-gradient(circle at bottom, var(--app-glow-bottom), transparent 60%);
}
.page-enter-active,
.page-leave-active {
  transition:
    opacity 160ms cubic-bezier(0.22, 1, 0.36, 1),
    transform 160ms cubic-bezier(0.22, 1, 0.36, 1);
}
.page-enter-from {
  opacity: 0;
  transform: translate3d(0, 6px, 0);
}
.page-leave-to {
  opacity: 0;
  transform: translate3d(0, -4px, 0);
}
::view-transition-old(*),
html[data-theme="dark"]::view-transition-new(*),
html[data-motion="reduced"]::view-transition-old(*),
html[data-motion="reduced"]::view-transition-new(*) {
  animation: none;
}
::view-transition-new(*) {
  animation: theme-clip-reveal 360ms ease-in both;
}
::view-transition-old(root),
html[data-theme="dark"]::view-transition-new(root) {
  z-index: 1;
  mix-blend-mode: normal;
}
::view-transition-new(root),
html[data-theme="dark"]::view-transition-old(root) {
  z-index: 9999;
  mix-blend-mode: normal;
}
html[data-theme="dark"]::view-transition-old(*) {
  animation: theme-clip-reveal 360ms ease-in reverse both;
}
html[data-motion="reduced"] .page-enter-active,
html[data-motion="reduced"] .page-leave-active {
  transition: none;
}
html[data-motion="reduced"] .wave-lines {
  opacity: 0.08;
}
html[data-motion="reduced"] .wave-line {
  animation: none;
}
@keyframes theme-clip-reveal {
  0% {
    clip-path: circle(0 at var(--theme-switch-x) var(--theme-switch-y));
  }
  100% {
    clip-path: circle(var(--theme-switch-radius) at var(--theme-switch-x) var(--theme-switch-y));
  }
}
</style>
