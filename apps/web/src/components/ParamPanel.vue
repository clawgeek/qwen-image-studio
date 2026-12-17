<script setup lang="ts">
import { computed, ref } from 'vue';
import { ChevronDown, Dices, ImagePlus, Layers, Loader2, Lock, LockOpen, Plus, Sparkles, Trash2, X } from 'lucide-vue-next';
import { useStudio } from '../stores/studio';
import { ASPECT_OPTIONS } from '../types';

const store = useStudio();
const fileInput = ref<HTMLInputElement | null>(null);
const advancedOpen = ref(false);
const maxInputs = computed(() => store.meta?.limits.maxInputs ?? 3);
const slots = computed(() => Array.from({ length: maxInputs.value }, (_, index) => index));
const canAdd = computed(() => store.inputs.length < maxInputs.value);

const openPicker = () => fileInput.value?.click();

const onPick = async (event: Event) => {
  const target = event.target as HTMLInputElement;
  if (target.files?.length) await store.addFiles(target.files);
  target.value = '';
};

const onDrop = async (event: DragEvent) => {
  store.dragActive = false;
  if (event.dataTransfer?.files?.length) await store.addFiles(event.dataTransfer.files);
};

const changeCount = (delta: number) => {
  const max = store.meta?.limits.maxCount ?? 4;
  store.count = Math.min(max, Math.max(1, store.count + delta));
};
</script>

<template>
  <aside class="panel param-panel">
    <div class="panel-head">
      <h2>创作参数</h2>
      <button class="ghost-btn" @click="store.clearInputs(); store.prompt = ''; store.clearStage()">
        <Trash2 :size="13" />
        清空
      </button>
    </div>

    <div class="panel-body scroll-area">
      <section class="block">
        <div class="field-label">
          <span>参考图</span>
          <span class="count">{{ store.inputs.length }} / {{ maxInputs }}</span>
        </div>
        <div
          class="uploader"
          :class="{ dragging: store.dragActive }"
          @dragover.prevent="store.dragActive = true"
          @dragleave.prevent="store.dragActive = false"
          @drop.prevent="onDrop"
        >
          <div v-for="index in slots" :key="index" class="slot">
            <div v-if="store.inputs[index]" class="thumb">
              <img :src="store.inputs[index].url" :alt="`参考图 ${index + 1}`" />
              <span class="index">{{ index + 1 }}</span>
              <button class="remove" title="移除" @click="store.removeInput(store.inputs[index].id)">
                <X :size="13" />
              </button>
              <button class="preview" title="查看大图" @click="store.lightbox = store.inputs[index]" />
            </div>
            <button v-else-if="index === store.inputs.length" class="add" :disabled="store.uploading" @click="openPicker">
              <Loader2 v-if="store.uploading" :size="17" class="spin" />
              <ImagePlus v-else :size="17" />
              <span>{{ store.uploading ? '上传中' : '添加' }}</span>
            </button>
            <div v-else class="empty-slot" />
          </div>
        </div>
        <p class="hint">支持拖拽 / 粘贴上传，最多 3 张。多图可用于人物合影、批量产品设计等场景。</p>
        <input ref="fileInput" type="file" accept="image/png,image/jpeg,image/webp" multiple hidden @change="onPick" />
      </section>

      <section class="block">
        <div class="field-label">
          <span>编辑指令</span>
          <span class="count">{{ store.prompt.length }} / 2000</span>
        </div>
        <textarea
          v-model="store.prompt"
          class="prompt-input"
          rows="4"
          maxlength="2000"
          placeholder="描述你想怎么改，例如：把背景换成赛博朋克夜景，霓虹灯反射在地面，主体保持不变"
        />
        <div class="presets">
          <button
            v-for="preset in store.meta?.presets ?? []"
            :key="preset"
            class="preset"
            :title="preset"
            @click="store.prompt = preset"
          >
            {{ preset }}
          </button>
        </div>
      </section>

      <section class="block">
        <div class="field-label"><span>输出比例</span><span class="count">{{ store.resolutionLabel }}</span></div>
        <div class="segmented ratios">
          <button
            v-for="option in ASPECT_OPTIONS"
            :key="option.value"
            :class="{ active: store.aspectRatio === option.value }"
            @click="store.aspectRatio = option.value"
          >
            {{ option.label }}
          </button>
        </div>
      </section>

      <section class="block grid-2">
        <div>
          <div class="field-label"><span>质量</span></div>
          <div class="segmented">
            <button :class="{ active: store.quality === 'standard' }" @click="store.quality = 'standard'">标准</button>
            <button :class="{ active: store.quality === 'hd' }" @click="store.quality = 'hd'">高清</button>
          </div>
        </div>
        <div>
          <div class="field-label"><span>生成数量</span></div>
          <div class="stepper">
            <button :disabled="store.count <= 1" @click="changeCount(-1)">−</button>
            <b>{{ store.count }}</b>
            <button :disabled="store.count >= (store.meta?.limits.maxCount ?? 4)" @click="changeCount(1)">+</button>
          </div>
        </div>
      </section>

      <section class="block">
        <div class="field-label"><span>随机种子</span></div>
        <div class="seed-row">
          <input v-model="store.seedInput" :disabled="!store.lockSeed" placeholder="留空表示每次随机" inputmode="numeric" />
          <button class="icon-btn" :title="store.lockSeed ? '锁定种子' : '随机种子'" @click="store.lockSeed = !store.lockSeed">
            <Lock v-if="store.lockSeed" :size="14" />
            <LockOpen v-else :size="14" />
          </button>
          <button class="icon-btn" title="随机一个种子" @click="store.randomizeSeed">
            <Dices :size="14" />
          </button>
        </div>
      </section>

      <section class="block">
        <button class="collapse" @click="advancedOpen = !advancedOpen">
          <span><Layers :size="13" /> 高级设置</span>
          <ChevronDown :size="14" :class="{ rotated: advancedOpen }" />
        </button>
        <div v-if="advancedOpen" class="advanced">
          <div class="field-label"><span>负面提示词</span></div>
          <textarea v-model="store.negativePrompt" rows="2" maxlength="1000" placeholder="不希望出现的元素，如：模糊、变形、多余手指" />
          <p class="hint">负面提示词会透传给模型的 negative_prompt 参数。</p>
        </div>
      </section>
    </div>

    <div class="panel-foot">
      <button class="primary-btn submit" :disabled="!store.canSubmit" @click="store.submit()">
        <Loader2 v-if="store.submitting" :size="16" class="spin" />
        <Sparkles v-else :size="16" />
        {{ store.submitting ? '提交中' : store.isBusy ? '加入队列生成' : '开始生成' }}
        <kbd>⌘↵</kbd>
      </button>
      <p class="foot-hint">
        <Plus :size="11" />
        {{ store.meta?.provider.mode === 'mock' ? '当前为本地模拟推理' : '接入 AI Studio 星河社区' }} · 预计
        {{ store.quality === 'hd' ? '6–12' : '3–6' }} 秒 / 张
      </p>
    </div>
  </aside>
