<template>
  <main class="container relative z-10 flex min-h-screen flex-col items-start justify-center py-32">
    <p class="text-xs uppercase tracking-[0.4em] text-brand-muted/70">404 // Route Uncharted</p>
    <h1 class="mt-4 text-6xl md:text-8xl font-bold tracking-tighter">Page Missing / 页面未找到</h1>
    <p class="mt-6 max-w-xl text-base text-brand-muted/75">
      The requested coordinate does not exist in this weather studio.
    </p>
    <RouterLink
      :to="{ name: 'home' }"
      class="mt-10 rounded-full border border-brand-primary/25 px-7 py-3 text-xs uppercase tracking-[0.3em] font-bold hover:bg-brand-primary hover:text-brand-text transition-colors"
    >
      Return Home / 返回首页
    </RouterLink>
  </main>
</template>

<script setup lang="ts">
import { RouterLink } from "vue-router";
</script>
