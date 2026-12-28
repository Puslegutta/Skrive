<script setup>
import { computed } from 'vue'
import ChangeRows from './ChangeRows.vue'
import { changes } from '../rules/suggest.js'

// What the help has changed in a round, newest first, like a git log
const props = defineProps({
  entries: { type: Array, required: true },
  numberOf: { type: Function, required: true }, // the number of a question now, or 0 when it is gone
})
const emit = defineEmits(['restore'])
const BY = { claude: 'Claude', skrive: 'Skrive' }

const when = iso => {
  const date = new Date(iso)
  return `${date.toLocaleDateString('no', { day: 'numeric', month: 'short' })} kl. ${date.toLocaleTimeString('no', { hour: '2-digit', minute: '2-digit' })}`
}
const list = computed(() => props.entries.map(e => ({
  ...e,
  rows: changes(e.before, e.final || e),
  number: props.numberOf(e.questionKey),
  title: e.asked || e.reason || 'Forslag',
  by: BY[e.by] || 'Forslag',
})).filter(e => e.rows.length))
</script>

<template>
  <details v-if="list.length" class="history">
    <summary>Endringer med hjelp <span>{{ list.length }}</span></summary>
    <ol>
      <li v-for="e in list" :key="e._id">
        <details>
          <summary>
            <span class="what">{{ e.number ? `Spørsmål ${e.number}` : 'Slettet spørsmål' }}: {{ e.title }}</span>
            <span class="when">{{ e.by }}, {{ e.saved ? when(e.decidedAt) : 'ikke lagret ennå' }}</span>
          </summary>
          <ChangeRows :rows="e.rows" />
          <button v-if="e.number" @click="emit('restore', e)">Ta tilbake det gamle</button>
        </details>
      </li>
    </ol>
  </details>
</template>

<style scoped>
.history { margin-bottom: var(--space-lg); font-family: var(--font-ui); }
summary { cursor: pointer; }
.history > summary { min-height: 44px; padding: 11px 0; font-size: 0.95rem; font-weight: 600; }
.history > summary span { font-weight: 400; color: var(--color-text-secondary); }
ol { list-style: none; border-top: 1px solid var(--color-border-subtle); }
li { border-bottom: 1px solid var(--color-border-subtle); }
li summary { display: flex; flex-direction: column; min-height: 44px; padding: var(--space-sm) 0; list-style: none; }
li summary::-webkit-details-marker { display: none; }
.what { font-size: 0.95rem; }
.when { font-size: 0.85rem; color: var(--color-text-secondary); }
li details[open] { padding-bottom: var(--space-md); }
li button { min-height: 44px; margin-top: var(--space-md); padding: 0 var(--space-md); font-size: 0.9rem; border: 1px solid var(--color-border); border-radius: var(--radius-md); }
</style>
