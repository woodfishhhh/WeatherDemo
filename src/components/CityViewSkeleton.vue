<template>
  <div class="container animate-pulse pt-28 pb-24 space-y-12">
    <div class="h-24 w-2/3 rounded-2xl bg-brand-primary/10"></div>
    <div class="grid grid-cols-1 gap-6 md:grid-cols-3">
      <div class="h-44 rounded-3xl bg-brand-primary/10"></div>
      <div class="h-44 rounded-3xl bg-brand-primary/10 md:col-span-2"></div>
    </div>
    <div class="grid grid-cols-2 gap-4 md:grid-cols-4">
      <div v-for="i in 4" :key="i" class="h-32 rounded-3xl bg-brand-primary/10"></div>
    </div>
  </div>
</template>
