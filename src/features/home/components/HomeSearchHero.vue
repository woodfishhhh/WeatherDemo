<template>
  <div class="group relative my-10 w-full sm:my-16 md:my-24">
    <div class="pointer-events-none relative mb-8 -ml-1 select-none overflow-hidden sm:-ml-4">
      <BilingualStack
        en="Forecast"
        zh="气象探索"
        wrapper-class="absolute left-1 top-0 z-10 sm:left-4 md:-top-12"
        en-class="text-[10px] md:text-xs uppercase tracking-[0.4em] font-medium text-brand-muted/60"
        zh-class="text-sm md:text-base font-zh-weight tracking-[0.1em]"
      />
      <h1
        class="block max-w-full overflow-hidden text-ellipsis pt-8 text-[clamp(4.5rem,22vw,11.25rem)] font-bold uppercase leading-[0.8] tracking-tighter opacity-90 md:pt-0 md:text-[180px]"
      >
        FORECAST.
      </h1>
    </div>

    <div
      class="relative mt-10 w-full border-t-2 border-brand-primary pt-6 sm:pt-8 md:ml-auto md:mt-12 md:w-3/4 lg:w-2/3"
    >
      <div class="flex w-full flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <input
          v-model="searchQuery"
          data-testid="home-search-input"
          type="text"
          placeholder="SEARCH LOCATION"
          aria-label="Search location"
          class="w-full min-w-0 bg-transparent text-2xl font-medium uppercase leading-none tracking-tight placeholder:text-brand-muted/30 focus:outline-none sm:text-3xl md:text-4xl lg:text-5xl"
          @focus="emit('focus-input')"
          @blur="emit('blur-input')"
          @keydown.enter.prevent="emit('select-first-tip')"
        />
        <BilingualStack
          :en="isSearching ? 'Locating...' : 'Search ↗'"
          :zh="isSearching ? '定位中...' : '搜索'"
          :class="[
            'shrink-0 self-start text-brand-secondary/80 sm:self-auto',
            isSearching && 'animate-pulse',
          ]"
          en-class="text-xs uppercase tracking-widest"
          zh-class="text-xs opacity-60 text-right"
        />
      </div>

      <transition name="fade">
        <ul
          v-if="showTips && searchResults.length"
          data-testid="search-results"
          class="absolute left-0 right-0 top-full z-30 mt-6 max-h-[60vh] overflow-y-auto overflow-x-hidden border-y-2 border-brand-primary bg-surface py-4 shadow-2xl md:mt-8"
        >
          <li
            v-for="tip in searchResults"
            :key="tip.id"
            data-testid="search-result-item"
            class="flex cursor-pointer flex-col items-start gap-3 border-b border-brand-primary/10 px-5 py-5 transition-colors last:border-0 hover:bg-brand-primary hover:text-brand-text sm:px-8 sm:py-6 md:flex-row md:items-center md:justify-between md:px-10 md:py-7"
            @mousedown.prevent="emit('select-tip', tip)"
          >
            <BilingualStack
              :en="tip.name"
              :zh="tip.name"
              as="span"
              wrapper-class="flex min-w-0 max-w-full flex-col-reverse md:flex-row md:items-baseline md:gap-4"
              en-class="truncate text-2xl sm:text-4xl md:text-5xl font-semibold tracking-tighter uppercase"
              zh-class="truncate text-lg sm:text-xl md:text-2xl font-zh-weight opacity-60"
            />
            <BilingualStack
              :en="tip.province || tip.name"
              :zh="tip.district ? `${tip.province} — ${tip.district}` : tip.province"
              as="span"
              wrapper-class="flex min-w-0 max-w-full flex-col items-start md:items-end"
              en-class="truncate text-xs sm:text-sm md:text-base uppercase tracking-[0.2em] opacity-70 font-light"
              zh-class="truncate text-xs sm:text-sm font-zh-weight opacity-60"
            />
          </li>
        </ul>
      </transition>

      <BilingualStack
        v-if="errorMessage"
        data-testid="search-error"
        en="System Error"
        :zh="errorMessage"
        wrapper-class="mt-10"
        en-class="text-xs text-red-500 uppercase font-bold tracking-[0.2em]"
        zh-class="text-sm text-red-400 mt-2"
      />
      <BilingualStack
        v-if="!isSearching && !isLoading && !searchResults.length && searchQuery.trim()"
        en="Location Uncharted"
        zh="未找到该位置"
        wrapper-class="mt-10"
        en-class="text-xs text-brand-muted/60 uppercase tracking-[0.2em] font-medium"
        zh-class="text-sm text-brand-muted/40 mt-2"
      />
    </div>

    <div v-show="!searchQuery" data-testid="home-popular-cities-mobile" class="mt-10 md:hidden">
      <p class="swiss-kicker mb-4">Popular Cities / 热门城市</p>
      <div class="no-scrollbar -mx-4 overflow-x-auto px-4 pb-2">
        <div class="flex w-max gap-3 pr-4">
          <button
            v-for="city in POPULAR_CITIES"
            :key="`m-${city.id}`"
            type="button"
            class="flex min-w-[10rem] flex-col items-start rounded-[1.5rem] border border-brand-primary/10 bg-brand-accent/10 px-4 py-4 text-left hover:border-brand-primary/30"
            @mousedown.prevent="emit('select-tip', city as unknown as LocationRecord)"
          >
            <span class="truncate text-lg font-medium tracking-tight">{{ city.name }}</span>
            <span class="swiss-kicker mt-1 truncate">{{ city.enName }}</span>
            <span class="mt-2 truncate text-xs font-zh-weight text-brand-secondary/80">
              {{ city.province }}
            </span>
          </button>
        </div>
      </div>
    </div>

    <div
      v-show="!searchQuery"
      class="marquee-shell mask-edges relative left-1/2 z-0 mt-16 hidden w-[100vw] -translate-x-1/2 overflow-hidden pb-4 pt-6 md:block"
    >
      <div class="flex flex-col gap-6 opacity-80 transition-opacity hover:opacity-100">
        <div
          v-for="row in ['zh', 'en'] as const"
          :key="row"
          class="marquee-track flex w-max items-center"
          :class="row === 'en' ? 'marquee-track--reverse -mt-4' : ''"
        >
          <button
            v-for="(city, i) in repeatedCities"
            :key="`${row}-${i}`"
            type="button"
            class="cursor-pointer px-10 py-2 opacity-40 transition-opacity hover:opacity-100"
            @mousedown.prevent="emit('select-tip', city as unknown as LocationRecord)"
          >
            <span
              class="whitespace-nowrap text-brand-primary"
              :class="
                row === 'zh'
                  ? 'text-2xl sm:text-3xl md:text-4xl font-light tracking-[0.4em]'
                  : 'text-xs sm:text-sm md:text-base uppercase tracking-[0.6em] font-medium'
              "
            >
              {{ row === "zh" ? city.name : city.enName }}
            </span>
          </button>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import BilingualStack from "@/components/BilingualStack.vue";
