<script setup>
defineProps({ notes: { type: Array, required: true } })
</script>

<template>
  <ul v-if="notes.length" class="notes">
    <li v-for="n in notes" :key="n.code + n.text" :class="n.level">{{ n.text }}</li>
  </ul>
</template>

<style scoped>
.notes { list-style: none; display: flex; flex-direction: column; gap: 2px; font-family: var(--font-ui); font-size: 0.85rem; line-height: 1.45; color: var(--color-text-secondary); }
.notes li { padding-left: 0.9rem; position: relative; }
.notes li::before { content: ''; position: absolute; left: 0; top: 0.5em; width: 6px; height: 6px; border-radius: 50%; background: var(--color-status-in-progress); }
.notes .fix { color: var(--color-text); }
.notes .fix::before { background: var(--color-chain-break); }
</style>
