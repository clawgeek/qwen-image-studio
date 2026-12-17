<script setup lang="ts">
import { computed } from 'vue';
import { Download, History, ListChecks, RotateCcw, Trash2, X } from 'lucide-vue-next';
import { useStudio } from '../stores/studio';
import { STATUS_TEXT, type Task } from '../types';

const store = useStudio();

const queue = computed(() => store.activeTasks);
const history = computed(() => store.historyTasks);

const timeAgo = (timestamp: number) => {
  const diff = Date.now() - timestamp;
  if (diff < 60_000) return '刚刚';
  if (diff < 3_600_000) return `${Math.floor(diff / 60_000)} 分钟前`;
  if (diff < 86_400_000) return `${Math.floor(diff / 3_600_000)} 小时前`;
  return new Date(timestamp).toLocaleDateString('zh-CN', { month: '2-digit', day: '2-digit' });
};

const select = (task: Task) => store.selectTask(task, true);
</script>

<template>
  <aside class="panel side-panel">
    <div class="tabs">
      <button :class="{ active: store.rightTab === 'queue' }" @click="store.rightTab = 'queue'">
        <ListChecks :size="14" />
        任务队列
        <em>{{ queue.length }}</em>
      </button>
      <button :class="{ active: store.rightTab === 'history' }" @click="store.rightTab = 'history'">
        <History :size="14" />
        历史记录
        <em>{{ history.length }}</em>
      </button>
    </div>

    <div class="side-body scroll-area">
      <template v-if="store.rightTab === 'queue'">
        <div v-if="!queue.length" class="empty">
          <div class="empty-icon"><ListChecks :size="18" /></div>
          <p>队列空闲</p>
          <span>提交任务后会在这里显示排队与生成进度</span>
        </div>

        <article
          v-for="task in queue"
          :key="task.id"
          class="queue-card"
          :class="{ active: store.currentTaskId === task.id }"
          @click="store.selectTask(task)"
        >
          <header>
            <span class="status" :class="task.status">{{ STATUS_TEXT[task.status] }}</span>
            <span class="time">{{ timeAgo(task.createdAt) }}</span>
          </header>
          <p class="prompt">{{ task.prompt }}</p>
          <div class="bar">
            <span :style="{ width: `${Math.max(3, task.progress)}%` }" :class="task.status" />
          </div>
          <footer>
            <span>{{ task.progress }}% · {{ task.note || '排队中' }}</span>
            <button class="icon-btn" title="取消" @click.stop="store.cancelTask(task)"><X :size="13" /></button>
          </footer>
        </article>
      </template>

      <template v-else>
        <div v-if="!history.length" class="empty">
          <div class="empty-icon"><History :size="18" /></div>
          <p>还没有历史记录</p>
          <span>生成完成的作品会自动归档到这里</span>
        </div>

        <div v-else class="grid">
          <article
            v-for="task in history"
            :key="task.id"
            class="history-card"
            :class="{ active: store.currentTaskId === task.id, failed: task.status === 'failed' }"
            @click="select(task)"
          >
            <div class="cover">
              <img v-if="task.outputs[0]" :src="task.outputs[0].url" :alt="task.prompt" loading="lazy" />
              <div v-else class="cover-fallback">{{ task.status === 'failed' ? '失败' : '已取消' }}</div>
              <div class="cover-actions">
                <button
                  v-if="task.outputs[0]"
                  class="mini"
                  title="下载"
                  @click.stop="store.download(task.outputs[0], task)"
                >
                  <Download :size="12" />
                </button>
                <button class="mini" title="以相同参数重试" @click.stop="store.retryTask(task)">
                  <RotateCcw :size="12" />
                </button>
                <button class="mini danger" title="删除" @click.stop="store.removeTask(task)">
                  <Trash2 :size="12" />
                </button>
              </div>
              <span v-if="task.outputs.length > 1" class="count">{{ task.outputs.length }} 张</span>
            </div>
            <p class="cap" :title="task.prompt">{{ task.prompt }}</p>
            <span class="cap-meta">{{ timeAgo(task.createdAt) }} · {{ task.aspectRatio }}</span>
          </article>
        </div>
      </template>
    </div>

    <footer class="side-foot">
      <span><span class="dot" :class="{ busy: store.isBusy }" /> 并发 {{ store.meta?.provider.concurrency ?? 1 }}</span>
      <span>{{ store.meta?.provider.model }}</span>
    </footer>
  </aside>
</template>

<style scoped>
.side-panel {
  display: flex;
  flex-direction: column;
  min-height: 0;
}

.tabs {
  display: flex;
  gap: 4px;
  padding: 10px 10px 0;
}

.tabs button {
  flex: 1;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  height: 34px;
  border-radius: 9px;
  font-size: 12px;
  color: var(--text-dim);
  border: 1px solid transparent;
  transition: all 0.16s ease;
}

.tabs button:hover {
  color: var(--text);
  background: rgba(255, 255, 255, 0.04);
}

.tabs button.active {
  color: var(--text);
  background: rgba(123, 108, 255, 0.16);
  border-color: rgba(157, 141, 255, 0.32);
}

