<script setup lang="ts">
import { computed, ref } from 'vue';
import {
  Clock3,
  Download,
  Image as ImageIcon,
  ImagePlus,
  Layers3,
  Loader2,
  Maximize2,
  RotateCcw,
  Sparkles,
  Trash2,
  Wand2,
  X
} from 'lucide-vue-next';
import { useStudio } from '../stores/studio';
import { ASPECT_OPTIONS, STATUS_TEXT } from '../types';
import CompareSlider from './CompareSlider.vue';

const store = useStudio();
const fileInput = ref<HTMLInputElement | null>(null);
const compareMode = ref(true);

const task = computed(() => store.currentTask);
const output = computed(() => store.currentOutput);
const beforeImage = computed(() => task.value?.inputs[0]?.url ?? '');
const aspect = computed(
  () => ASPECT_OPTIONS.find((option) => option.value === task.value?.aspectRatio)?.ratio ?? 1
);
const isRunning = computed(() => task.value?.status === 'running' || task.value?.status === 'queued');
const showCompare = computed(() => compareMode.value && !!output.value && !!beforeImage.value);

const duration = computed(() => {
  if (!task.value?.durationMs) return '';
  return `${(task.value.durationMs / 1000).toFixed(1)}s`;
});

const quickStart = (preset: string) => {
  store.prompt = preset;
  if (!store.inputs.length) fileInput.value?.click();
};

const onPick = async (event: Event) => {
  const target = event.target as HTMLInputElement;
  if (target.files?.length) await store.addFiles(target.files);
  target.value = '';
};
</script>

<template>
  <section class="panel stage-panel">
    <header class="stage-head">
      <div class="stage-title">
        <template v-if="task">
          <span class="status-pill" :class="task.status">
            <Loader2 v-if="isRunning" :size="12" class="spin" />
            <span v-else class="status-dot" />
            {{ STATUS_TEXT[task.status] }}
          </span>
          <p class="prompt" :title="task.prompt">{{ task.prompt }}</p>
        </template>
        <template v-else>
          <span class="status-pill idle"><span class="status-dot" />待创作</span>
          <p class="prompt muted">还没有结果，先在左侧上传参考图并输入编辑指令</p>
        </template>
      </div>

      <div class="stage-meta">
        <span v-if="task" class="tag-pill">{{ task.aspectRatio }}</span>
        <span v-if="task" class="tag-pill">{{ task.quality === 'hd' ? '高清' : '标准' }}</span>
        <span v-if="duration" class="tag-pill"><Clock3 :size="12" /> {{ duration }}</span>
        <span v-if="task?.seed !== null && task" class="tag-pill">seed {{ task.seed }}</span>
      </div>

      <div class="stage-actions">
        <button
          v-if="output && beforeImage"
          class="ghost-btn"
          :class="{ on: compareMode }"
          title="前后对比"
          @click="compareMode = !compareMode"
        >
          <Layers3 :size="14" />
          对比
        </button>
        <button v-if="output" class="ghost-btn" title="查看原图" @click="store.lightbox = output">
          <Maximize2 :size="14" />
        </button>
        <button v-if="output" class="ghost-btn" title="下载" @click="store.download(output, task)">
          <Download :size="14" />
        </button>
        <button v-if="output" class="ghost-btn" title="用作参考图" @click="store.useAsReference(output)">
          <ImagePlus :size="14" />
        </button>
        <button
          v-if="task && !isRunning"
          class="ghost-btn"
          title="用相同参数重新生成"
          @click="store.retryTask(task)"
        >
          <RotateCcw :size="14" />
        </button>
        <button v-if="task && isRunning" class="ghost-btn danger" title="取消任务" @click="store.cancelTask(task)">
          <X :size="14" />
        </button>
        <button v-if="task && !isRunning" class="ghost-btn danger" title="删除记录" @click="store.removeTask(task)">
          <Trash2 :size="14" />
        </button>
      </div>
    </header>

    <div class="stage-body">
      <div v-if="output && showCompare" class="canvas" :style="{ '--ar': String(aspect) }">
        <CompareSlider :before="beforeImage" :after="output.url" :aspect="aspect" />
      </div>

      <div v-else-if="output" class="canvas single">
        <img :src="output.url" alt="编辑结果" @click="store.lightbox = output" />
      </div>

      <div v-else-if="isRunning" class="canvas generating">
        <img v-if="task?.inputs[0]" class="blurred" :src="task.inputs[0].url" alt="" />
        <div class="gen-overlay">
          <div class="ring">
            <svg viewBox="0 0 120 120">
              <circle cx="60" cy="60" r="52" class="track" />
              <circle
                cx="60"
                cy="60"
                r="52"
                class="progress"
                :style="{ strokeDashoffset: 327 - (327 * (task?.progress ?? 0)) / 100 }"
              />
            </svg>
            <span>{{ task?.progress ?? 0 }}%</span>
          </div>
          <p class="gen-note">{{ task?.note || '排队中' }}</p>
          <p class="gen-sub">{{ task?.status === 'queued' ? '前方任务完成后自动开始' : '扩散去噪 · 保留主体一致性' }}</p>
          <button class="ghost-btn" @click="task && store.cancelTask(task)">
            <X :size="13" />
            取消任务
          </button>
        </div>
      </div>

      <div v-else class="empty">
        <div class="orb">
          <Wand2 :size="26" />
        </div>
        <h3>上传一张图，说出你想怎么改</h3>
        <p>
          Qwen-Image-Edit-2511 支持主体一致性编辑、多图合成、材质替换、视角生成与几何标注。
          <br />
          左侧上传参考图后，选择一个示例指令快速开始。
        </p>
        <div class="quick">
          <button
            v-for="preset in (store.meta?.presets ?? []).slice(0, 3)"
            :key="preset"
            @click="quickStart(preset)"
          >
            <Sparkles :size="12" />
            {{ preset }}
          </button>
        </div>
        <button class="primary-btn" @click="fileInput?.click()">
          <ImageIcon :size="15" />
          上传参考图
        </button>
        <input ref="fileInput" type="file" accept="image/png,image/jpeg,image/webp" multiple hidden @change="onPick" />
      </div>
    </div>

    <footer class="stage-foot">
      <div v-if="task && task.outputs.length > 1" class="thumbs">
        <button
          v-for="(item, index) in task.outputs"
          :key="item.id"
          class="thumb"
          :class="{ active: index === store.outputIndex }"
          @click="store.outputIndex = index"
        >
          <img :src="item.url" :alt="`结果 ${index + 1}`" />
        </button>
      </div>
      <div class="foot-meta">
        <span v-if="output">{{ output.width }} × {{ output.height }} px · {{ (output.bytes / 1024).toFixed(0) }} KB</span>
        <span v-else>拖动画布中的分割线可对比原图与编辑结果</span>
        <span v-if="task">任务 {{ task.id }}</span>
      </div>
    </footer>
  </section>
