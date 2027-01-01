<script setup>
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import ScopePicker from './ScopePicker.vue'
import SuggestionSteps from './SuggestionSteps.vue'
import { doing, useClaude } from '../composables/useClaude.js'
import { REVIEW, STARTS } from '../config/asks.js'
import { addTurn, fromAnswer, inWords, numbering, numbersOf, toSend, tokenFor, waitingIn } from '../composables/chats.js'
import { textsOf } from '../rules/suggest.js'
import { plain } from '../rules/text.js'

// A conversation with Claude about the round. Claude always reads all of it, and may change the questions that are picked
const props = defineProps({
  chat: { type: Object, required: true }, // from chats.js. The round keeps it, and it is written in here
  channel: { type: String, default: 'app' },
  questions: { type: Array, default: () => [] },
  openKey: { type: String, default: null }, // the question being written
  request: { type: Function, required: true }, // what Claude needs to know about the round
  check: { type: Function, required: true }, // gives the check for one question
  linksWith: { type: Function, required: true },
  broken: { type: Array, default: () => [] }, // links that do not hold in the round as it is now
})
const emit = defineEmits(['use', 'undo', 'show', 'open', 'accept-link', 'restart'])

const { asking, error, soFar, ask, cancel } = useClaude()
onBeforeUnmount(cancel)

const list = ref(null)
const field = ref(null)
const unfolded = ref(false) // the numbers are shown also while suggestions wait
const talk = computed(() => props.chat.talk)

const keys = computed(() => props.questions.map(q => q._key))
const picked = computed(() => numbersOf(props.chat.picked, keys.value))
const numberOf = computed(() => numbering(talk.value, keys.value))
const starts = computed(() => {
  const { question, several, round } = STARTS
  if (picked.value.length === 1 && picked.value[0] <= keys.value.length) return question[props.channel]
  if (picked.value.length) return picked.value.some(n => n <= keys.value.length) ? several[props.channel] : ['Foreslå nye spørsmål her']
  return [...(keys.value.length ? [REVIEW] : []), ...(keys.value.length < 10 ? ['Foreslå neste spørsmål', 'Skriv resten av runden'] : []), ...(keys.value.length ? round[props.channel] : [])]
})
const folded = computed(() => !unfolded.value && (asking.value || waitingIn(talk.value).length > 0))
const unanswered = computed(() => !asking.value && talk.value.at(-1)?.who === 'me')
const about = turn => inWords(numbersOf(turn.picked || [], keys.value))
/** What became of the suggestions in an older answer. */
const outcome = turn => [['used', 'satt inn'], ['kept', 'ikke brukt']].map(([state, name]) => {
  const numbers = [...new Set(turn.suggestions.filter(s => s.state === state).map(numberOf.value))].sort((a, b) => a - b)
  return numbers.length && `${inWords(numbers)} ${name}`
}).filter(Boolean).join(', ')

// The question that is opened is the one it is about, unless others are picked for the next message
watch(() => props.openKey, key => { if (!props.chat.byHand) props.chat.picked = key ? [key] : [] })
watch(() => talk.value.length, n => { if (!n) cancel() })
watch([soFar, asking], () => { if (asking.value) toEnd() })
watch(() => props.chat.text, fitField)
onMounted(() => {
  fitField()
  toEnd(true)
  if (matchMedia('(pointer: fine)').matches) field.value?.focus({ preventScroll: true })
})
async function fitField() {
  await nextTick()
  if (!field.value) return
  field.value.style.height = 'auto'
  field.value.style.height = `${field.value.scrollHeight + 2}px`
}

/** Follows the writing, but leaves the one who has scrolled up to read alone. */
async function toEnd(always = false) {
  const el = list.value
  const near = el && el.scrollHeight - el.scrollTop - el.clientHeight < 120
  await nextTick()
  if (el && (always || near)) el.scrollTop = el.scrollHeight
}
/** Scrolls up to an element when its top is out of sight. */
async function toTop(selector, gap = 0) {
  await nextTick()
  const el = [...(list.value?.querySelectorAll(selector) || [])].at(-1)
  if (el) list.value.scrollTop = Math.min(list.value.scrollTop, el.offsetTop - list.value.offsetTop - gap)
}

