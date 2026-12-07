<template>
  <header
    data-testid="site-navigation"
    class="fixed top-0 z-50 flex w-full items-center justify-between px-4 py-5 mix-blend-difference sm:px-6 md:px-12 md:py-6"
  >
    <RouterLink
      :to="{ name: 'home' }"
      class="group flex min-w-0 items-center gap-3 text-white sm:gap-4"
    >
      <LogoIcon class="h-6 w-auto transition-transform duration-500 group-hover:scale-105 md:h-8" />
      <p
        class="truncate text-[11px] font-medium uppercase tracking-[0.22em] sm:text-sm md:text-base"
      >
        WOODFISH.STUDIO
      </p>
    </RouterLink>

    <div class="flex items-center gap-4 sm:gap-6 md:gap-10">
      <nav class="relative hidden items-center gap-8 sm:flex" @mouseleave="hoverIndex = null">
        <div
          class="absolute -bottom-2 h-[2px] bg-white transition-all duration-300"
          :style="underlineStyle"
        />
        <RouterLink
          v-for="(link, index) in navLinks"
          :key="link.name"
          :to="{ name: link.name }"
          :data-testid="`nav-${link.name}-link`"
          :ref="(el) => setNavRef(el, index)"
          class="text-xs font-medium uppercase tracking-[0.3em] text-white transition-opacity"
          :class="$route.name === link.name || hoverIndex === index ? 'opacity-100' : 'opacity-60'"
          @mouseenter="hoverIndex = index"
        >
          {{ link.label }}
        </RouterLink>
      </nav>

      <div class="flex items-center gap-3">
        <button
          class="flex h-10 w-10 items-center justify-center text-white opacity-60 transition-opacity hover:opacity-100"
          :aria-label="theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'"
          @click="emitThemeToggle"
        >
          <SunMedium v-if="theme === 'dark'" class="h-5 w-5" stroke-width="1.5" />
          <MoonStar v-else class="h-5 w-5" stroke-width="1.5" />
        </button>
        <button
          data-testid="nav-about-button"
          class="flex h-10 w-10 items-center justify-center text-white opacity-60 transition-opacity hover:opacity-100"
          aria-label="About this project"
          @click="showModal = !showModal"
        >
          <Info class="h-5 w-5" stroke-width="1.5" />
        </button>
      </div>
    </div>

    <BaseModal :show="showModal" @close-modal="showModal = false">
      <div class="border-l-2 border-brand-primary p-8 pb-16 text-surface-text md:p-12">
        <BilingualStack
          as="h2"
          en="Concept"
          zh="理念"
          wrapper-class="mb-10 flex flex-col gap-3"
          en-class="text-xs font-medium uppercase tracking-[0.5em] text-brand-muted/75"
          zh-class="text-5xl font-zh-weight tracking-tighter"
        />
        <div
          class="mb-10 space-y-5 text-xl font-light leading-relaxed text-brand-secondary md:text-2xl"
        >
          <p>
            A weather study in Swiss monochrome geometry, built for restraint and instant response.
          </p>
          <p class="text-lg font-medium opacity-80">
            一款以黑白瑞士网格与克制动效呈现的天气工具，兼顾质感与极速响应。
          </p>
        </div>
        <a
          href="http://36.151.148.198/newBlog/"
          target="_blank"
          rel="noopener noreferrer"
          class="inline-block border-b-2 border-brand-primary px-8 py-4 text-sm font-bold uppercase tracking-[0.3em] hover:text-brand-secondary"
        >
          Visit The Journal ↗
        </a>
      </div>
    </BaseModal>
  </header>
</template>

<script setup lang="ts">
import {
  computed,
  nextTick,
  onMounted,
  onUnmounted,
  ref,
  watch,
  type ComponentPublicInstance,
} from "vue";
import { RouterLink, useRoute } from "vue-router";
import { Info, MoonStar, SunMedium } from "lucide-vue-next";
import BilingualStack from "@/components/BilingualStack.vue";
import LogoIcon from "@/components/LogoIcon.vue";
import type { ThemeMode } from "@/composables/useTheme";

const route = useRoute();
const { theme } = defineProps<{ theme: ThemeMode }>();
const emit = defineEmits<{ toggleTheme: [{ x: number; y: number }] }>();

const showModal = ref(false);
const hoverIndex = ref<number | null>(null);
const navLinks = [
  { name: "home", label: "Home" },
  { name: "workspace", label: "Workspace" },
  { name: "settings", label: "Settings" },
];
const navEls = ref<(HTMLElement | null)[]>([]);
const underlineStyle = ref({ left: "0px", width: "0px", opacity: 0 });

const setNavRef = (el: Element | ComponentPublicInstance | null, idx: number) => {
  navEls.value[idx] =
    el instanceof HTMLElement
      ? el
      : el && "$el" in el && el.$el instanceof HTMLElement
        ? el.$el
        : null;
};

const activeIndex = computed(() => {
  if (hoverIndex.value !== null) return hoverIndex.value;
  const i = navLinks.findIndex((l) => l.name === route.name);
  return i >= 0 ? i : null;
});

const updateUnderline = async () => {
  await nextTick();
  const t = activeIndex.value !== null ? navEls.value[activeIndex.value] : null;
  underlineStyle.value = t
    ? { left: `${t.offsetLeft}px`, width: `${t.offsetWidth}px`, opacity: 1 }
    : { ...underlineStyle.value, opacity: 0 };
};

watch([activeIndex, () => route.name], updateUnderline, { immediate: true });
onMounted(() => {
  setTimeout(updateUnderline, 100);
  window.addEventListener("resize", updateUnderline);
});
onUnmounted(() => window.removeEventListener("resize", updateUnderline));

const emitThemeToggle = (e: MouseEvent) => {
  const b = (e.currentTarget as HTMLElement | null)?.getBoundingClientRect();
  emit("toggleTheme", {
    x: e.clientX || (b ? b.left + b.width / 2 : window.innerWidth / 2),
    y: e.clientY || (b ? b.top + b.height / 2 : window.innerHeight / 2),
  });
};
</script>