</template>

<style scoped>
.stage-panel {
  display: flex;
  flex-direction: column;
  min-height: 0;
  overflow: hidden;
}

.stage-head {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 12px 16px;
  border-bottom: 1px solid var(--line);
}

.stage-title {
  display: flex;
  align-items: center;
  gap: 10px;
  min-width: 0;
  flex: 1;
}

.status-pill {
  flex: none;
  display: inline-flex;
  align-items: center;
  gap: 5px;
  height: 23px;
  padding: 0 9px;
  border-radius: 99px;
  font-size: 11px;
  border: 1px solid var(--line);
  color: var(--text-dim);
  background: rgba(255, 255, 255, 0.04);
}

.status-pill.running,
.status-pill.queued {
  color: #ffd8a8;
  border-color: rgba(255, 179, 92, 0.32);
  background: rgba(255, 179, 92, 0.12);
}

.status-pill.succeeded {
  color: #9df3cd;
  border-color: rgba(61, 220, 151, 0.3);
  background: rgba(61, 220, 151, 0.1);
}

.status-pill.failed {
  color: #ffc0c6;
  border-color: rgba(255, 107, 122, 0.3);
  background: rgba(255, 107, 122, 0.1);
}

.status-dot {
  width: 5px;
  height: 5px;
  border-radius: 50%;
  background: currentColor;
}

