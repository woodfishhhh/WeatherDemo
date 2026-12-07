<template>
  <Teleport to="body">
    <Transition name="modal-outer">
      <div
        v-show="show"
        class="fixed inset-0 z-50 flex items-center justify-center bg-black/80 px-4 backdrop-blur-md"
        @click.self="emit('close-modal')"
      >
        <div
          class="relative w-full max-w-2xl border border-brand-primary/20 bg-surface p-8 text-surface-text shadow-2xl"
        >
          <slot />
          <button
            type="button"
            aria-label="Close dialog"
            @click="emit('close-modal')"
            class="mt-6 rounded-full border border-brand-primary/25 px-6 py-2.5 text-xs uppercase tracking-[0.28em] font-bold hover:bg-brand-primary hover:text-brand-text transition-colors"
          >
            Close / 关闭
          </button>
        </div>
      </div>
    </Transition>
  </Teleport>
</template>

<script setup lang="ts">
defineProps<{ show: boolean }>();
const emit = defineEmits<{ (event: "close-modal"): void }>();
</script>

<style scoped>
.modal-outer-enter-active,
.modal-outer-leave-active {
  transition: opacity 0.2s ease;
}
.modal-outer-enter-from,
.modal-outer-leave-to {
  opacity: 0;
}
</style>