function pick(numbers) {
  props.chat.picked = numbers.map(n => tokenFor(n, keys.value))
  props.chat.byHand = true
}
/** `about` is for a message that is about other questions than the ones picked. */
async function send(words = props.chat.text, { about: other, review = words.trim() === REVIEW } = {}) {
  const mine = words.trim()
  if (!mine || asking.value) return
  talk.value.push({ who: 'me', text: mine, picked: [...(other || props.chat.picked)], ...(review && { review }) })
  if (words === props.chat.text) props.chat.text = ''
  props.chat.byHand = false
  unfolded.value = false
  toEnd(true)
  await reply()
}
async function reply() {
  const then = [...keys.value]
  const { picked: tokens = [], review } = talk.value.at(-1)
  const scope = numbersOf(tokens, then)
  const texts = props.questions.map(textsOf)
  const answer = await ask(props.request({ talk: toSend(talk.value, then), review, ...(scope.length && { scope }) }))
  if (!answer) return
  const newKeys = Object.fromEntries(waitingIn(talk.value).filter(s => s.isNew).map(s => [numberOf.value(s), s.key]))
  addTurn(talk.value, fromAnswer(answer, then, { scope: scope.length ? scope : null, texts, newKeys }), keys.value)
  // A long answer is read from the start, not from the end
  await toTop('.me', 16)
}
function use(turn, suggestion, chosen) {
  const at = talk.value.indexOf(turn)
  emit('use', suggestion, { ...chosen, by: 'claude', asked: talk.value.slice(0, at).findLast(t => t.who === 'me')?.text })
}
function step(suggestion) {
  toTop('.steps')
  emit('show', suggestion.key)
}
const repairSuggestion = (s, link) => send(`Forslaget til spørsmål ${numberOf.value(s)} bryter overgangen fra ${link.number} til ${link.number + 1}. Lag et nytt der overgangen holder.`, { about: [keys.value.includes(s.key) ? s.key : tokenFor(numberOf.value(s), keys.value)] })
const repairLink = link => send(`Overgangen fra ${link.number} til ${link.number + 1} henger ikke sammen lenger. Koble dem igjen med så små endringer som mulig.`, { about: [link.from, link.to] })

function onEnter(e) {
  if (e.shiftKey || e.isComposing) return
  e.preventDefault()
  send()
}
/** Goes to the suggestions, to the one for a question when it is given. */
function goTo(key) {
  const turn = talk.value.at(-1)
  const at = turn?.suggestions?.findIndex(s => s.state === 'open' && (!key || s.key === key)) ?? -1
  if (at >= 0) turn.at = at
  toTop('.steps')
}
defineExpose({ send, asking, goTo })
</script>

<template>
  <section class="chat" aria-label="Chat med Claude">
    <div ref="list" class="talk" role="log" aria-live="polite" tabindex="0">
      <div v-if="!talk.length" class="start">
        <p class="hello">Hva lurer du på?</p>
        <p>Claude leser alltid hele runden. Under velger du hvilke spørsmål som kan endres, og forslagene går du gjennom ett for ett.</p>
        <button v-for="s in starts" :key="s" @click="send(s)">{{ s }}</button>
      </div>

      <div v-for="(turn, i) in talk" :key="i" :class="['turn', turn.who]">
        <p v-if="turn.text" class="words">{{ turn.text }}</p>
        <p v-if="turn.who === 'me' && about(turn)" class="aside">Spørsmål {{ about(turn) }}</p>
        <template v-if="turn.suggestions?.length">
          <SuggestionSteps v-if="i === talk.length - 1" :turn="turn" :questions="questions" :number-of="numberOf" :check="check" :links-with="linksWith" :busy="asking" @use="(s, chosen) => use(turn, s, chosen)" @undo="emit('undo', $event)" @step="step" @open="emit('open', $event)" @repair="repairSuggestion" />
          <p v-else-if="outcome(turn)" class="aside">Spørsmål {{ outcome(turn) }}</p>
        </template>
      </div>

      <div v-if="asking" class="turn claude">
        <p v-if="soFar.message" class="words" aria-live="off">{{ soFar.message }}</p>
        <p v-if="!soFar.message || soFar.suggestions" class="doing">{{ doing(soFar) }}<span class="dots" aria-hidden="true"><i /><i /><i /></span></p>
      </div>
      <p v-if="unanswered" class="failed" role="alert">{{ error || 'Ble ikke besvart.' }} <button @click="reply">Prøv igjen</button></p>

      <div v-for="l in asking ? [] : broken" :key="l.id" class="break" role="status">
        <p>Overgangen fra {{ l.number }} til {{ l.number + 1 }} henger ikke sammen lenger: {{ l.out ? `«${l.out}»` : 'ordet ut mangler' }} → {{ l.inn ? `«${l.inn}»` : 'ordet inn mangler' }}.</p>
        <button class="yes" @click="repairLink(l)">La Claude ordne den</button>
        <button @click="emit('accept-link', l)">Den er fin</button>
      </div>
    </div>

    <form class="write" @submit.prevent="send()">
      <ScopePicker :picked="picked" :small="folded" :count="questions.length" :texts="questions.map(q => plain(q.question))" @pick="pick" @unfold="unfolded = true">
        <button v-if="talk.length" type="button" class="again" @click="emit('restart')">Ny samtale</button>
      </ScopePicker>
      <div class="line">
        <textarea ref="field" v-model="chat.text" rows="1" placeholder="Skriv til Claude" aria-label="Melding til Claude" enterkeyhint="send" @keydown.enter="onEnter" />
        <button v-if="asking" type="button" class="send stop" @click="cancel">Stopp</button>
        <button v-else class="send" :disabled="!chat.text.trim()">Send</button>
      </div>
    </form>
  </section>
