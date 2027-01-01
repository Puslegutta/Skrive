<script setup>
import { computed } from 'vue'
import SuggestionCard from './SuggestionCard.vue'
import { inWords } from '../composables/chats.js'
import { plain } from '../rules/text.js'

// Goes through the suggestions one at a time. Each stands between the answer before it and the question after it
const props = defineProps({
  turn: { type: Object, required: true },
  questions: { type: Array, required: true },
  numberOf: { type: Function, required: true },
  check: { type: Function, required: true }, // gives the check for the question at a place
  linksWith: { type: Function, required: true }, // what a suggestion does to the links on each side
  busy: { type: Boolean, default: false },
})
const emit = defineEmits(['use', 'keep', 'undo', 'step', 'open', 'repair'])
const BLANK = { question: [], answer: [], options: [] }
const DECIDED = { used: 'Satt inn', kept: 'Ikke brukt', replaced: 'Erstattet' }

const list = computed(() => props.turn.suggestions)
const at = computed(() => Math.min(props.turn.at || 0, list.value.length - 1))
const now = computed(() => list.value[at.value])
const place = computed(() => props.questions.findIndex(q => q._key === now.value.key))
const gone = computed(() => place.value < 0 && !(now.value.isNew && now.value.state !== 'used'))
const number = computed(() => props.numberOf(now.value))
const question = computed(() => props.questions[place.value] || (gone.value ? null : BLANK))
const before = computed(() => (gone.value ? null : props.questions[number.value - 2]))
const after = computed(() => (place.value < 0 ? null : props.questions[place.value + 1]))
/** Several for the same question are told apart. */
const same = computed(() => list.value.filter(s => s.key === now.value.key))
const title = computed(() => (gone.value ? 'Et spørsmål som er slettet' : `${place.value < 0 ? 'Nytt spørsmål' : 'Spørsmål'} ${number.value}${same.value.length > 1 ? `, variant ${same.value.indexOf(now.value) + 1} av ${same.value.length}` : ''}`))
const links = computed(() => (now.value.state === 'open' && !gone.value ? props.linksWith(now.value) : { broken: [], together: [] }))

const left = computed(() => list.value.filter(s => s.state === 'open').length)
const numbers = state => [...new Set(list.value.filter(s => s.state === state).map(props.numberOf))].sort((a, b) => a - b)
const summary = computed(() => {
  const [used, all] = [numbers('used'), [...new Set(list.value.map(props.numberOf))]]
  if (!used.length) return 'Ingen av forslagene er brukt.'
  const others = all.filter(n => !used.includes(n)).sort((a, b) => a - b)
  return `${inWords(used)} er satt inn${others.length ? `, ${inWords(others)} er som før` : ''}.`
})

function go(to) {
  if (to < 0 || to >= list.value.length || to === at.value) return
  props.turn.at = to
  emit('step', list.value[to])
}
/** After a decision comes the next one that waits. */
function onward() {
  const order = [...list.value.keys()]
  const next = [...order.slice(at.value + 1), ...order.slice(0, at.value)].find(i => list.value[i].state === 'open')
  if (next != null) go(next)
}
function use(chosen) {
  const s = now.value
  emit('use', s, chosen)
  for (const other of list.value) if (other !== s && other.key === s.key && other.state === 'open') other.state = 'kept'
  onward()
}
function keep() {
  now.value.state = 'kept'
  onward()
}
function onKey(e) {
  if (e.target.matches('input, textarea') || e.metaKey || e.ctrlKey || e.altKey) return
  if (e.key === 'ArrowLeft') go(at.value - 1)
  else if (e.key === 'ArrowRight') go(at.value + 1)
}
</script>

