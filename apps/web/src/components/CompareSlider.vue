<script setup lang="ts">
import { onBeforeUnmount, ref } from 'vue';
import { MoveHorizontal } from 'lucide-vue-next';

const props = defineProps<{
  before: string;
  after: string;
  aspect: number;
}>();

const pos = ref(52);
const dragging = ref(false);
const root = ref<HTMLElement | null>(null);

const update = (clientX: number) => {
  if (!root.value) return;
  const rect = root.value.getBoundingClientRect();
  const next = ((clientX - rect.left) / rect.width) * 100;
  pos.value = Math.min(100, Math.max(0, next));
};

const start = (event: PointerEvent) => {
  dragging.value = true;
  update(event.clientX);
  window.addEventListener('pointermove', move);
  window.addEventListener('pointerup', stop);
};

const move = (event: PointerEvent) => {
  if (!dragging.value) return;
  update(event.clientX);
};

const stop = () => {
  dragging.value = false;
  window.removeEventListener('pointermove', move);
  window.removeEventListener('pointerup', stop);
};

const reset = () => {
  pos.value = 52;
};

onBeforeUnmount(stop);
</script>

<template>
  <div
    ref="root"
    class="compare"
    :class="{ dragging }"
    :style="{ aspectRatio: String(props.aspect) }"
    @pointerdown.prevent="start"
    @dblclick="reset"
  >
    <img class="layer after" :src="props.after" alt="编辑结果" draggable="false" />
    <img
      class="layer before"
      :src="props.before"
      alt="原图"
      draggable="false"
      :style="{ clipPath: `inset(0 ${100 - pos}% 0 0)` }"
    />

    <span class="badge left">原图</span>
    <span class="badge right">编辑后</span>

    <div class="divider" :style="{ left: `${pos}%` }">
      <div class="handle">
        <MoveHorizontal :size="14" />
      </div>
    </div>
  </div>
</template>

<style scoped>
.compare {
  position: relative;
  width: 100%;
  max-height: 100%;
  border-radius: 14px;
  overflow: hidden;
  background: #08080f;
  cursor: ew-resize;
  touch-action: none;
  user-select: none;
  box-shadow: inset 0 0 0 1px var(--line);
}

.layer {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  object-fit: cover;
  display: block;
}

.badge {
  position: absolute;
  top: 10px;
  padding: 3px 8px;
  border-radius: 6px;
  font-size: 10.5px;
  letter-spacing: 0.04em;
  color: rgba(255, 255, 255, 0.86);
  background: rgba(8, 8, 14, 0.6);
  border: 1px solid rgba(255, 255, 255, 0.12);
  backdrop-filter: blur(6px);
  pointer-events: none;
}

.badge.left {
  left: 10px;
}

.badge.right {
  right: 10px;
}

.divider {
  position: absolute;
  top: 0;
  bottom: 0;
  width: 2px;
  background: rgba(255, 255, 255, 0.85);
  transform: translateX(-1px);
  pointer-events: none;
  box-shadow: 0 0 18px rgba(0, 0, 0, 0.5);
}

.handle {
  position: absolute;
  top: 50%;
  left: 50%;
  display: grid;
  place-items: center;
  width: 34px;
  height: 34px;
  border-radius: 50%;
  color: #14141f;
  background: #fff;
  transform: translate(-50%, -50%);
  box-shadow: 0 6px 20px rgba(0, 0, 0, 0.45);
  transition: transform 0.16s ease;
}

.compare.dragging .handle {
  transform: translate(-50%, -50%) scale(1.08);
}
</style>
