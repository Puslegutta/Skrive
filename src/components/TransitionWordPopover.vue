<script setup>
import { ref, watch, nextTick, onMounted, onBeforeUnmount } from 'vue'

const props = defineProps({
  editor: { type: Object, default: null },
})

const emit = defineEmits(['mark', 'remove', 'tooltip', 'remove-tooltip'])

const visible = ref(false)
const position = ref({ top: 0, left: 0 })
const popoverEl = ref(null)
const showTooltipInput = ref(false)
const tooltipText = ref('')
const tooltipInputEl = ref(null)

function updatePosition() {
  if (!props.editor) return
  const { from, to } = props.editor.state.selection
  if (from === to) { visible.value = false; showTooltipInput.value = false; return }
  visible.value = true
  const coords = props.editor.view.coordsAtPos(from)
  const editorRect = props.editor.view.dom.getBoundingClientRect()
  position.value = {
    top: coords.top - editorRect.top - 40,
    left: coords.left - editorRect.left,
  }
  nextTick(() => {
    if (!popoverEl.value) return
    const rect = popoverEl.value.getBoundingClientRect()
    const margin = 8
    if (rect.right > window.innerWidth - margin) {
      position.value = { ...position.value, left: position.value.left - (rect.right - window.innerWidth + margin) }
    }
    if (rect.left < margin) {
      position.value = { ...position.value, left: position.value.left + (margin - rect.left) }
    }
    if (rect.top < margin) {
      position.value = { ...position.value, top: position.value.top + (margin - rect.top) }
    }
  })
}

watch(() => props.editor?.state?.selection, () => {
  showTooltipInput.value = false
  updatePosition()
}, { deep: true })

function dismissOnOutsideTouch(e) {
  if (!visible.value) return
  if (popoverEl.value?.contains(e.target)) return
  visible.value = false
  showTooltipInput.value = false
}

onMounted(() => {
  document.addEventListener('pointerdown', dismissOnOutsideTouch, true)
})

onBeforeUnmount(() => {
  document.removeEventListener('pointerdown', dismissOnOutsideTouch, true)
})

function handleMark(type) {
  emit('mark', type)
  visible.value = false
}

function handleRemove() {
  emit('remove')
  visible.value = false
}

function toggleTooltipInput() {
  // If selection already has a wordTooltip, remove it directly
  const attrs = props.editor?.getAttributes('wordTooltip')
  if (attrs?.text) {
    emit('remove-tooltip')
    showTooltipInput.value = false
    visible.value = false
    return
  }
  // Otherwise toggle the input field
  showTooltipInput.value = !showTooltipInput.value
  if (showTooltipInput.value) {
    tooltipText.value = ''
    nextTick(() => tooltipInputEl.value?.focus())
  }
}

function submitTooltip() {
  if (tooltipText.value.trim()) {
    emit('tooltip', tooltipText.value.trim())
  } else {
    emit('remove-tooltip')
  }
  showTooltipInput.value = false
  visible.value = false
}
</script>

<template>
  <div v-if="visible" ref="popoverEl" class="tw-popover" :style="{ top: position.top + 'px', left: position.left + 'px' }">
    <div class="tw-buttons">
      <button @mousedown.prevent="handleMark('transitionIn')" class="tw-btn tw-in">Inn</button>
      <button @mousedown.prevent="handleRemove" class="tw-btn tw-remove">Fjern</button>
      <button @mousedown.prevent="handleMark('transitionOut')" class="tw-btn tw-out">Ut</button>
      <button @mousedown.prevent="toggleTooltipInput" class="tw-btn tw-tooltip" :class="{ active: showTooltipInput }">Abc</button>
    </div>
    <div v-if="showTooltipInput" class="tw-tooltip-row">
      <input
        ref="tooltipInputEl"
        v-model="tooltipText"
        class="tw-tooltip-input"
        placeholder="Forklaring..."
        @keyup.enter="submitTooltip"
        @keyup.escape="showTooltipInput = false"
        @mousedown.stop
      />
      <button @mousedown.prevent="submitTooltip" class="tw-btn tw-tooltip-ok">OK</button>
    </div>
  </div>
</template>

<style scoped>
.tw-popover {
  position: absolute; display: flex; flex-direction: column; gap: 2px;
  background: var(--color-bg-elevated); border: 1px solid var(--color-border);
  border-radius: var(--radius-sm); box-shadow: 0 2px 8px rgba(0,0,0,0.12);
  z-index: 10; padding: 2px;
}
.tw-buttons { display: flex; gap: 2px; }
.tw-btn { font-family: var(--font-ui); font-size: 0.75rem; font-weight: 600; padding: 4px 10px; border-radius: 3px; }
.tw-in:hover { background: var(--color-transition-in-bg); color: var(--color-transition-in); }
.tw-remove { opacity: 0.5; }
.tw-remove:hover { opacity: 1; background: var(--color-bg-muted); }
.tw-out:hover { background: var(--color-transition-out-bg); color: var(--color-transition-out); }
.tw-tooltip { color: var(--color-text-muted); }
.tw-tooltip:hover, .tw-tooltip.active { background: #c8e6f0; color: #2a6496; }
.tw-tooltip-row { display: flex; gap: 2px; padding-top: 2px; }
.tw-tooltip-input {
  flex: 1; font-size: 0.75rem; padding: 3px 6px; min-width: 120px;
  border: 1px solid var(--color-border); border-radius: 3px;
  font-family: var(--font-ui);
}
.tw-tooltip-ok { font-size: 0.7rem; padding: 3px 8px; background: #c8e6f0; color: #2a6496; border-radius: 3px; }
.tw-tooltip-ok:hover { background: #a8d6e8; }
</style>
