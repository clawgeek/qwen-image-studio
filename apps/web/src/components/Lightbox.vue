<script setup lang="ts">
import { onBeforeUnmount, onMounted } from 'vue';
import { Download, X } from 'lucide-vue-next';
import { useStudio } from '../stores/studio';

const store = useStudio();

const onKey = (event: KeyboardEvent) => {
  if (event.key === 'Escape') store.lightbox = null;
};

onMounted(() => window.addEventListener('keydown', onKey));
onBeforeUnmount(() => window.removeEventListener('keydown', onKey));
</script>

<template>
  <Transition name="fade">
    <div v-if="store.lightbox" class="lightbox" @click.self="store.lightbox = null">
      <div class="bar">
        <span>{{ store.lightbox.width }} × {{ store.lightbox.height }} px</span>
        <div class="ops">
          <button class="icon-btn" title="下载" @click="store.download(store.lightbox, store.currentTask)">
            <Download :size="15" />
          </button>
          <button class="icon-btn" title="关闭" @click="store.lightbox = null"><X :size="16" /></button>
        </div>
      </div>
      <img :src="store.lightbox.url" alt="预览" />
    </div>
  </Transition>
</template>

<style scoped>
.lightbox {
  position: fixed;
  inset: 0;
  z-index: 100;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 12px;
  padding: 32px;
  background: rgba(4, 4, 8, 0.9);
  backdrop-filter: blur(8px);
}

.bar {
  display: flex;
  align-items: center;
  gap: 16px;
  font-size: 11.5px;
  color: var(--text-faint);
}

.ops {
  display: flex;
  gap: 4px;
}

img {
  max-width: 92vw;
  max-height: 82vh;
  border-radius: 10px;
  box-shadow: 0 30px 80px -30px rgba(0, 0, 0, 0.95);
}

.fade-enter-active,
.fade-leave-active {
  transition: opacity 0.2s ease;
}

.fade-enter-from,
.fade-leave-to {
  opacity: 0;
}
</style>
