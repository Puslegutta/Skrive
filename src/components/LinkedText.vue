<script setup>
import { computed } from 'vue'

// A text with one or more marked places: [{ start, end, name }]
const props = defineProps({
  text: { type: String, required: true },
  places: { type: Array, default: () => [] },
})
const parts = computed(() => {
  const cuts = [...new Set([0, props.text.length, ...props.places.flatMap(p => [p.start, p.end])])].sort((a, b) => a - b)
  return cuts.slice(0, -1).map((from, i) => ({
    text: props.text.slice(from, cuts[i + 1]),
    place: props.places.find(p => p.start <= from && p.end >= cuts[i + 1]),
  }))
})
</script>

<template><template v-for="(p, i) in parts" :key="i"><slot v-if="p.place" :name="p.place.name" :text="p.text"><mark :class="p.place.name">{{ p.text }}</mark></slot><template v-else>{{ p.text }}</template></template></template>

<style scoped>
mark { background: none; color: inherit; border-bottom: 2px solid; }
.inn { border-color: var(--color-transition-in); background: var(--color-transition-in-bg); }
.out { border-color: var(--color-transition-out); background: var(--color-transition-out-bg); }
</style>
