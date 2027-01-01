<script setup>
import TextDiff from './TextDiff.vue'

// Before and after for each field that changes. With `editable`, a new text can be written on, or left out
const props = defineProps({
  rows: { type: Array, required: true }, // [{ field, label, from, to, original? }]
  editable: { type: Array, default: () => [] },
  options: { type: Array, default: null }, // the wrong answers one by one, when they can be written on
  left: { type: Array, default: () => [] }, // the fields that are not taken along
})
const emit = defineEmits(['edit', 'leave'])
const withOption = (i, value) => props.options.map((o, j) => (j === i ? value : o))
const leaves = row => props.left.includes(row.field)
</script>

<template>
  <div class="changes">
    <section v-for="row in rows" :key="row.field" :class="{ left: leaves(row) }">
      <h4>{{ row.label }}
        <button v-if="editable.length && rows.length > 1" :aria-pressed="!leaves(row)" @click="emit('leave', row.field)">{{ leaves(row) ? 'Ta med' : 'Ikke ta med' }}</button>
      </h4>
      <p v-if="row.from" class="old"><span class="sign" aria-label="Før">−</span><TextDiff :from="row.from" :to="row.to" side="old" /></p>
      <div v-if="!leaves(row) && row.field === 'options' && options && editable.includes('options')" class="new">
        <span class="sign" aria-label="Etter">+</span>
        <div class="options"><input v-for="(o, i) in options" :key="i" :value="o" lang="no" :aria-label="`Galt svar ${i + 1}, kan endres`" @input="emit('edit', 'options', withOption(i, $event.target.value))" /></div>
      </div>
      <div v-else-if="!leaves(row) && editable.includes(row.field)" class="new">
        <span class="sign" aria-label="Etter">+</span>
        <!-- The marked text lies under the field you write in, so both are the same text in the same place -->
        <div class="write">
          <p aria-hidden="true"><TextDiff :from="row.from" :to="row.to" side="new" />&#8203;</p>
          <textarea :value="row.to" rows="1" spellcheck="true" lang="no" :aria-label="`${row.label}, kan endres`" @input="emit('edit', row.field, $event.target.value.replace(/\n/g, ' '))" />
        </div>
      </div>
      <p v-else-if="!leaves(row) && row.to" class="new"><span class="sign" aria-label="Etter">+</span><TextDiff :from="row.from" :to="row.to" side="new" /></p>
      <p v-else-if="!leaves(row)" class="new none"><span class="sign">+</span>Tas bort</p>
    </section>
  </div>
</template>

<style scoped>
.changes { display: flex; flex-direction: column; gap: var(--space-md); }
h4 { display: flex; align-items: center; justify-content: space-between; min-height: 1.6rem; font-family: var(--font-ui); font-size: 0.85rem; font-weight: 600; color: var(--color-text-secondary); }
h4 button { position: relative; font-size: 0.85rem; font-weight: 400; color: var(--color-text-secondary); text-decoration: underline; text-underline-offset: 3px; }
h4 button::after { content: ''; position: absolute; inset: -12px -8px; }
.old, .new { display: grid; grid-template-columns: 1.1rem 1fr; font-family: var(--font-body); font-size: 1rem; line-height: 1.5; }
.old { color: var(--color-text-secondary); }
.new { font-size: 1.1rem; }
.sign { font-family: var(--font-ui); color: var(--color-text-secondary); user-select: none; }
.none { color: var(--color-text-secondary); }
.left .old { grid-template-columns: 1.1rem 1fr; opacity: 0.7; }
.write { display: grid; border-bottom: 1px solid var(--color-border); }
.write > * { grid-area: 1 / 1; font: inherit; line-height: inherit; overflow-wrap: anywhere; white-space: pre-wrap; }
.write textarea { width: 100%; padding: 0; color: transparent; caret-color: var(--color-text); resize: none; overflow: hidden; }
.write textarea::selection { background: var(--color-focus-ring); }
.options { display: flex; flex-direction: column; gap: var(--space-xs); }
.options input { width: 100%; padding: 2px 0; font: inherit; border-bottom: 1px solid var(--color-border); }
.options input:focus { border-bottom-color: var(--color-text); }
.write:focus-within { border-bottom-color: var(--color-text); }
</style>
