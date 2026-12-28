<script setup>
import { computed } from 'vue'
import { diffWords } from '../rules/diff.js'

// One side of a change: the old text with what went out, or the new with what came in
const props = defineProps({
  from: { type: String, default: '' },
  to: { type: String, default: '' },
  side: { type: String, required: true }, // 'old' or 'new'
})
const hidden = computed(() => (props.side === 'old' ? 'new' : 'gone'))
const parts = computed(() => diffWords(props.from, props.to).filter(p => p.kind !== hidden.value))
</script>

<template><span class="diff"><template v-for="(p, i) in parts" :key="i"><del v-if="p.kind === 'gone'">{{ p.text }}</del><ins v-else-if="p.kind === 'new'">{{ p.text }}</ins><template v-else>{{ p.text }}</template></template></span></template>

<style scoped>
.diff { white-space: pre-wrap; overflow-wrap: anywhere; }
del { text-decoration: line-through; text-decoration-thickness: 1px; background: var(--color-gone-bg); }
ins { text-decoration: none; background: var(--color-new-bg); }
</style>