</template>

<style scoped>
.param-panel {
  display: flex;
  flex-direction: column;
  min-height: 0;
}

.panel-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 16px 18px 12px;
  border-bottom: 1px solid var(--line);
}

.panel-head h2 {
  margin: 0;
  font-size: 13.5px;
  font-weight: 600;
  letter-spacing: 0.02em;
}

.panel-body {
  padding: 16px 18px 4px;
}

.block {
  margin-bottom: 20px;
}

.count {
  color: var(--text-faint);
  font-size: 11.5px;
  font-variant-numeric: tabular-nums;
}

.uploader {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 8px;
  padding: 8px;
  border-radius: 14px;
  border: 1px dashed transparent;
  transition: all 0.18s ease;
}

.uploader.dragging {
  border-color: var(--accent-soft);
  background: rgba(123, 108, 255, 0.1);
}

.slot {
  position: relative;
  aspect-ratio: 1;
  min-width: 0;
}

.thumb {
  position: relative;
  width: 100%;
  height: 100%;
  border-radius: 11px;
  overflow: hidden;
  border: 1px solid var(--line-strong);
  background: #0c0c14;
}

.thumb img {
  width: 100%;
  height: 100%;
  object-fit: cover;
  display: block;
}

.index {
  position: absolute;
  left: 5px;
  top: 5px;
  min-width: 17px;
  height: 17px;
  display: grid;
  place-items: center;
  border-radius: 5px;
  font-size: 10.5px;
  font-weight: 600;
  color: #fff;
  background: rgba(10, 10, 18, 0.72);
  backdrop-filter: blur(4px);
}

.remove {
  position: absolute;
  right: 4px;
  top: 4px;
  display: grid;
  place-items: center;
  width: 19px;
  height: 19px;
  border-radius: 50%;
  color: #fff;
  background: rgba(10, 10, 18, 0.72);
  opacity: 0;
  transition: opacity 0.16s ease;
}

.thumb:hover .remove {
  opacity: 1;
}

.remove:hover {
  background: var(--err);
}

.preview {
  position: absolute;
  inset: 0;
  cursor: zoom-in;
}

