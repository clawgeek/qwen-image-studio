<script setup lang="ts">
import { useStudio } from '../stores/studio';

const store = useStudio();
</script>

<template>
  <div class="toasts">
    <TransitionGroup name="toast">
      <div v-for="toast in store.toasts" :key="toast.id" class="toast" :class="toast.kind">
        <span class="mark" />
        {{ toast.message }}
      </div>
    </TransitionGroup>
  </div>
</template>

<style scoped>
.toasts {
  position: fixed;
  left: 50%;
  bottom: 28px;
  transform: translateX(-50%);
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 8px;
  z-index: 90;
  pointer-events: none;
}

.toast {
  display: flex;
  align-items: center;
  gap: 8px;
  max-width: 460px;
  padding: 9px 14px;
  border-radius: 10px;
  font-size: 12.5px;
  color: var(--text);
  background: rgba(22, 22, 34, 0.96);
  border: 1px solid var(--line-strong);
  box-shadow: 0 18px 40px -18px rgba(0, 0, 0, 0.9);
  backdrop-filter: blur(10px);
}

.mark {
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background: var(--accent-soft);
}

.toast.success .mark {
  background: var(--ok);
}

.toast.error .mark {
  background: var(--err);
}

.toast-enter-active,
.toast-leave-active {
  transition: all 0.22s ease;
}

.toast-enter-from,
.toast-leave-to {
  opacity: 0;
  transform: translateY(8px);
}
</style>