import type { LocationRecord } from "@/features/weather/types";

const searchQuery = defineModel<string>({ required: true });
defineProps<{
  errorMessage: string;
  isLoading: boolean;
  isSearching: boolean;
  searchResults: LocationRecord[];
  showTips: boolean;
}>();
const emit = defineEmits<{
  (e: "blur-input" | "focus-input" | "select-first-tip"): void;
  (e: "select-tip", tip: LocationRecord): void;
}>();

const POPULAR_CITIES = (
  "101010100:北京:Beijing:北京市;101020100:上海:Shanghai:上海市;101280101:广州:Guangzhou:广东省;" +
  "101280601:深圳:Shenzhen:广东省;101270101:成都:Chengdu:四川省;101040100:重庆:Chongqing:重庆市;" +
  "101210101:杭州:Hangzhou:浙江省;101200101:武汉:Wuhan:湖北省;101110101:西安:Xi'an:陕西省;" +
  "101190401:苏州:Suzhou:江苏省;101190101:南京:Nanjing:江苏省;101240101:南昌:Nanchang:江西省"
)
  .split(";")
  .map((s) => {
    const [id, name, enName, province] = s.split(":");
    return { id: id!, name: name!, enName: enName!, province: province! };
  });
const repeatedCities = [...POPULAR_CITIES, ...POPULAR_CITIES];
</script>

<style scoped>
.mask-edges {
  mask-image: linear-gradient(to right, transparent, black 15%, black 85%, transparent);
  -webkit-mask-image: linear-gradient(to right, transparent, black 15%, black 85%, transparent);
}
.marquee-track {
  will-change: transform;
  animation: marquee-scroll 48s linear infinite;
}
.marquee-track--reverse {
  animation-direction: reverse;
  animation-duration: 56s;
}
.marquee-shell:hover .marquee-track {
  animation-play-state: paused;
}
:global(html[data-motion="reduced"]) .marquee-track {
  animation: none;
}
@keyframes marquee-scroll {
  from {
    transform: translate3d(0, 0, 0);
  }
  to {
    transform: translate3d(-50%, 0, 0);
  }
}
.fade-enter-active,
.fade-leave-active {
  transition:
    opacity 0.2s ease,
    transform 0.2s ease;
}
.fade-enter-from,
.fade-leave-to {
  opacity: 0;
  transform: translateY(-8px);
}
</style>