.tabs em {
  font-style: normal;
  font-size: 10.5px;
  padding: 0 5px;
  border-radius: 99px;
  background: rgba(255, 255, 255, 0.08);
  color: var(--text-dim);
}

.side-body {
  flex: 1;
  min-height: 0;
  padding: 10px;
}

.queue-card {
  padding: 10px 11px;
  margin-bottom: 8px;
  border-radius: 12px;
  border: 1px solid var(--line);
  background: rgba(255, 255, 255, 0.025);
  cursor: pointer;
  transition: all 0.16s ease;
}

.queue-card:hover {
  border-color: var(--line-strong);
  background: rgba(255, 255, 255, 0.045);
}

.queue-card.active {
  border-color: rgba(157, 141, 255, 0.45);
  background: rgba(123, 108, 255, 0.1);
}

.queue-card header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 5px;
}

.status {
  font-size: 10.5px;
  padding: 1px 7px;
  border-radius: 99px;
  color: #ffd8a8;
  background: rgba(255, 179, 92, 0.14);
}

.status.succeeded {
  color: #9df3cd;
  background: rgba(61, 220, 151, 0.12);
}

.status.failed {
  color: #ffc0c6;
  background: rgba(255, 107, 122, 0.12);
}

.time {
  font-size: 10.5px;
  color: var(--text-faint);
}

.prompt {
  margin: 0 0 8px;
  font-size: 12px;
  line-height: 1.6;
  display: -webkit-box;
  -webkit-line-clamp: 2;
  line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
}

.bar {
  height: 3px;
  border-radius: 99px;
  background: rgba(255, 255, 255, 0.08);
  overflow: hidden;
}

.bar span {
  display: block;
  height: 100%;
  border-radius: 99px;
  background: linear-gradient(90deg, #7b6cff, #33d6ff);
  transition: width 0.5s ease;
}

.bar span.failed {
  background: var(--err);
}

.queue-card footer {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-top: 5px;
  font-size: 10.5px;
  color: var(--text-faint);
}

.empty {
  display: flex;
  flex-direction: column;
  align-items: center;
  text-align: center;
  padding: 46px 18px;
  color: var(--text-dim);
}

.empty-icon {
  display: grid;
  place-items: center;
  width: 40px;
  height: 40px;
  margin-bottom: 10px;
  border-radius: 12px;
  border: 1px solid var(--line);
  background: rgba(255, 255, 255, 0.03);
  color: var(--text-faint);
}

.empty p {
  margin: 0 0 4px;
  font-size: 12.5px;
}

.empty span {
  font-size: 11px;
  color: var(--text-faint);
  line-height: 1.7;
}

.grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 8px;
}

.history-card {
  border-radius: 11px;
  border: 1px solid var(--line);
  background: rgba(255, 255, 255, 0.025);
  overflow: hidden;
  cursor: pointer;
  transition: all 0.16s ease;
}

.history-card:hover {
  border-color: var(--line-strong);
  transform: translateY(-1px);
}

.history-card.active {
  border-color: rgba(157, 141, 255, 0.5);
  box-shadow: 0 0 0 1px rgba(123, 108, 255, 0.28);
}

.cover {
  position: relative;
  aspect-ratio: 1;
  background: #0a0a12;
  overflow: hidden;
}

.cover img {
  width: 100%;
  height: 100%;
  object-fit: cover;
  display: block;
}

.cover-fallback {
  display: grid;
  place-items: center;
  height: 100%;
  font-size: 11px;
  color: var(--text-faint);
}

.history-card.failed .cover-fallback {
  color: var(--err);
}

.cover-actions {
  position: absolute;
  inset: auto 0 0 0;
  display: flex;
  justify-content: flex-end;
  gap: 3px;
  padding: 5px;
  background: linear-gradient(0deg, rgba(4, 4, 8, 0.85), transparent);
  opacity: 0;
  transition: opacity 0.16s ease;
}

.history-card:hover .cover-actions {
  opacity: 1;
}

.mini {
  display: grid;
  place-items: center;
  width: 22px;
  height: 22px;
  border-radius: 6px;
  color: #fff;
  background: rgba(255, 255, 255, 0.12);
  backdrop-filter: blur(4px);
}

.mini:hover {
  background: rgba(255, 255, 255, 0.24);
}

.mini.danger:hover {
  background: var(--err);
}

.count {
  position: absolute;
  top: 5px;
  left: 5px;
  padding: 1px 5px;
  border-radius: 4px;
  font-size: 9.5px;
  color: #fff;
  background: rgba(8, 8, 14, 0.7);
}

.cap {
  margin: 6px 7px 2px;
  font-size: 10.5px;
  line-height: 1.45;
  height: 31px;
  overflow: hidden;
  display: -webkit-box;
  -webkit-line-clamp: 2;
  line-clamp: 2;
  -webkit-box-orient: vertical;
}

.cap-meta {
  display: block;
  margin: 0 7px 7px;
  font-size: 9.5px;
  color: var(--text-faint);
}

.side-foot {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding: 10px 14px;
  border-top: 1px solid var(--line);
  font-size: 10px;
  color: var(--text-faint);
  white-space: nowrap;
  overflow: hidden;
}

.side-foot span {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  overflow: hidden;
  text-overflow: ellipsis;
}
</style>
