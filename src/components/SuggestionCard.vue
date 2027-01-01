<script setup>
import { computed, ref, watch } from 'vue'
import ChangeRows from './ChangeRows.vue'
import NoteList from './NoteList.vue'
import { applySuggestion, changes, chosenFrom, isStale, textsOf } from '../rules/suggest.js'
import { quickFixes } from '../rules/trim.js'
import { plain, wordCount } from '../rules/text.js'

const props = defineProps({
  suggestion: { type: Object, required: true },
  question: { type: Object, default: null },
  busy: { type: Boolean, default: false },
  keep: { type: String, default: 'Behold min' }, // what the way out is called
  check: { type: Function, default: null }, // gives the notes a changed question would get
})
const emit = defineEmits(['use', 'keep', 'edit'])
const WRITABLE = ['question', 'answer', 'options', 'extraInfo', 'transitionIn', 'transitionOut']

const stale = computed(() => !!props.suggestion.before && isStale(props.question, props.suggestion))
const before = computed(() => (props.question ? textsOf(props.question) : { ...textsOf(null), ...props.suggestion.before }))
// The text can be changed before it is used: a suggestion is a start, not an answer
const texts = ref({ ...props.suggestion, ...props.suggestion.edit?.texts })
const left = ref([...(props.suggestion.edit?.left || [])])
// Only the texts that are written on, so the one who keeps the suggestion can keep them too
const edit = computed(() => ({ texts: Object.fromEntries(WRITABLE.filter(f => texts.value[f] !== props.suggestion[f]).map(f => [f, texts.value[f]])), left: left.value }))
watch(edit, () => emit('edit', edit.value))
const rows = computed(() => changes(before.value, texts.value))
const length = computed(() => {
  const row = rows.value.find(r => r.field === 'question')
  return row ? `${wordCount(row.from)} → ${wordCount(row.to)} ord. ` : ''
})

/** What is taken along, as a suggestion of its own. */
const chosen = computed(() => chosenFrom({ ...props.suggestion, edit: edit.value }))
const nothing = computed(() => rows.value.every(r => left.value.includes(r.field)))
const trouble = computed(() => (props.question && props.check ? props.check(applySuggestion(props.question, chosen.value)) : []))

/** The suggestion cuts something a reader might like to know afterwards. */
const rescue = computed(() => {
  if (!props.question || texts.value.extraInfo != null || !texts.value.question) return null
  const fix = quickFixes(props.question).find(f => f.key === 'move')
  const kept = fix && plain(props.question.question).length - texts.value.question.length < 8
  return fix && !kept ? fix.extraInfo : null
})
function toggle(field) {
  left.value = left.value.includes(field) ? left.value.filter(f => f !== field) : [...left.value, field]
}
</script>

<template>
  <div class="suggestion">
    <ChangeRows :rows="rows" :options="texts.options" :editable="WRITABLE" :left="left" @edit="(field, value) => (texts[field] = value)" @leave="toggle" />
    <button v-if="rescue" class="rescue" @click="texts.extraInfo = rescue">Ta vare på det som ble kuttet, i Visste du</button>
    <p class="why">{{ length }}{{ suggestion.reason }}
      <a v-if="suggestion.source" :href="suggestion.source" target="_blank" rel="noopener">Kilde</a>
    </p>
    <p v-if="suggestion.verify" class="verify"><b>Må slås opp:</b> {{ suggestion.verify }}</p>
    <NoteList v-if="trouble.length" :notes="trouble" />
    <p v-if="stale" class="verify">Du har endret spørsmålet etter at forslaget ble laget.</p>
    <slot />
    <div class="actions">
      <button class="keep" :disabled="busy" @click="emit('keep')">{{ keep }}</button>
      <button class="use" :disabled="busy || !question || nothing" @click="emit('use', chosen)">Bruk forslaget</button>
    </div>
  </div>
</template>

<style scoped>
.suggestion { display: flex; flex-direction: column; gap: var(--space-md); padding: var(--space-md); background: var(--color-bg-surface); border: 1px solid var(--color-border); border-radius: var(--radius-md); }
.why, .verify { font-family: var(--font-ui); font-size: 0.9rem; line-height: 1.45; color: var(--color-text-secondary); }
.why a { text-decoration: underline; white-space: nowrap; }
.verify { color: var(--color-text); }
.verify b { color: var(--color-chain-break); }
.rescue { align-self: start; min-height: 44px; font-size: 0.9rem; text-align: left; text-decoration: underline; text-underline-offset: 3px; }
.actions { display: grid; grid-template-columns: 1fr 1fr; gap: var(--space-sm); }
.actions button { min-height: 44px; font-size: 0.95rem; font-weight: 600; border-radius: var(--radius-md); border: 1px solid var(--color-border); }
.actions .use { background: var(--color-primary); border-color: var(--color-primary); color: var(--color-bg); }
.actions button:disabled { opacity: 0.5; }
</style>
