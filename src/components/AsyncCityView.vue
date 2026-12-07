<template>
  <div class="flex flex-1 flex-col overflow-x-clip pb-24 md:pb-32">
    <Transition name="banner-slide">
      <div
        v-if="resolvedLocation && !isSaved"
        class="z-20 w-full bg-brand-primary py-8 text-center text-brand-text"
      >
        <p class="text-sm font-bold tracking-[0.24em] md:text-2xl">Preview Mode / 预览模式</p>
        <p class="mt-2 text-base font-medium md:text-xl">City not saved yet / 当前城市尚未收藏</p>
      </div>
    </Transition>

    <div
      v-if="weatherData?.current"
      class="container relative z-10 pt-20 sm:pt-24"
      data-testid="city-current-panel"
    >
      <div class="mb-10 flex min-w-0 flex-col gap-6 md:flex-row md:items-end md:justify-between">
        <h1
          class="max-w-full break-words text-[clamp(3.5rem,16vw,9rem)] font-bold leading-[0.88] tracking-tighter"
        >
          {{ route.params.city }}
        </h1>
        <div class="flex min-w-0 flex-col gap-3 md:items-end">
          <div class="flex flex-wrap gap-2">
            <button
              data-testid="save-city-button"
              :aria-label="isSaved ? 'Remove saved city / 取消收藏城市' : 'Save city / 收藏城市'"
              class="swiss-btn"
              @click="toggleSaveCity"
            >
              {{ isSaved ? "Saved / 已收藏" : "Save / 收藏" }}
            </button>
            <button
              type="button"
              data-testid="open-workspace-button"
              :disabled="!canOpenWorkspace"
              :aria-label="workspaceContinuation.label"
              class="swiss-btn"
              @click="openWorkspace"
            >
              {{ workspaceContinuation.label }}
            </button>
            <button
              type="button"
              data-testid="postcard-preview-toggle"
              class="swiss-btn"
              @click="showPostcardPreview = !showPostcardPreview"
            >
              {{
                showPostcardPreview ? "Hide Postcard / 收起明信片" : "Swiss Postcard / 瑞士明信片"
              }}
            </button>
          </div>
          <p
            data-testid="workspace-journey-note"
            class="max-w-md text-xs leading-6 text-brand-muted/72 md:text-right"
          >
            {{ workspaceContinuation.description }}
          </p>
          <span v-if="isSaved" data-testid="saved-state-badge" class="swiss-kicker"
            >Persistent / 已持久保存</span
          >
        </div>
      </div>

      <PlatformPanel
        v-if="showPostcardPreview && postcardSvg"
        data-testid="postcard-preview-card"
        tone="elevated"
        class="mb-10 p-5 md:p-7"
      >
        <div
          class="flex flex-wrap items-center justify-between gap-4 border-b border-brand-primary/12 pb-4"
        >
          <div>
            <p class="swiss-kicker">Swiss Grid Weather Postcard / 瑞士网格黑白天气明信片</p>
            <p class="mt-1 text-xs text-brand-muted/70">
              Pure local vector &amp; 2× Retina PNG · 经纬度、实时气温、体感风速与日出日落弧线
            </p>
          </div>
          <div class="flex flex-wrap items-center gap-2">
            <button
              type="button"
              data-testid="postcard-export-svg"
              class="swiss-btn"
              @click="exportPostcard('svg')"
            >
              Download SVG
            </button>
            <button
              type="button"
              data-testid="postcard-export-png"
              class="rounded-full bg-brand-primary px-4 py-2.5 text-[10px] font-bold uppercase tracking-[0.24em] text-brand-text hover:opacity-85"
              @click="exportPostcard('png')"
            >
              Download PNG (2×)
            </button>
            <span
              v-if="exportNotice"
              data-testid="postcard-export-notice"
              class="text-xs text-brand-muted"
            >
              {{ exportNotice }}
            </span>
          </div>
        </div>
        <div
          class="mt-5 overflow-hidden rounded-2xl border border-brand-primary/15 [&_svg]:block [&_svg]:h-auto [&_svg]:w-full"
          v-html="postcardSvg"
        />
      </PlatformPanel>

      <div
        class="grid grid-cols-1 items-start gap-8 border-t-2 border-brand-primary/10 pt-10 md:grid-cols-12"
      >
        <div class="md:col-span-3">
          <div class="flex items-center gap-4 border-b border-brand-primary/10 pb-4">
            <i :class="`qi-${weatherData.current.icon}`" class="text-5xl leading-none" />
            <div class="min-w-0">
              <p class="swiss-kicker truncate">{{ weatherData.current.textBilingual.en }}</p>
              <p class="truncate text-4xl font-light">{{ weatherData.current.textBilingual.zh }}</p>
            </div>
          </div>
          <div class="mt-4 space-y-1.5 text-sm font-light text-brand-secondary">
            <p class="swiss-kicker">Current Condition / 当前状况</p>
            <p>Feels like: {{ formatTemperature(weatherData.current.feelsLike) }}</p>
            <p>Humidity: {{ weatherData.current.humidity }}%</p>
            <p>
              Wind: {{ weatherData.current.windDirection }}
              {{
                formatWind({
                  scale: weatherData.current.windScale,
                  speed: weatherData.current.windSpeed,
                })
              }}
            </p>
          </div>
        </div>
        <div class="flex md:col-span-6 md:justify-end md:pr-12">
          <p
            class="select-none text-[clamp(4.75rem,24vw,10rem)] font-light leading-none tracking-tighter"
          >
            {{ formatTemperature(weatherData.current.temperature) }}
          </p>
        </div>
        <div class="flex flex-col justify-end md:col-span-3">
          <p class="swiss-kicker mb-2">Location Details / 城市信息</p>
          <p class="text-lg font-light">{{ weatherData.location.province }}</p>
          <p class="mt-1 text-sm text-brand-secondary">
            Updated / 更新时间: {{ formatDateTime(weatherData.current.observationTime) }}
          </p>
          <p class="mt-1 text-sm text-brand-secondary">
            TZ / 时区: {{ weatherData.location.timezone || "--" }}
          </p>
        </div>
      </div>
    </div>

    <div v-if="weatherData?.hourly.length" class="container mt-20" data-testid="city-hourly-strip">
      <div class="mb-8 flex items-center justify-between border-b border-brand-primary/10 pb-5">
        <h2 class="text-xl font-zh-weight tracking-tight md:text-3xl">
          24 Hour Outlook / 24 小时趋势
        </h2>
        <p class="swiss-kicker hidden md:block">Next 8 points / 未来 8 个时段</p>
      </div>
      <div class="grid grid-cols-1 gap-4 sm:grid-cols-2 md:grid-cols-4 xl:grid-cols-8">
        <div
          v-for="pt in weatherData.hourly.slice(0, 8)"
          :key="pt.time"
          class="flex flex-col gap-2.5 rounded-3xl border border-brand-primary/10 bg-brand-accent/25 px-4 py-5"
        >
          <p class="swiss-kicker">{{ formatHour(pt.time) }}</p>
          <i :class="`qi-${pt.icon}`" class="text-3xl leading-none" />
          <p class="text-2xl font-light">{{ formatTemperature(pt.temperature) }}</p>
          <p class="text-xs text-brand-secondary">
            {{ pt.textBilingual.en }} · {{ pt.textBilingual.zh }}
          </p>
          <p class="swiss-kicker">Pop {{ pt.pop }}%</p>
        </div>
      </div>
    </div>

    <div v-if="weatherData?.daily.length" class="container mt-24" data-testid="city-daily-grid">
      <div class="mb-8 flex items-center justify-between border-b-2 border-brand-primary pb-5">
        <h2 class="text-xl font-zh-weight tracking-tight md:text-3xl">
          Extended Forecast / 长周期预报
        </h2>
        <p class="swiss-kicker hidden md:block">Next 7 Days / 未来 7 天</p>
      </div>
      <div
        v-for="cast in weatherData.daily"
        :key="cast.date"
        class="grid grid-cols-1 items-center gap-4 border-b border-brand-primary/10 py-6 sm:grid-cols-2 md:grid-cols-5"
      >
        <div>
          <p class="text-xl font-light">{{ formatDay(cast.date) }}</p>
          <p class="swiss-kicker mt-1">{{ cast.date }}</p>
        </div>
        <div class="flex items-center gap-3">
          <i :class="`qi-${cast.iconDay}`" class="leading-none" />
          <span>{{ cast.textDayBilingual.en }} / {{ cast.textDayBilingual.zh }}</span>
        </div>
        <div class="flex items-center gap-3">
          <i :class="`qi-${cast.iconNight}`" class="leading-none" />
          <span>{{ cast.textNightBilingual.en }} / {{ cast.textNightBilingual.zh }}</span>
        </div>
        <div class="text-sm text-brand-secondary">
          Wind {{ cast.windDirectionDay }} {{ formatWind({ scale: cast.windScaleDay }) }} ·
          {{ cast.humidity }}%
        </div>
        <div class="flex items-center gap-5 text-2xl font-light md:justify-end">
          <span>↑ {{ formatTemperature(cast.tempMax) }}</span>
          <span class="text-brand-secondary">↓ {{ formatTemperature(cast.tempMin) }}</span>
        </div>
      </div>
    </div>

    <div v-if="weatherIntelligence.cards.length" class="container mt-20">
      <PlatformPanel data-testid="city-intelligence-panel" class="p-8 md:p-10">
        <p class="swiss-kicker">Weather Intelligence / 天气研判</p>
        <p class="mt-2 text-2xl font-light tracking-tight">
          Deterministic decision-support cards derived from the normalized forecast.
        </p>
        <div class="mt-8 grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-5">
          <article
            v-for="card in weatherIntelligence.cards"
            :key="card.id"
            data-testid="city-intelligence-card"
            class="rounded-3xl border p-5"
            :class="
              card.status === 'unavailable'
                ? 'border-brand-primary/10 bg-brand-primary/5'
                : card.severity === 'high'
                  ? 'border-brand-primary/30 bg-brand-primary/12'
                  : 'border-brand-primary/12 bg-brand-accent/25'
            "
          >
            <p class="swiss-kicker">{{ card.label }}</p>
            <p class="mt-4 text-2xl font-light">{{ card.headline }}</p>
            <p class="mt-3 text-xs leading-6 text-brand-secondary">{{ card.summary }}</p>
            <p class="mt-3 text-[11px] text-brand-muted/80">{{ card.detail }}</p>
            <p
              v-if="card.status === 'unavailable'"
              data-testid="city-intelligence-fallback"
              class="swiss-chip mt-4 inline-flex"
            >
              Fallback / 已降级
            </p>
          </article>
        </div>
      </PlatformPanel>
    </div>

    <div
      v-if="weatherData?.airQuality.status === 'available' && weatherData.airQuality.data"
      class="container mt-20"
      data-testid="aqi-panel"
    >
      <PlatformPanel tone="wash" class="p-8 md:p-10">
        <div class="flex flex-col gap-6 md:flex-row md:items-end md:justify-between">
          <div>
            <p class="swiss-kicker">Air Quality / 空气质量</p>
            <p data-testid="aqi-index" class="mt-3 text-6xl font-light tracking-tighter">
              {{ weatherData.airQuality.data.aqi }}
            </p>
            <p class="mt-2 text-lg font-light">{{ weatherData.airQuality.data.category }}</p>
          </div>
          <div>
            <p class="swiss-kicker">Primary Pollutant / 首要污染物</p>
            <p class="mt-2 text-xl font-light">{{ weatherData.airQuality.data.primary }}</p>
          </div>
        </div>
        <div class="mt-8 grid grid-cols-2 gap-4 md:grid-cols-6">
          <PlatformStatRow
            v-for="p in weatherData.airQuality.data.pollutants"
            :key="p.label"
            :label="p.label"
            :value="p.value"
            tone="transparent"
            size="sm"
          />
        </div>
      </PlatformPanel>
    </div>

    <div
      v-if="weatherData?.airQuality.status === 'unavailable'"
      class="container mt-20"
      data-testid="aqi-unavailable"
    >
      <PlatformErrorState
        eyebrow="Air Quality / 空气质量"
        title="Unavailable in this session / 当前会话不可用"
        :description="weatherData.airQuality.reason || 'Air quality data unavailable.'"
        class="p-8"
      />
    </div>

    <div v-if="comfortMetrics.length" class="container mt-20" data-testid="comfort-metrics">
      <PlatformPanel class="p-8 md:p-10">
        <p class="swiss-kicker">Comfort Snapshot / 舒适度概览</p>
        <div class="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-5">
          <PlatformStatRow
            v-for="m in comfortMetrics"
            :key="m.id"
            :label="m.label"
            :value="m.value"
            :detail="m.detail"
            tone="wash"
            size="sm"
          />
        </div>
      </PlatformPanel>
    </div>

    <div
      v-if="historicalTrends.status === 'available' && historicalTrends.data.length"
      class="container mt-20"
    >
      <div class="mb-8 flex items-center justify-between border-b border-brand-primary/10 pb-5">
        <h2 class="text-xl font-zh-weight tracking-tight md:text-3xl">
          Historical Trends / 历史趋势
        </h2>
        <p class="swiss-kicker hidden md:block">Swiss SVG Charts / 声明式单色图表</p>
      </div>
      <div class="grid grid-cols-1 gap-5 xl:grid-cols-2">
        <MonochromeTrendChart
          chart-test-id="trend-chart-temperature"
          eyebrow="Temperature / 温度"
          title="High / low temperature rhythm"
          description="Historical highs (solid) and lows (dashed) on a declarative Swiss SVG grid."
          :points="historicalTrends.data"
          :series="[
            { key: 'temperatureMax', label: 'Max Temp', color: '#111111' },
            { key: 'temperatureMin', label: 'Min Temp', color: '#6b6b6b', dashed: true },
          ]"
          :reduced-motion="prefersReducedMotion"
        />
        <MonochromeTrendChart
          chart-test-id="trend-chart-climate"
          eyebrow="Precipitation / Wind"
          title="Precipitation and wind pressure"
          description="Secondary climate motion rendered as crisp vector hairlines."
          :points="historicalTrends.data"
          :series="[
            { key: 'precipitation', label: 'Precipitation', color: '#2f2f2f' },
            { key: 'windSpeed', label: 'Wind Speed', color: '#8a8a8a', dashed: true },
          ]"
          :reduced-motion="prefersReducedMotion"
        />
      </div>
    </div>

    <div
      v-if="historicalTrends.status === 'unavailable'"
      class="container mt-20"
      data-testid="trend-unavailable"
    >
      <PlatformErrorState
        eyebrow="Historical Trends / 历史趋势"
        title="Unavailable in this session / 当前会话不可用"
        :description="historicalTrends.reason"
        class="p-8"
      >
        <template #actions>
          <button type="button" class="swiss-btn" @click="retryLoadWeather">
            Retry Trends / 重试趋势
          </button>
        </template>
      </PlatformErrorState>
    </div>

    <div v-if="errorMessage" class="container pt-20">
      <PlatformErrorState
        eyebrow="Weather Data / 数据状态"
        title="Unable to load this forecast / 当前预报暂不可用"
        :description="errorMessage"
      >
        <template #actions>
          <button type="button" class="swiss-btn" @click="retryLoadWeather">
            Retry Forecast / 重试预报
          </button>
        </template>
      </PlatformErrorState>
    </div>

    <div v-if="!weatherData?.current && !errorMessage" class="container flex justify-center py-32">
      <PlatformEmptyState
        title="No data available for this region / 当前区域暂无可用数据"
        description="Try another saved city or search for a nearby location."
      />
    </div>
  </div>
