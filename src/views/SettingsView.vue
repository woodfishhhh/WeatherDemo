<script setup lang="ts">
import { computed } from "vue";
import PlatformPanel from "@/components/platform/PlatformPanel.vue";
import PlatformStatRow from "@/components/platform/PlatformStatRow.vue";
import SettingsSegmentedControl from "@/features/settings/components/SettingsSegmentedControl.vue";
import { useSettingsDashboard } from "@/features/settings/composables/useSettingsDashboard";

const { controls, hasHydrated, previews, reducedMotionLabel } = useSettingsDashboard();
const sections = computed(() => [
  {
    id: "units",
    title: "Measurements & Units / 度量单位",
    items: controls.value.filter((c) => c.group === "units"),
  },
  {
    id: "experience",
    title: "Experience & Layout / 本地化与动效",
    items: controls.value.filter((c) => c.group === "experience"),
  },
]);
</script>

<template>
  <main class="container relative z-10 min-h-screen pt-28 pb-20 sm:pt-32 md:pt-40 md:pb-28">
    <section class="max-w-6xl">
      <p class="text-[10px] md:text-xs uppercase tracking-[0.38em] font-bold text-brand-muted/75">
        Settings / 系统偏好设置
      </p>
      <div class="mt-6 grid grid-cols-1 gap-8 xl:grid-cols-[1.08fr_0.92fr] xl:items-end">
        <div class="space-y-4">
          <p
            data-testid="settings-heading"
            class="text-5xl md:text-7xl font-light tracking-tighter"
          >
            Platform preferences are durable and visible.
          </p>
          <p class="text-3xl md:text-5xl font-zh-weight tracking-tight text-brand-muted/88">
            平台偏好已可持久保存，并即时作用到界面上。
          </p>
        </div>

        <div class="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <PlatformStatRow
            v-for="item in previews"
            :key="item.testId"
            :label="item.label"
            :value="item.value"
            tone="elevated"
            :class="item.span2 ? 'sm:col-span-2' : ''"
          >
            <span :data-testid="item.testId" class="sr-only">{{ item.value }}</span>
          </PlatformStatRow>
          <PlatformStatRow
            label="Storage State"
            :value="hasHydrated ? 'Ready / 已同步' : 'Pending / 待加载'"
            tone="elevated"
            class="sm:col-span-2"
          />
        </div>
      </div>
    </section>

    <section v-for="sec in sections" :key="sec.id" class="mt-16 max-w-6xl">
      <p
        class="mb-6 pb-2 border-b border-brand-primary/10 text-sm uppercase tracking-[0.2em] font-medium text-brand-primary/60"
      >
        {{ sec.title }}
      </p>
      <div class="grid grid-cols-1 gap-5 xl:grid-cols-2">
        <SettingsSegmentedControl
          v-for="ctrl in sec.items"
          :key="ctrl.id"
          :label="ctrl.label"
          :description-en="ctrl.descriptionEn"
          :description-zh="ctrl.descriptionZh"
          :test-id="ctrl.testId"
          :value="ctrl.value"
          :options="ctrl.options"
          @change="ctrl.onChange"
        />
        <PlatformPanel
          v-if="sec.id === 'experience'"
          class="px-5 py-6 md:px-6 md:py-7 xl:col-span-2"
        >
          <p class="text-[10px] uppercase tracking-[0.32em] font-bold text-brand-muted/70">
            Motion State / 动效状态测定
          </p>
          <p class="mt-3 text-xl md:text-2xl font-light tracking-tight">{{ reducedMotionLabel }}</p>
        </PlatformPanel>
      </div>
    </section>
  </main>
</template>
