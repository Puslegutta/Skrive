<script setup>
import { computed, nextTick, onBeforeUnmount, ref } from 'vue'
import SuggestionCard from './SuggestionCard.vue'
import { useClaude } from '../composables/useClaude.js'
import { ASKS } from '../config/asks.js'
import { quickFixes } from '../rules/trim.js'

// Help with one question: changes a script can find by itself, and Claude when Skrive runs on this machine
const props = defineProps({
  question: { type: Object, required: true },
  channel: { type: String, default: 'app' },
  request: { type: Function, required: true }, // what Claude needs to know about the round
  check: { type: Function, default: null },
})
const emit = defineEmits(['use'])

const { available, asking, error, check: findClaude, ask, cancel } = useClaude()
findClaude()
onBeforeUnmount(cancel)

const cards = ref([]) // the suggestions on show
const panel = ref(null)
const wish = ref('')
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
  const text = wish.value.trim()
  if (asking.value || (!task && !text)) return
  said.value = ''
  cards.value = []
  const answer = await ask(props.request({ ask: task?.key, wish: text, earlier: seen.value }))
  if (!answer) return
  const list = answer.suggestions.slice(0, 3)
  seen.value = [...seen.value, ...list].slice(-6)
  said.value = answer.message || (list.length ? '' : 'Ingen forslag denne gangen.')
  show(list, 'claude', task?.label || text)
}
function use(suggestion) {
  emit('use', suggestion)
  cards.value = []
  wish.value = ''
}
</script>

<template>
  <section v-if="fixes.length || available || cards.length" ref="panel" class="help" aria-label="Hjelp med spørsmålet">
    <div class="chips">
      <button v-for="f in fixes" :key="f.key" :disabled="asking" @click="quick(f)">{{ f.label }}</button>
      <template v-if="available"><button v-for="a in asks" :key="a.key" :disabled="asking" @click="askClaude(a)">{{ a.label }}</button></template>
    </div>
    <form v-if="available" class="wish" @submit.prevent="askClaude(null)">
      <input v-model="wish" placeholder="Eller si hva du vil, til Claude" aria-label="Hva vil du at Claude skal gjøre?" :disabled="asking" />
      <button :disabled="asking || !wish.trim()">Spør</button>
    </form>
    <p v-if="asking" class="state" role="status">Claude leser runden og skriver. Det tar gjerne et halvt minutt. <button @click="cancel">Stopp</button></p>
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
.wish { display: grid; grid-template-columns: 1fr auto; gap: var(--space-sm); }
.wish input { min-width: 0; min-height: 44px; padding: 0 12px; font-family: var(--font-ui); font-size: 1rem; background: var(--color-bg); border: 1px solid var(--color-border); border-radius: var(--radius-sm); }
.wish input:focus { border-color: var(--color-text-secondary); }
.wish button { min-height: 44px; padding: 0 var(--space-md); font-size: 0.95rem; font-weight: 600; border: 1px solid var(--color-border); border-radius: var(--radius-md); }
.help :deep(.suggestion) { scroll-margin: 5rem 0; }
.state { font-size: 0.9rem; line-height: 1.5; color: var(--color-text-secondary); }
.state button { min-height: 44px; padding: 0 var(--space-sm); font-size: 0.9rem; color: var(--color-text); text-decoration: underline; text-underline-offset: 3px; }
.state.error { color: var(--color-chain-break); }
</style>