</template>

<script setup lang="ts">
import MonochromeTrendChart from "@/components/charts/MonochromeTrendChart.vue";
import PlatformEmptyState from "@/components/platform/PlatformEmptyState.vue";
import PlatformErrorState from "@/components/platform/PlatformErrorState.vue";
import PlatformPanel from "@/components/platform/PlatformPanel.vue";
import PlatformStatRow from "@/components/platform/PlatformStatRow.vue";
import { useCityWeatherView } from "@/features/weather/composables/useCityWeatherView";

const {
  comfortMetrics,
  canOpenWorkspace,
  errorMessage,
  exportNotice,
  exportPostcard,
  formatDateTime,
  formatDay,
  formatHour,
  formatTemperature,
  formatWind,
  historicalTrends,
  isSaved,
  openWorkspace,
  postcardSvg,
  prefersReducedMotion,
  retryLoadWeather,
  resolvedLocation,
  route,
  showPostcardPreview,
  toggleSaveCity,
  weatherIntelligence,
  weatherData,
  workspaceContinuation,
} = useCityWeatherView();
</script>

<style scoped>
.banner-slide-enter-active,
.banner-slide-leave-active {
  transition:
    max-height 0.22s ease,
    opacity 0.22s ease;
  max-height: 200px;
  overflow: hidden;
}
.banner-slide-enter-from,
.banner-slide-leave-to {
  max-height: 0;
  opacity: 0;
}
</style>
