<template>
  <main class="relative z-10 w-full overflow-x-clip">
    <section class="swiss-section">
      <div class="mx-auto w-full max-w-7xl">
        <HomeSearchHero
          v-model="searchQuery"
          :error-message="errorMessage"
          :is-loading="isLoading"
          :is-searching="isSearching"
          :search-results="searchResults"
          :show-tips="showTips"
          @blur-input="onInputBlur"
          @focus-input="onInputFocus"
          @select-first-tip="selectFirstTip"
          @select-tip="selectTip"
        />
      </div>
    </section>

    <section class="swiss-section">
      <div class="mx-auto w-full max-w-7xl">
        <div class="swiss-divider w-full md:w-3/4">
          <p class="swiss-divider-label">Current Location / 当前位置</p>
          <div class="h-px flex-1 bg-brand-primary/20" />
        </div>
        <div class="relative w-full lg:ml-auto lg:w-4/5">
          <div
            v-if="currentLocation"
            data-testid="current-location-card"
            class="cursor-pointer border-l border-brand-primary/20 py-4 pl-6 transition-colors hover:border-brand-primary md:pl-12"
            @click="openCurrentLocation"
          >
            <div class="flex flex-col justify-between gap-8 md:flex-row md:items-end">
              <div class="min-w-0">
                <p class="text-xs uppercase tracking-[0.3em] text-brand-muted/65">
                  {{
                    currentLocation.location.district
                      ? `${currentLocation.location.province} — ${currentLocation.location.district}`
                      : currentLocation.location.province
                  }}
                </p>
                <p
                  class="mt-2 truncate text-[clamp(2.75rem,15vw,4.5rem)] font-bold uppercase leading-none tracking-tighter md:text-7xl"
                >
                  {{ currentLocation.location.name }}
                </p>
                <div class="mt-6 flex items-center gap-4">
                  <i :class="`qi-${currentLocation.weather.icon}`" class="text-4xl leading-none" />
                  <div>
                    <p class="text-lg font-medium">
                      {{ currentLocation.weather.textBilingual.en }}
                    </p>
                    <p class="text-sm font-light text-brand-secondary">
                      {{ currentLocation.weather.textBilingual.zh }}
                    </p>
                  </div>
                </div>
              </div>
              <div
                class="flex flex-col items-start gap-4 border-t border-brand-primary/10 pt-6 md:items-end md:border-l md:border-t-0 md:pl-12 md:pt-0"
              >
                <p
                  class="text-[clamp(4rem,24vw,7rem)] font-medium leading-none tracking-tighter tabular-nums md:text-9xl"
                >
                  {{ formatTemperature(currentLocation.weather.temperature).replace(/[^\d.-]/g, "")
                  }}<span class="align-top text-3xl md:text-5xl">°</span>
                </p>
                <p class="text-sm font-light tracking-widest">
                  H: {{ currentLocation.weather.humidity }}% | W:
                  {{ formatWind({ scale: currentLocation.weather.windScale }) }}
                </p>
                <span class="text-xs font-medium uppercase tracking-[0.4em] opacity-75"
                  >Explore ↗</span
                >
              </div>
            </div>
          </div>

          <div
            v-else
            class="flex flex-col gap-6 border-l border-brand-primary/20 py-4 pl-6 md:pl-12"
          >
            <p class="text-[clamp(2rem,10vw,3rem)] font-medium tracking-tighter md:text-5xl">
              Discover Your Local Atmosphere
            </p>
            <p class="text-lg font-zh-weight opacity-75">
              探索本地气象 · 允许浏览器定位以解析您所在的城市
            </p>
            <button
              type="button"
              data-testid="request-current-location-button"
              :disabled="isLocating"
              aria-label="Use current location / 使用当前位置"
              class="self-start border-b-2 border-brand-primary pb-2 text-sm font-medium uppercase tracking-[0.3em] hover:text-brand-secondary disabled:opacity-60"
              @click="requestCurrentLocation"
            >
              {{
                isLocating
                  ? "Locating... / 正在定位..."
                  : "Enable Location Services ↗ / 启用定位服务"
              }}
            </button>
          </div>
          <p v-if="locationErrorMessage" class="mt-6 text-sm text-red-400">
            Location Error: {{ locationErrorMessage }}
          </p>
        </div>
      </div>
    </section>

    <section class="swiss-section">
      <div class="mx-auto w-full max-w-7xl">
        <div class="swiss-divider ml-auto w-full lg:w-2/3">
          <p class="swiss-divider-label">ARCHIVED LOCATIONS / 已归档位置</p>
          <div class="h-px flex-1 bg-brand-primary/20" />
        </div>
        <div data-testid="saved-locations-section" class="w-full">
          <div
            v-if="savedCityIntelligence"
            data-testid="saved-city-intelligence-strip"
            :data-severity="savedCityIntelligence.severity"
            class="mb-8 flex flex-col gap-6 rounded-[2rem] border border-brand-primary/10 bg-brand-accent/14 p-6 md:flex-row md:items-end md:justify-between md:px-8"
          >
            <div class="space-y-2">
              <p class="swiss-kicker">Highest Saved-City Watch / 收藏城市优先关注</p>
              <p class="text-3xl font-light tracking-tight md:text-4xl">
                {{ savedCityIntelligence.city.city }}
              </p>
              <p class="text-sm text-brand-muted/70">
                {{ savedCityIntelligence.summaryEn }} {{ savedCityIntelligence.summaryZh }}
              </p>
              <p class="text-[11px] uppercase tracking-[0.18em] text-brand-muted/72">
                {{ savedCityIntelligence.detail }}
              </p>
            </div>
            <button
              type="button"
              data-testid="open-risk-city-button"
              class="swiss-btn self-start md:self-auto"
              @click="openSavedCity(savedCityIntelligence.city)"
            >
              Inspect City / 查看城市
            </button>
          </div>
          <div
            v-else
            data-testid="saved-city-intelligence-fallback"
            class="mb-8 rounded-[2rem] border border-dashed border-brand-primary/10 p-6 text-sm text-brand-muted/68"
          >
            Saved-city intelligence appears once saved locations hydrate. /
            已收藏城市的风险摘要会在加载完成后显示。
          </div>
          <Suspense>
            <template #default><CityList @open-city="openSavedCity" /></template>
            <template #fallback><CityCardSkeleton /></template>
          </Suspense>
        </div>
      </div>
    </section>

    <section class="swiss-section">
      <div class="mx-auto w-full max-w-7xl">
        <div class="swiss-divider w-full lg:w-2/3">
          <div class="h-px flex-1 bg-brand-primary/20" />
          <p class="swiss-divider-label">WORKSPACE PLATFORM / 工作区平台</p>
        </div>

        <div
          data-testid="workspace-shortcuts"
          class="mx-auto grid w-full grid-cols-1 items-start gap-12 md:w-5/6 xl:grid-cols-2 xl:gap-24"
        >
          <div class="flex h-full flex-col border-t-2 border-brand-primary/20 pt-8">
            <p class="swiss-kicker">Orchestration / 气象调度场</p>
            <p
              class="mt-4 text-[clamp(2.25rem,11vw,3.5rem)] font-medium leading-[1.1] tracking-tighter md:text-5xl"
            >
              The strategic overview of your monitored ecosystems.
            </p>
            <p class="mt-3 text-lg font-zh-weight opacity-75">掌控并对比您关注的全球气象动态</p>
            <div class="my-10 grid grid-cols-3 gap-5">
              <div
                v-for="[label, val, op] in [
                  ['Saved', workspaceShortcutSummary.savedCount, ''],
                  ['Recent', workspaceShortcutSummary.recentCount, 'opacity-70'],
                  ['Compare', workspaceShortcutSummary.compareCount, 'opacity-45'],
                ] as const"
                :key="label"
              >
                <span class="text-5xl font-light" :class="op">{{ val }}</span>
                <p class="swiss-kicker mt-1">{{ label }}</p>
              </div>
            </div>
            <button
              type="button"
              data-testid="open-workspace-button"
              class="mt-auto flex w-full items-center justify-between border-t border-brand-primary/10 pt-8 text-sm font-medium uppercase tracking-[0.3em] hover:text-brand-secondary"
              @click="openWorkspace('all')"
            >
              <span>Enter Workspace / 进入工作台</span><span class="text-xl">↗</span>
            </button>
          </div>

          <div class="flex flex-col gap-10 xl:mt-20">
            <div class="border-b border-brand-primary/20 pb-6">
              <p class="swiss-kicker mb-4">Recent Atlas / 历史访问轨迹</p>
              <div v-if="recentLocations.length" class="flex flex-wrap gap-4">
                <button
                  v-for="city in recentLocations"
                  :key="city.id"
                  type="button"
                  data-testid="recent-location-chip"
                  class="border-b border-brand-primary/30 pb-1 text-sm font-medium uppercase tracking-[0.2em] hover:border-brand-primary"
                  @click="openRecentCity(city)"
                >
                  {{ city.city }}
                </button>
              </div>
              <p v-else class="text-sm text-brand-muted/65">尚无气象访问记录</p>
            </div>

            <div>
              <p class="swiss-kicker mb-4">Comparative Analysis / 气象对比分析</p>
              <div v-if="comparePreview.length" class="space-y-4">
                <div
                  v-for="city in comparePreview"
                  :key="city.id"
                  data-testid="compare-preview-card"
                  class="flex cursor-pointer items-end justify-between gap-4"
                  @click="openCompareCity(city)"
                >
                  <div>
                    <p class="text-2xl font-medium tracking-tight">{{ city.city }}</p>
                    <p class="swiss-kicker mt-1">{{ city.province }}</p>
                  </div>
                  <span class="text-xs uppercase tracking-[0.28em] text-brand-muted"
                    >Compare ↗</span
                  >
                </div>
              </div>
              <p v-else class="text-sm text-brand-muted/65">尚未选择对比城市</p>
            </div>

            <div
              v-if="comparePreset"
              data-testid="home-compare-preset"
              class="rounded-[1.8rem] border border-brand-primary/10 bg-brand-accent/12 px-5 py-6"
            >
              <p class="swiss-kicker">Persisted Compare Preset / 持久化对比预设</p>
              <p class="mt-2 text-2xl font-medium tracking-tight">{{ comparePreset.label }}</p>
              <p class="mt-2 text-xs leading-6 text-brand-muted/68">
                {{ comparePreset.descriptionEn }} {{ comparePreset.descriptionZh }}
              </p>
              <div class="mt-3 flex flex-wrap gap-2">
                <span v-for="name in comparePreset.cityNames" :key="name" class="swiss-chip">{{
                  name
                }}</span>
              </div>
              <button
                type="button"
                data-testid="home-open-compare-preset-button"
                class="swiss-btn mt-4"
                @click="openComparePreset"
              >
                Reopen Preset / 恢复预设
              </button>
            </div>

            <div class="border-t border-brand-primary/12 pt-6">
              <p class="swiss-kicker mb-4">Continuity Actions / 连续性动作</p>
              <div v-if="recentLocations[0] || comparePreview[0]" class="flex flex-wrap gap-3">
                <button
                  v-if="recentLocations[0]"
                  type="button"
                  data-testid="home-continue-recent-button"
                  class="swiss-btn"
                  @click="openRecentCity(recentLocations[0])"
                >
                  Resume {{ recentLocations[0].city }} / 继续最近旅程
                </button>
                <button
                  v-if="comparePreview[0]"
                  type="button"
                  data-testid="home-continue-compare-button"
                  class="swiss-btn-muted"
                  @click="openCompareCity(comparePreview[0])"
                >
                  Reopen {{ comparePreview[0].city }} / 回到对比入口
                </button>
              </div>
              <p
                v-else
                data-testid="home-intelligence-fallback"
                class="text-xs text-brand-muted/65"
              >
                Continuity actions appear once workspace state hydrates.
              </p>
            </div>
          </div>
        </div>
      </div>
    </section>
  </main>
</template>

<script setup lang="ts">
import CityCardSkeleton from "@/components/CityCardSkeleton.vue";
import CityList from "@/components/CityList.vue";
import HomeSearchHero from "@/features/home/components/HomeSearchHero.vue";
import { useHomeLocationSearch } from "@/features/locations/composables/useHomeLocationSearch";

const {
  comparePreset,
  comparePreview,
  currentLocation,
  errorMessage,
  formatTemperature,
  formatWind,
  isLoading,
  isLocating,
  isSearching,
  locationErrorMessage,
  onInputBlur,
  onInputFocus,
  openComparePreset,
  openCompareCity,
  openCurrentLocation,
  openRecentCity,
  openSavedCity,
  openWorkspace,
  recentLocations,
  requestCurrentLocation,
  searchQuery,
  searchResults,
  savedCityIntelligence,
  selectFirstTip,
  selectTip,
  showTips,
  workspaceShortcutSummary,
} = useHomeLocationSearch();
</script>
