import { computed, ref } from 'vue';
import { defineStore } from 'pinia';
import { api, downloadAsset } from '../api';
import { ASPECT_OPTIONS, type Asset, type AspectRatio, type Meta, type Quality, type Task } from '../types';

export type ToastKind = 'info' | 'success' | 'error';
export type RightTab = 'queue' | 'history';

interface Toast {
  id: number;
  kind: ToastKind;
  message: string;
}

let toastSeed = 0;

export const useStudio = defineStore('studio', () => {
  const meta = ref<Meta | null>(null);
  const inputs = ref<Asset[]>([]);
  const prompt = ref('');
  const negativePrompt = ref('');
  const aspectRatio = ref<AspectRatio>('1:1');
  const quality = ref<Quality>('standard');
  const count = ref(1);
  const seedInput = ref('');
  const lockSeed = ref(false);
  const tasks = ref<Task[]>([]);
  const currentTaskId = ref<string | null>(null);
  const outputIndex = ref(0);
  const uploading = ref(false);
  const submitting = ref(false);
  const rightTab = ref<RightTab>('queue');
  const toasts = ref<Toast[]>([]);
  const lightbox = ref<Asset | null>(null);
  const dragActive = ref(false);

  const toast = (message: string, kind: ToastKind = 'info') => {
    const id = ++toastSeed;
    toasts.value.push({ id, kind, message });
    setTimeout(() => {
      toasts.value = toasts.value.filter((item) => item.id !== id);
    }, kind === 'error' ? 5200 : 3200);
  };

  const activeTasks = computed(() => tasks.value.filter((task) => task.status === 'queued' || task.status === 'running'));
  const historyTasks = computed(() => tasks.value.filter((task) => task.status !== 'queued' && task.status !== 'running'));
  const currentTask = computed(() => tasks.value.find((task) => task.id === currentTaskId.value) ?? null);
  const currentOutput = computed(() => currentTask.value?.outputs[outputIndex.value] ?? null);
  const currentInput = computed(() => currentTask.value?.inputs[0] ?? null);
  const isBusy = computed(() => activeTasks.value.length > 0);
  const canSubmit = computed(() => inputs.value.length > 0 && prompt.value.trim().length > 0 && !submitting.value);
  const seedValue = computed<number | null>(() => {
    const parsed = Number(seedInput.value);
    return Number.isFinite(parsed) && seedInput.value.trim() !== '' && parsed >= 0 ? Math.floor(parsed) : null;
  });
  const resolutionLabel = computed(() => {
    const ratio = ASPECT_OPTIONS.find((item) => item.value === aspectRatio.value)?.ratio ?? 1;
    const factor = quality.value === 'hd' ? 1 : 0.8;
    const area = 1328 * 1328 * factor * factor;
    const width = Math.round(Math.sqrt(area * ratio) / 16) * 16;
    const height = Math.round(Math.sqrt(area / ratio) / 16) * 16;
    return `${width} × ${height}`;
  });

  const mergeTask = (task: Task) => {
    const index = tasks.value.findIndex((item) => item.id === task.id);
    if (index === -1) tasks.value.unshift(task);
    else tasks.value[index] = task;
  };

  const refreshTask = async (id: string) => {
    try {
      const { task } = await api.task(id);
      mergeTask(task);
    } catch {
      /* 网络抖动时忽略，等待下一次轮询 */
    }
  };

  const refreshTasks = async () => {
    const { tasks: list } = await api.tasks();
    // 保留本地更新的进度，避免轮询结果短暂回退
    tasks.value = list.map((task) => {
      const local = tasks.value.find((item) => item.id === task.id);
      if (local && local.status === 'running' && task.status === 'queued') return local;
      return task;
    });
  };

  const init = async () => {
    try {
      meta.value = await api.meta();
      await refreshTasks();
      const first = tasks.value.find((task) => task.outputs.length > 0);
      if (first) selectTask(first, true);
    } catch (error) {
      toast(error instanceof Error ? error.message : '初始化失败', 'error');
    }

    try {
      const source = new EventSource('/api/events');
      source.onmessage = (event) => {
        try {
          const data = JSON.parse(event.data) as { type: string; id?: string; status?: string };
          if (data.type !== 'task' || !data.id) return;
          const task = tasks.value.find((item) => item.id === data.id);
          if (task && data.status) task.status = data.status as Task['status'];
          if (data.status === 'succeeded' || data.status === 'failed' || data.status === 'canceled') {
            void refreshTask(data.id);
          }
        } catch {
          /* 忽略心跳等非 JSON 帧 */
        }
      };
    } catch {
      /* SSE 不可用时依赖轮询 */
    }

    setInterval(() => {
      const pending = tasks.value.filter((task) => task.status === 'queued' || task.status === 'running');
      pending.forEach((task) => void refreshTask(task.id));
    }, 1600);
  };

  const addFiles = async (files: FileList | File[]) => {
    const list = Array.from(files).filter((file) => file.type.startsWith('image/'));
    if (!list.length) {
      toast('请选择 PNG / JPG / WebP 图片', 'error');
      return;
    }
    const limit = meta.value?.limits.maxInputs ?? 3;
    const room = limit - inputs.value.length;
    if (room <= 0) {
      toast(`最多 ${limit} 张参考图，请先移除一张`, 'error');
      return;
    }
    const accepted = list.slice(0, room);
    if (list.length > room) toast(`最多 ${limit} 张参考图，多余的已忽略`, 'info');
    uploading.value = true;
    try {
      const assets = await api.upload(accepted);
      inputs.value = [...inputs.value, ...assets].slice(0, limit);
    } catch (error) {
      toast(error instanceof Error ? error.message : '上传失败', 'error');
    } finally {
      uploading.value = false;
    }
  };

  const removeInput = (id: string) => {
    inputs.value = inputs.value.filter((item) => item.id !== id);
  };

  const clearInputs = () => {
    inputs.value = [];
  };

  const submit = async () => {
    if (!inputs.value.length) {
      toast('先上传一张参考图', 'error');
      return;
    }
    if (!prompt.value.trim()) {
      toast('请输入编辑指令', 'error');
      return;
    }
    submitting.value = true;
    try {
      const { task } = await api.createTask({
        prompt: prompt.value.trim(),
        negativePrompt: negativePrompt.value.trim(),
        inputAssetIds: inputs.value.map((asset) => asset.id),
        aspectRatio: aspectRatio.value,
        quality: quality.value,
        count: count.value,
        seed: lockSeed.value ? seedValue.value : null
      });
      mergeTask(task);
      currentTaskId.value = task.id;
      outputIndex.value = 0;
      rightTab.value = 'queue';
      toast('已加入生成队列', 'success');
    } catch (error) {
      toast(error instanceof Error ? error.message : '提交失败', 'error');
    } finally {
      submitting.value = false;
    }
  };

  const selectTask = (task: Task, loadParams = false) => {
    currentTaskId.value = task.id;
    outputIndex.value = 0;
    if (loadParams) {
      prompt.value = task.prompt;
      negativePrompt.value = task.negativePrompt;
      aspectRatio.value = task.aspectRatio;
      quality.value = task.quality;
      count.value = task.count;
      if (task.seed !== null) {
        lockSeed.value = true;
        seedInput.value = String(task.seed);
      }
      if (task.inputs.length) inputs.value = task.inputs.slice(0, 3);
    }
  };

  const cancelTask = async (task: Task) => {
    try {
      await api.cancel(task.id);
      toast('已请求取消', 'info');
      await refreshTask(task.id);
    } catch (error) {
      toast(error instanceof Error ? error.message : '取消失败', 'error');
    }
  };

  const retryTask = async (task: Task) => {
    try {
      const { task: next } = await api.retry(task.id);
      mergeTask(next);
      currentTaskId.value = next.id;
      rightTab.value = 'queue';
      toast('已重新排队', 'success');
    } catch (error) {
      toast(error instanceof Error ? error.message : '重试失败', 'error');
    }
  };

  const removeTask = async (task: Task) => {
    try {
      await api.remove(task.id);
      tasks.value = tasks.value.filter((item) => item.id !== task.id);
      if (currentTaskId.value === task.id) currentTaskId.value = tasks.value[0]?.id ?? null;
      toast('记录已删除', 'info');
    } catch (error) {
      toast(error instanceof Error ? error.message : '删除失败', 'error');
    }
  };

  const useAsReference = (asset: Asset) => {
    if (inputs.value.some((item) => item.id === asset.id)) {
      toast('这张图已经在参考图里了', 'info');
      return;
    }
    const limit = meta.value?.limits.maxInputs ?? 3;
    inputs.value = [...inputs.value, asset].slice(-limit);
    currentTaskId.value = null;
    toast('已加入参考图', 'success');
  };

  const download = async (asset: Asset, task?: Task | null) => {
    try {
      const base = (task?.prompt ?? 'qwen-edit').slice(0, 18).replace(/[\\/:*?"<>|\s]+/g, '-');
      await downloadAsset(asset, `${base || 'qwen-edit'}-${asset.id}.png`);
    } catch {
      toast('下载失败，请稍后再试', 'error');
    }
  };

  const randomizeSeed = () => {
    seedInput.value = String(Math.floor(Math.random() * 1_000_000));
    lockSeed.value = true;
  };

  const clearStage = () => {
    currentTaskId.value = null;
    outputIndex.value = 0;
  };

  return {
    meta,
    inputs,
    prompt,
    negativePrompt,
    aspectRatio,
    quality,
    count,
    seedInput,
    lockSeed,
    tasks,
    currentTaskId,
    outputIndex,
    uploading,
    submitting,
    rightTab,
    toasts,
    lightbox,
    dragActive,
    activeTasks,
    historyTasks,
    currentTask,
    currentOutput,
    currentInput,
    isBusy,
    canSubmit,
    seedValue,
    resolutionLabel,
    init,
    toast,
    addFiles,
    removeInput,
    clearInputs,
    submit,
    selectTask,
    cancelTask,
    retryTask,
    removeTask,
    useAsReference,
    download,
    randomizeSeed,
    clearStage
  };
});