.prompt {
  margin: 0;
  font-size: 12.5px;
  color: var(--text);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.prompt.muted {
  color: var(--text-faint);
}

.stage-meta {
  display: flex;
  align-items: center;
  gap: 6px;
}

.stage-actions {
  display: flex;
  align-items: center;
  gap: 2px;
}

.ghost-btn.on {
  color: var(--text);
  background: rgba(123, 108, 255, 0.18);
}

.ghost-btn.danger:hover {
  color: var(--err);
  background: rgba(255, 107, 122, 0.12);
}

.stage-body {
  flex: 1;
  min-height: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 18px;
  background:
    radial-gradient(600px 300px at 50% 0%, rgba(123, 108, 255, 0.07), transparent 70%),
    rgba(5, 5, 10, 0.35);
}

.canvas {
  width: 100%;
  height: 100%;
  display: flex;
  align-items: center;
  justify-content: center;
}

.canvas :deep(.compare) {
  width: min(100%, calc((100vh - 248px) * var(--ar, 1)));
  height: auto;
  max-height: 100%;
}

.canvas.single img {
  max-width: 100%;
  max-height: 100%;
  border-radius: 14px;
  object-fit: contain;
  cursor: zoom-in;
  box-shadow: inset 0 0 0 1px var(--line);
}

.generating {
  position: relative;
  overflow: hidden;
  border-radius: 14px;
}

.generating .blurred {
  width: 100%;
  height: 100%;
  object-fit: cover;
  filter: blur(18px) saturate(0.85) brightness(0.55);
  transform: scale(1.05);
}

.gen-overlay {
  position: absolute;
  inset: 0;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 4px;
  background: radial-gradient(circle at 50% 45%, rgba(12, 12, 22, 0.55), rgba(6, 6, 12, 0.88));
}

.ring {
  position: relative;
  width: 104px;
  height: 104px;
  margin-bottom: 6px;
}

.ring svg {
  width: 100%;
  height: 100%;
  transform: rotate(-90deg);
}

.ring circle {
  fill: none;
  stroke-width: 5;
  stroke-linecap: round;
}

.ring .track {
  stroke: rgba(255, 255, 255, 0.09);
}

.ring .progress {
  stroke: url(#none);
  stroke: var(--accent-soft);
  stroke-dasharray: 327;
  transition: stroke-dashoffset 0.6s ease;
  filter: drop-shadow(0 0 8px rgba(157, 141, 255, 0.6));
}

.ring span {
  position: absolute;
  inset: 0;
  display: grid;
  place-items: center;
  font-size: 19px;
  font-weight: 600;
  font-variant-numeric: tabular-nums;
}

.gen-note {
  margin: 0;
  font-size: 13.5px;
  font-weight: 550;
}

.gen-sub {
  margin: 0 0 10px;
  font-size: 11.5px;
  color: var(--text-faint);
}

.empty {
  display: flex;
  flex-direction: column;
  align-items: center;
  text-align: center;
  padding: 12px 24px;
  max-width: 600px;
}

.orb {
  display: grid;
  place-items: center;
  width: 66px;
  height: 66px;
  margin-bottom: 16px;
  border-radius: 22px;
  color: #fff;
  background: linear-gradient(140deg, rgba(111, 91, 255, 0.9), rgba(255, 110, 199, 0.75));
  box-shadow: 0 22px 48px -22px rgba(123, 108, 255, 0.95);
}

.empty h3 {
  margin: 0 0 8px;
  font-size: 17px;
  font-weight: 600;
  letter-spacing: 0.01em;
}

.empty p {
  margin: 0 0 16px;
  font-size: 12px;
  line-height: 1.85;
  color: var(--text-dim);
}

.quick {
  display: flex;
  flex-wrap: wrap;
  justify-content: center;
  gap: 6px;
  margin-bottom: 18px;
}

.quick button {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  max-width: 240px;
  padding: 6px 10px;
  border-radius: 8px;
  font-size: 11.5px;
  color: var(--text-dim);
  border: 1px solid var(--line);
  background: rgba(255, 255, 255, 0.03);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.quick button:hover {
  color: var(--text);
  border-color: rgba(157, 141, 255, 0.5);
  background: rgba(123, 108, 255, 0.12);
}

.empty .primary-btn {
  height: 40px;
  padding: 0 18px;
}

.stage-foot {
  display: flex;
  align-items: center;
  gap: 14px;
  padding: 10px 16px;
  border-top: 1px solid var(--line);
  min-height: 54px;
}

.thumbs {
  display: flex;
  gap: 6px;
}

.thumb {
  width: 38px;
  height: 38px;
  border-radius: 8px;
  overflow: hidden;
  border: 1px solid var(--line);
  opacity: 0.6;
  transition: all 0.16s ease;
}

.thumb img {
  width: 100%;
  height: 100%;
  object-fit: cover;
  display: block;
}

.thumb.active {
  opacity: 1;
  border-color: var(--accent-soft);
  box-shadow: 0 0 0 2px rgba(123, 108, 255, 0.24);
}

.foot-meta {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex: 1;
  font-size: 10.5px;
  color: var(--text-faint);
  gap: 12px;
}

.spin {
  animation: spin 0.9s linear infinite;
}

@media (max-width: 1080px) {
  .stage-panel {
    min-height: 70vh;
  }

  .stage-meta {
    display: none;
  }
}
</style>
