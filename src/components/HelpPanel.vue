<script setup>
import { computed, nextTick, onBeforeUnmount, ref } from 'vue'
import SuggestionCard from './SuggestionCard.vue'
import { doing, useClaude } from '../composables/useClaude.js'
import { ASKS } from '../config/asks.js'
import { quickFixes } from '../rules/trim.js'

// Help with one question: changes a script can find by itself, and Claude when Skrive runs on this machine
const props = defineProps({
  question: { type: Object, required: true },
  number: { type: Number, default: 1 },
  channel: { type: String, default: 'app' },
  request: { type: Function, required: true }, // what Claude needs to know about the round
  check: { type: Function, default: null },
})
const emit = defineEmits(['use', 'chat', 'chat-from'])

const { available, asking, error, soFar, check: findClaude, ask, cancel } = useClaude()
findClaude()
onBeforeUnmount(cancel)

const cards = ref([]) // the suggestions on show
const panel = ref(null)
const said = ref('')
const seen = ref([])
let round = 0

const fixes = computed(() => quickFixes(props.question))
const asks = computed(() => ASKS.filter(a => !a.only || a.only === props.channel).filter(a => a.key !== 'info' || !fixes.value.some(f => f.key === 'move')))

async function show(list, by, asked) {
  round++
  cards.value = list.map((s, i) => ({ id: `${round}-${i}`, suggestion: { ...s, by, asked } }))
  await nextTick()
  panel.value?.querySelector('.suggestion')?.scrollIntoView({ block: 'nearest', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' })
}
function quick(fix) {
  said.value = ''
  show([{ reason: fix.reason, question: fix.question, ...(fix.extraInfo && { extraInfo: fix.extraInfo }) }], 'skrive', fix.label)
}
async function askClaude(task) {
  if (asking.value) return
  said.value = ''
  cards.value = []
  const answer = await ask(props.request({ ask: task.key, earlier: seen.value }))
  if (!answer) return
  const list = answer.suggestions.slice(0, 3)
  seen.value = [...seen.value, ...list].slice(-6)
  said.value = answer.message || (list.length ? '' : 'Ingen forslag denne gangen.')
  show(list, 'claude', task.label)
}
function use(suggestion) {
  emit('use', suggestion)
  cards.value = []
}
</script>

<template>
  <section v-if="fixes.length || available || cards.length" ref="panel" class="help" aria-label="Hjelp med spørsmålet">
    <div class="chips">
      <button v-for="f in fixes" :key="f.key" :disabled="asking" @click="quick(f)">{{ f.label }}</button>
      <template v-if="available"><button v-for="a in asks" :key="a.key" :disabled="asking" @click="askClaude(a)">{{ a.label }}</button></template>
    </div>
    <div v-if="available && !asking" class="talks">
      <button @click="emit('chat')">Snakk med Claude om spørsmålet</button>
      <button v-if="number < 10" @click="emit('chat-from')">Få forslag fra {{ number }} og ut</button>
    </div>
    <p v-if="asking" class="state" role="status">{{ doing(soFar) }} … <button @click="cancel">Stopp</button></p>
    <p v-if="error" class="state error" role="alert">{{ error }}</p>
    <p v-if="said" class="state" role="status">{{ said }}</p>
    <SuggestionCard v-for="c in cards" :key="c.id" :suggestion="c.suggestion" :question="question" :check="check" keep="Nei takk" @use="use" @keep="cards = cards.filter(x => x !== c)" />
  </section>
</template>

<style scoped>
.help { display: flex; flex-direction: column; gap: var(--space-md); font-family: var(--font-ui); }
.chips { display: flex; flex-wrap: wrap; gap: var(--space-sm); }
.chips button { min-height: 44px; padding: 0 var(--space-md); font-size: 0.9rem; border: 1px solid var(--color-border); border-radius: 22px; }
.chips button:hover:not(:disabled) { border-color: var(--color-text-secondary); }
button:disabled { opacity: 0.45; cursor: default; }
.talks { display: flex; flex-wrap: wrap; gap: 0 var(--space-lg); }
.talks button { min-height: 44px; font-size: 0.95rem; text-decoration: underline; text-underline-offset: 3px; }
.help :deep(.suggestion) { scroll-margin: 5rem 0; }
.state { font-size: 0.9rem; line-height: 1.5; color: var(--color-text-secondary); }
.state button { min-height: 44px; padding: 0 var(--space-sm); font-size: 0.9rem; color: var(--color-text); text-decoration: underline; text-underline-offset: 3px; }
.state.error { color: var(--color-chain-break); }
</style>