.add,
.empty-slot {
  width: 100%;
  height: 100%;
  border-radius: 11px;
}

.add {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 4px;
  font-size: 11px;
  color: var(--text-dim);
  border: 1px dashed var(--line-strong);
  background: rgba(255, 255, 255, 0.02);
  transition: all 0.16s ease;
}

.add:hover {
  color: var(--text);
  border-color: var(--accent-soft);
  background: rgba(123, 108, 255, 0.1);
}

.add:disabled {
  cursor: wait;
  opacity: 0.7;
}

.empty-slot {
  border: 1px solid var(--line);
  background: rgba(255, 255, 255, 0.012);
}

.hint {
  margin: 8px 0 0;
  font-size: 11px;
  line-height: 1.6;
  color: var(--text-faint);
}

.prompt-input,
.advanced textarea {
  width: 100%;
  resize: vertical;
  min-height: 92px;
  padding: 10px 12px;
  border-radius: 11px;
  border: 1px solid var(--line);
  background: rgba(6, 6, 12, 0.55);
  color: var(--text);
  font-size: 13px;
  line-height: 1.7;
  outline: none;
  transition: border-color 0.16s ease, box-shadow 0.16s ease;
}

.prompt-input:focus,
.advanced textarea:focus,
.seed-row input:focus {
  border-color: rgba(157, 141, 255, 0.6);
  box-shadow: 0 0 0 3px rgba(123, 108, 255, 0.14);
}

.presets {
  display: flex;
  gap: 6px;
  margin-top: 8px;
  overflow-x: auto;
  padding-bottom: 2px;
  scrollbar-width: none;
}

.presets::-webkit-scrollbar {
  display: none;
}

.preset {
  flex: none;
  max-width: 220px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  padding: 5px 9px;
  border-radius: 8px;
  font-size: 11.5px;
  color: var(--text-dim);
  border: 1px solid var(--line);
  background: rgba(255, 255, 255, 0.03);
  transition: all 0.16s ease;
}

.preset:hover {
  color: var(--text);
  border-color: rgba(157, 141, 255, 0.5);
  background: rgba(123, 108, 255, 0.12);
}

.ratios button {
  font-size: 12px;
}

.grid-2 {
  display: grid;
  grid-template-columns: 1.35fr 1fr;
  gap: 10px;
}

.stepper {
  display: flex;
  align-items: center;
  justify-content: space-between;
  height: 38px;
  padding: 0 4px;
  border-radius: 11px;
  border: 1px solid var(--line);
  background: rgba(255, 255, 255, 0.04);
}

.stepper button {
  width: 28px;
  height: 28px;
  border-radius: 8px;
  color: var(--text-dim);
  font-size: 16px;
  line-height: 1;
}

.stepper button:hover:not(:disabled) {
  color: var(--text);
  background: rgba(255, 255, 255, 0.08);
}

.stepper button:disabled {
  opacity: 0.3;
  cursor: not-allowed;
}

.stepper b {
  font-size: 13px;
  font-variant-numeric: tabular-nums;
}

.seed-row {
  display: flex;
  align-items: center;
  gap: 6px;
}

.seed-row input {
  flex: 1;
  height: 36px;
  padding: 0 11px;
  border-radius: 10px;
  border: 1px solid var(--line);
  background: rgba(6, 6, 12, 0.55);
  font-size: 12.5px;
  outline: none;
  transition: all 0.16s ease;
}

.seed-row input:disabled {
  color: var(--text-faint);
}

.collapse {
  display: flex;
  align-items: center;
  justify-content: space-between;
  width: 100%;
  height: 34px;
  font-size: 12px;
  color: var(--text-dim);
}

.collapse span {
  display: inline-flex;
  align-items: center;
  gap: 6px;
}

.collapse svg.rotated {
  transform: rotate(180deg);
}

.collapse svg {
  transition: transform 0.18s ease;
}

.advanced {
  margin-top: 4px;
}

.panel-foot {
  padding: 12px 18px 16px;
  border-top: 1px solid var(--line);
}

.submit {
  width: 100%;
}

.submit kbd {
  position: absolute;
  right: 12px;
  font-size: 10px;
  font-weight: 500;
  padding: 2px 5px;
  border-radius: 5px;
  color: rgba(255, 255, 255, 0.72);
  background: rgba(0, 0, 0, 0.22);
}

.foot-hint {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 4px;
  margin: 9px 0 0;
  font-size: 10.5px;
  color: var(--text-faint);
}

.spin {
  animation: spin 0.9s linear infinite;
}
</style>