<template>
  <section class="steps" aria-label="Forslag" @keydown="onKey">
    <header v-if="list.length > 1">
      <div class="bar">
        <button :disabled="at === 0" @click="go(at - 1)">Forrige</button>
        <p aria-live="polite">Forslag {{ at + 1 }} av {{ list.length }}</p>
        <button :disabled="at === list.length - 1" @click="go(at + 1)">Neste</button>
      </div>
      <div class="marks">
        <button v-for="(s, i) in list" :key="i" :class="s.state" :aria-current="i === at ? 'step' : undefined" :aria-label="`Forslag til spørsmål ${numberOf(s)}${DECIDED[s.state] ? `, ${DECIDED[s.state].toLowerCase()}` : ''}`" @click="go(i)">{{ numberOf(s) }}<i v-if="s.state !== 'open'" aria-hidden="true">{{ s.state === 'used' ? '\u2713' : '\u2212' }}</i></button>
      </div>
    </header>

    <div class="one">
      <p class="where"><button v-if="place >= 0" @click="emit('open', now.key)">{{ title }}</button><template v-else>{{ title }}</template></p>
      <p v-if="before" class="near">Etter svaret «{{ plain(before.answer) }}»</p>

      <SuggestionCard v-if="now.state === 'open'" :key="`${now.key}-${at}`" :suggestion="now" :question="question" :check="check(place < 0 ? questions.length : place)" keep="Nei takk" @edit="now.edit = $event" @use="use" @keep="keep">
        <div v-for="l in links.broken" :key="l.id" class="break">
          <p>Overgangen fra {{ l.number }} til {{ l.number + 1 }} holder ikke med dette: {{ l.out ? `«${l.out}»` : 'ordet ut mangler' }} → {{ l.inn ? `«${l.inn}»` : 'ordet inn mangler' }}.</p>
          <button :disabled="busy" @click="emit('repair', now, l)">La Claude rette forslaget</button>
        </div>
        <p v-for="l in links.together" :key="l.id" class="with">Henger sammen med forslaget til spørsmål {{ l.from === now.key ? l.number + 1 : l.number }}. Bruk begge, ellers må overgangen ordnes.</p>
      </SuggestionCard>
      <div v-else class="decided">
        <p><b>{{ DECIDED[now.state] }}.</b> {{ plain(question?.question) }}</p>
        <button v-if="now.state === 'used' && now.helpId" @click="emit('undo', now)">Angre</button>
        <button v-else-if="now.state === 'kept' && !gone" @click="now.state = 'open'">Se på det igjen</button>
      </div>

      <p v-if="after" class="near">Før spørsmål {{ place + 2 }}: {{ plain(after.question) }}</p>
    </div>

    <p v-if="!left" class="summary" role="status">Du har tatt stilling til alt. {{ summary }} Samtalen ryddes bort når runden er lagret og du går ut av den.</p>
  </section>
</template>

<style scoped>
.steps { display: flex; flex-direction: column; gap: var(--space-md); }
/* The list it scrolls in has padding at the top, and the header must cover that too */
header { position: sticky; top: calc(-1 * var(--space-lg)); z-index: 2; margin: 0 calc(-1 * var(--space-md)); padding: 0 var(--space-md) var(--space-sm); background: var(--color-bg-surface); border-bottom: 1px solid var(--color-border); }
.bar { display: grid; grid-template-columns: 5rem 1fr 5rem; align-items: center; font-size: 0.9rem; }
.bar p { text-align: center; color: var(--color-text-secondary); }
.bar button { min-height: 44px; font-size: 0.95rem; font-weight: 600; text-align: left; }
.bar button:last-child { text-align: right; }
.bar button:disabled { opacity: 0.35; cursor: default; }
.marks { display: flex; flex-wrap: wrap; gap: 4px; }
.marks button { position: relative; flex: 1; min-width: 28px; max-width: 44px; height: 36px; font-size: 0.9rem; border: 1px solid var(--color-border); border-radius: var(--radius-sm); background: var(--color-bg-elevated); }
.marks i { margin-left: 2px; font-style: normal; font-size: 0.8rem; }
.marks .used { background: var(--color-new-bg); }
.marks .kept, .marks .replaced { color: var(--color-text-muted); background: none; }
.marks [aria-current] { border: 2px solid var(--color-text); font-weight: 600; }

.one { display: flex; flex-direction: column; gap: 6px; }
.where { font-size: 0.95rem; font-weight: 600; }
.where button { min-height: 32px; font-size: inherit; font-weight: inherit; text-decoration: underline; text-underline-offset: 3px; }
.near { font-size: 0.9rem; line-height: 1.45; color: var(--color-text-secondary); }
.break, .with { font-size: 0.9rem; line-height: 1.45; }
.break p { color: var(--color-chain-break); }
.break button, .decided button { min-height: 44px; font-size: 0.9rem; text-decoration: underline; text-underline-offset: 3px; }
.break button:disabled { opacity: 0.45; cursor: default; }
.with { color: var(--color-text-secondary); }
.decided { display: flex; align-items: center; justify-content: space-between; gap: var(--space-md); min-height: 60px; padding: var(--space-sm) var(--space-md); font-size: 0.95rem; line-height: 1.45; border: 1px solid var(--color-border); border-radius: var(--radius-md); }
.decided button { flex: none; }
.summary { font-size: 0.95rem; line-height: 1.5; }
button:focus-visible { outline: 2px solid var(--color-text); outline-offset: 1px; }
</style>
