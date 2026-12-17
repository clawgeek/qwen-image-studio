<script setup lang="ts">
import { computed } from 'vue';
import { Boxes, Github, Sparkles } from 'lucide-vue-next';
import { useStudio } from '../stores/studio';

const store = useStudio();

const providerLabel = computed(() => store.meta?.provider.label ?? '连接中');
const providerHint = computed(() =>
  store.meta?.provider.mode === 'mock'
    ? '当前为本地模拟推理（无 GPU 也能跑通全流程）。在 .env 里填 AISTUDIO_TOKEN 与 AISTUDIO_BASE_URL 后重启即可切换到 AI Studio 星河社区的真实 Qwen-Image-Edit-2511 服务。'
    : `已连接：${store.meta?.provider.endpoint ?? ''}`
);
const succeeded = computed(() => store.tasks.filter((task) => task.status === 'succeeded').length);
const failed = computed(() => store.tasks.filter((task) => task.status === 'failed').length);
</script>

<template>
  <header class="topbar">
    <div class="brand">
      <div class="logo">
        <Sparkles :size="19" />
      </div>
      <div class="brand-text">
        <h1>Qwen Image Studio</h1>
        <p>Qwen-Image-Edit-2511 · 图片编辑工作台</p>
      </div>
    </div>

    <div class="status">
      <span class="tag-pill provider" :title="providerHint">
        <span class="dot" :class="{ busy: store.meta?.provider.mode === 'mock' }" />
        {{ providerLabel }}
        <em v-if="store.meta?.provider.mode === 'mock'">Mock</em>
      </span>
      <span class="tag-pill">
        <Boxes :size="13" />
        队列 {{ store.activeTasks.length }} / {{ store.meta?.provider.concurrency ?? 1 }}
      </span>
    </div>

    <div class="metrics">
      <div class="metric">
        <span>生成成功</span>
        <b>{{ succeeded }}</b>
      </div>
      <div class="metric">
        <span>失败</span>
        <b :class="{ danger: failed > 0 }">{{ failed }}</b>
      </div>
      <a class="ghost-btn" href="/api/meta" target="_blank" rel="noreferrer">
        <Github :size="14" />
        API
      </a>
    </div>
  </header>
</template>

<style scoped>
.topbar {
  display: flex;
  align-items: center;
  gap: 20px;
  height: 66px;
  padding: 0 22px;
  flex: none;
}

.brand {
  display: flex;
  align-items: center;
  gap: 12px;
  min-width: 280px;
}

.logo {
  display: grid;
  place-items: center;
  width: 38px;
  height: 38px;
  border-radius: 12px;
  color: #fff;
  background: linear-gradient(140deg, #6f5bff, #a75bff 55%, #ff6ec7 130%);
  box-shadow: 0 12px 26px -14px rgba(123, 108, 255, 0.95);
}

.brand-text h1 {
  margin: 0;
  font-size: 15.5px;
  font-weight: 650;
  letter-spacing: 0.01em;
}

.brand-text p {
  margin: 1px 0 0;
  font-size: 11.5px;
  color: var(--text-faint);
}

.status {
  display: flex;
  align-items: center;
  gap: 8px;
  flex: 1;
}

.provider em {
  font-style: normal;
  font-size: 10px;
  padding: 1px 5px;
  border-radius: 4px;
  color: #0b0b12;
  background: var(--warn);
  font-weight: 700;
  letter-spacing: 0.04em;
}

.metrics {
  display: flex;
  align-items: center;
  gap: 18px;
}

.metric {
  display: flex;
  align-items: baseline;
  gap: 6px;
  font-size: 11.5px;
  color: var(--text-faint);
}

.metric b {
  font-size: 14px;
  color: var(--text);
  font-weight: 600;
}

.metric b.danger {
  color: var(--err);
}

@media (max-width: 1080px) {
  .topbar {
    height: auto;
    padding: 14px 16px;
    flex-wrap: wrap;
    gap: 12px;
  }

  .status {
    order: 3;
    flex-basis: 100%;
  }

  .metrics {
    margin-left: auto;
  }
}
</style>
