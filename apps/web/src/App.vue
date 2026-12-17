<script setup lang="ts">
import { onBeforeUnmount, onMounted } from 'vue';
import TopBar from './components/TopBar.vue';
import ParamPanel from './components/ParamPanel.vue';
import CanvasStage from './components/CanvasStage.vue';
import SidePanel from './components/SidePanel.vue';
import ToastStack from './components/ToastStack.vue';
import Lightbox from './components/Lightbox.vue';
import { useStudio } from './stores/studio';

const store = useStudio();

const onKeydown = (event: KeyboardEvent) => {
  if ((event.metaKey || event.ctrlKey) && event.key === 'Enter') {
    event.preventDefault();
    if (store.canSubmit) void store.submit();
  }
};

const onPaste = (event: ClipboardEvent) => {
  const files = Array.from(event.clipboardData?.files ?? []).filter((file) => file.type.startsWith('image/'));
  if (files.length) {
    event.preventDefault();
    void store.addFiles(files);
  }
};

onMounted(() => {
  void store.init();
  window.addEventListener('keydown', onKeydown);
  window.addEventListener('paste', onPaste);
});

onBeforeUnmount(() => {
  window.removeEventListener('keydown', onKeydown);
  window.removeEventListener('paste', onPaste);
});
</script>

<template>
  <div class="app-shell">
    <TopBar />
    <main class="workspace">
      <ParamPanel />
      <CanvasStage />
      <SidePanel />
    </main>
    <ToastStack />
    <Lightbox />
  </div>
</template>
