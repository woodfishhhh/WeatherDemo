<script setup lang="ts">
import PlatformEmptyState from "@/components/platform/PlatformEmptyState.vue";
import PlatformPanel from "@/components/platform/PlatformPanel.vue";
import PlatformStatRow from "@/components/platform/PlatformStatRow.vue";
import WorkspaceCityCard from "@/features/workspace/components/WorkspaceCityCard.vue";
import WorkspaceComparePanel from "@/features/workspace/components/WorkspaceComparePanel.vue";
import { useWorkspaceDashboard } from "@/features/workspace/composables/useWorkspaceDashboard";
import type { WorkspaceGroup } from "@/features/workspace/stores/workspace";

const {
  activeGroupCopy,
  compareDeltas,
  compareMetrics,
  comparePreset,
  compareRecords,
  compareTrendInsights,
  groupCounts,
  openCity,
  prefersReducedMotion,
  removeCity,
  selectGroup,
  selectedGroup,
  shareCompareUrl,
  shareCopied,
  syncErrorReason,
  syncStatus,
  temperatureUnit,
  toggleCompareForCity,
  toggleFavoriteForCity,
  travelAttireBrief,
  visibleCityRecords,
  workspaceSummary,
} = useWorkspaceDashboard();

const onGroupSelect = (e: Event) => {
  const next = (e.target as HTMLSelectElement | null)?.value as WorkspaceGroup | undefined;
  if (next) void selectGroup(next);
};
</script>

<template>
  <main
    class="container relative z-10 min-h-screen overflow-x-clip pt-24 pb-20 sm:pt-32 md:pt-40 md:pb-28"
  >
    <section class="max-w-6xl min-w-0">
      <p class="swiss-kicker">Workspace / 工作台</p>
      <div class="mt-5 grid grid-cols-1 gap-8 xl:grid-cols-[1.1fr_0.9fr] xl:items-end">
        <div class="min-w-0 space-y-3" data-testid="workspace-heading">
          <p class="text-[clamp(2.5rem,10vw,4.5rem)] md:text-6xl font-zh-weight tracking-tighter">
            Multi-city monitoring on one Swiss grid.
          </p>
          <p
            class="text-[clamp(1.75rem,7vw,3rem)] font-zh-weight tracking-tight text-brand-muted/88"
          >
            多城市监测、双城对比与可分享工作台。
          </p>
        </div>
        <div class="grid grid-cols-2 gap-3 md:grid-cols-4">
          <PlatformStatRow
            label="Saved / 收藏"
            :value="workspaceSummary.savedCount"
            tone="elevated"
          />
          <PlatformStatRow
            label="Favorites / 关注"
            :value="workspaceSummary.favoriteCount"
            tone="elevated"
          />
          <PlatformStatRow
            label="Recent / 最近"
            :value="workspaceSummary.recentCount"
            tone="elevated"
          />
          <PlatformStatRow
            label="Compare / 对比"
            :value="workspaceSummary.compareCount"
            tone="elevated"
          />
        </div>
      </div>
    </section>

    <PlatformPanel as="section" tone="elevated" class="mt-10 px-5 py-6 md:px-8">
      <div class="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <p class="swiss-kicker">Workspace Groups / 工作台分组</p>
          <p class="mt-2 text-2xl font-zh-weight tracking-tight">
            Switch the active lane without breaking the URL contract.
          </p>
        </div>
        <div class="w-full max-w-sm lg:w-auto lg:min-w-[14rem]">
          <label class="swiss-kicker">Active Group / 当前分组</label>
          <select
            data-testid="workspace-filter-group"
            :value="selectedGroup"
            class="mt-2 w-full rounded-2xl border border-brand-primary/18 bg-brand-accent/5 px-5 py-3.5 text-sm font-medium cursor-pointer focus:outline-none"
            @change="onGroupSelect"
          >
            <option value="all">ALL / 全部城市</option>
            <option value="favorites">FAVORITES / 特别关注</option>
            <option value="recent">RECENT / 最近访问</option>
          </select>
        </div>
      </div>
      <div class="mt-6 grid grid-cols-1 gap-3 sm:grid-cols-3 border-t border-brand-primary/10 pt-6">
        <PlatformStatRow label="All / 全部" :value="groupCounts.all" tone="soft" />
        <PlatformStatRow label="Favorites / 特别关注" :value="groupCounts.favorites" tone="soft" />
        <PlatformStatRow label="Recent / 最近访问" :value="groupCounts.recent" tone="soft" />
      </div>
    </PlatformPanel>

    <p v-if="syncStatus === 'recoverable-error' && syncErrorReason" class="mt-6 swiss-kicker">
      Sync fallback active / 同步回退已启用: {{ syncErrorReason }}
    </p>

    <section class="mt-12 grid grid-cols-1 gap-6 xl:grid-cols-[1.08fr_0.92fr] xl:items-start">
      <div class="min-w-0">
        <div class="flex flex-col gap-2 md:flex-row md:items-end md:justify-between">
          <div>
            <p class="swiss-kicker">Saved Group / 当前分组</p>
            <h2 class="mt-1 text-3xl font-light tracking-tight">{{ activeGroupCopy.title }}</h2>
          </div>
          <p class="max-w-xl text-sm text-brand-muted/68 md:text-right">
            {{ activeGroupCopy.description }}
          </p>
        </div>

        <div
          v-if="visibleCityRecords.length"
          data-testid="workspace-groups"
          class="mt-8 grid grid-cols-1 gap-4 lg:grid-cols-2"
        >
          <WorkspaceCityCard
            v-for="record in visibleCityRecords"
            :key="record.locationId"
            :city="record.city"
            :location-id="record.locationId"
            :summary="record.summary"
            :is-favorite="record.isFavorite"
            :is-compared="record.isCompared"
            :is-recent="record.isRecent"
            @open="openCity"
            @toggle-compare="toggleCompareForCity"
            @toggle-favorite="toggleFavoriteForCity"
            @remove="removeCity"
          />
        </div>
        <div v-else class="mt-8">
          <PlatformEmptyState
            title="No cities in this group / 当前分组暂无城市"
            description="Switch the filter or favorite a saved city."
          />
        </div>
      </div>

      <WorkspaceComparePanel
        :deltas="compareDeltas"
        :preset="comparePreset"
        :records="compareRecords"
        :metrics="compareMetrics"
        :reduced-motion="prefersReducedMotion"
        :share-copied="shareCopied"
        :temperature-unit="temperatureUnit"
        :travel-brief="travelAttireBrief"
        :trend-insights="compareTrendInsights"
        @open-city="openCity"
        @share-url="shareCompareUrl"
        @toggle-compare="toggleCompareForCity"
      />
    </section>
  </main>
</template>
