<script setup>
import { statusName } from '../config/statuses.js'

// How far a round has come in one place. No status means it does not exist there yet.
defineProps({ label: { type: String, required: true }, status: { type: String, default: null }, missing: { type: String, default: 'Ikke laget' } })
</script>

<template>
  <span class="edition"><i :class="status || 'none'" aria-hidden="true">{{ status === 'done' ? '✓' : '' }}</i><b>{{ label }}</b> {{ status ? statusName(status) : missing }}</span>
</template>

<style scoped>
.edition { display: inline-flex; align-items: center; gap: 6px; font-family: var(--font-ui); font-size: 0.85rem; color: var(--color-text-secondary); white-space: nowrap; }
b { font-weight: 600; color: var(--color-text); }
i { display: grid; place-items: center; width: 16px; height: 16px; border-radius: 50%; font: 700 11px/1 var(--font-ui); border: 2px solid var(--color-text-muted); }
.none { border-style: dashed; border-width: 1.5px; }
.draft { background: none; }
.inProgress { background: linear-gradient(90deg, var(--color-text-muted) 50%, transparent 50%); }
.review { background: var(--color-text-muted); }
.done { border: 0; background: var(--color-chain-ok); color: var(--color-bg-elevated); }
</style>
