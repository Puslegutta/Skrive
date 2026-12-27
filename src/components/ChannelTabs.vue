<script setup>
import { computed } from 'vue'
import { useLibrary } from '../composables/useLibrary.js'

defineProps({ current: { type: String, required: true } })
const { all, suggestions } = useLibrary()
const rounds = channel => all.value.filter(r => r.channel === channel).length || ''
const tabs = computed(() => [
  { key: 'app', to: '/', label: 'App', count: rounds('app') },
  { key: 'book', to: '/bok', label: 'Bok', count: rounds('book') },
  { key: 'suggestions', to: '/forslag', label: 'Forslag', count: suggestions.value.length || '' },
])
</script>

<template>
  <nav class="channels" aria-label="Innhold">
    <router-link v-for="t in tabs" :key="t.key" :to="t.to" :class="['channel', { active: t.key === current }]" :aria-current="t.key === current ? 'page' : undefined">
      {{ t.label }} <span class="channel-count">{{ t.count }}</span>
    </router-link>
  </nav>
</template>

<style scoped>
.channels { display: grid; grid-template-columns: repeat(3, 1fr); margin-bottom: var(--space-lg); border-bottom: 1px solid var(--color-border); }
.channel { display: flex; align-items: center; justify-content: center; gap: var(--space-xs); min-height: 44px; margin-bottom: -1px; font-family: var(--font-ui); font-size: 0.95rem; color: var(--color-text-secondary); border-bottom: 2px solid transparent; }
.channel.active { color: var(--color-text); font-weight: 600; border-bottom-color: var(--color-text); }
.channel-count { font-size: 0.8rem; font-weight: 400; color: var(--color-text-secondary); font-variant-numeric: tabular-nums; }
</style>