</template>

<style scoped>
.chat { display: flex; flex-direction: column; width: 100%; height: 100%; min-height: 0; font-family: var(--font-ui); background: var(--color-bg-surface); border: 1px solid var(--color-border); border-radius: var(--radius-lg); overflow: hidden; }
.talk { flex: 1; min-height: 0; overflow-y: auto; overscroll-behavior: contain; display: flex; flex-direction: column; gap: var(--space-lg); padding: var(--space-lg) var(--space-md); }
.talk:focus-visible { outline: 2px solid var(--color-text-muted); outline-offset: -2px; }

.start { display: flex; flex-direction: column; align-items: flex-start; gap: var(--space-sm); margin: auto 0; font-size: 0.95rem; line-height: 1.5; color: var(--color-text-secondary); }
.start .hello { font-family: var(--font-body); font-size: 1.4rem; line-height: 1.3; color: var(--color-text); }
.start p + button { margin-top: var(--space-sm); }
.start button { min-height: 44px; padding: var(--space-sm) var(--space-md); font-size: 0.95rem; text-align: left; color: var(--color-text); background: var(--color-bg-elevated); border: 1px solid var(--color-border); border-radius: 22px; }
.start button:hover { border-color: var(--color-text-secondary); }

.turn { display: flex; flex-direction: column; gap: var(--space-md); }
.words { font-size: 1rem; line-height: 1.55; white-space: pre-wrap; overflow-wrap: anywhere; }
.me .words { align-self: flex-end; max-width: 85%; padding: 10px 14px; background: var(--color-border-subtle); border-radius: 16px 16px 4px 16px; }
.aside { font-size: 0.85rem; color: var(--color-text-secondary); }
.me .aside { align-self: flex-end; margin-top: calc(-1 * var(--space-sm)); }
.break { display: flex; flex-wrap: wrap; gap: var(--space-sm); padding: var(--space-md); font-size: 0.95rem; line-height: 1.45; border: 1px solid var(--color-chain-break); border-radius: var(--radius-md); }
.break p { flex: 1 1 100%; }
.break button { flex: 1; min-height: 44px; padding: 0 var(--space-sm); font-size: 0.95rem; font-weight: 600; border: 1px solid var(--color-border); border-radius: var(--radius-md); }
.break .yes { color: var(--color-bg); background: var(--color-primary); border-color: var(--color-primary); }

.doing { display: flex; align-items: baseline; gap: 6px; font-size: 0.9rem; color: var(--color-text-secondary); }
.dots { display: inline-flex; gap: 3px; }
.dots i { width: 4px; height: 4px; border-radius: 50%; background: currentColor; animation: blink 1.2s infinite; }
.dots i:nth-child(2) { animation-delay: 0.2s; }
.dots i:nth-child(3) { animation-delay: 0.4s; }
@keyframes blink { 0%, 60%, 100% { opacity: 0.25; } 30% { opacity: 1; } }
@media (prefers-reduced-motion: reduce) { .dots i { animation: none; } }
.failed { font-size: 0.9rem; color: var(--color-chain-break); }
.failed button { min-height: 44px; padding: 0 var(--space-sm); font-size: inherit; color: var(--color-text); text-decoration: underline; text-underline-offset: 3px; }

.write { display: flex; flex-direction: column; gap: var(--space-sm); padding: var(--space-sm) var(--space-md) var(--space-md); background: var(--color-bg-elevated); border-top: 1px solid var(--color-border); }
.again { margin-left: auto; text-decoration: underline; text-underline-offset: 3px; }
.line { display: grid; grid-template-columns: 1fr auto; align-items: end; gap: var(--space-sm); }
textarea { min-width: 0; min-height: 44px; max-height: 9.5rem; padding: 9px 12px; font-family: var(--font-ui); font-size: 1rem; line-height: 1.5; resize: none; background: var(--color-bg); border: 1px solid var(--color-border); border-radius: var(--radius-md); }
textarea:focus { border-color: var(--color-text-secondary); }
.send { min-width: 5rem; min-height: 44px; font-size: 0.95rem; font-weight: 600; color: var(--color-bg); background: var(--color-primary); border: 1px solid var(--color-primary); border-radius: var(--radius-md); }
.send.stop { color: var(--color-text); background: none; border-color: var(--color-border); }
.send:disabled { opacity: 0.45; cursor: default; }
</style>
