<script setup>
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import SuggestionCard from './SuggestionCard.vue'
import { doing, useClaude } from '../composables/useClaude.js'
import { STARTS } from '../config/asks.js'
import { fromAnswer, keepChat, readChat, toSend } from '../composables/chats.js'

// A conversation with Claude about the round. What it suggests can be used right from the chat
const props = defineProps({
  id: { type: String, required: true },
  channel: { type: String, default: 'app' },
  questions: { type: Array, default: () => [] },
  openKey: { type: String, default: null }, // the question being written
  request: { type: Function, required: true }, // what Claude needs to know about the round
  check: { type: Function, required: true }, // gives the check for one question
})
const emit = defineEmits(['use', 'show'])

const { asking, error, soFar, ask, cancel } = useClaude()
onBeforeUnmount(cancel)

const BLANK = { question: [], answer: [], options: [] }
const talk = ref(readChat(props.id))
const text = ref('')
const whole = ref(false) // about the whole round even though a question is open
const list = ref(null)
const field = ref(null)

const keys = computed(() => props.questions.map(q => q._key))
const open = computed(() => keys.value.indexOf(props.openKey))
const about = computed(() => (open.value >= 0 && !whole.value ? open.value : null))
const starts = computed(() => {
  if (about.value != null) return STARTS.question[props.channel]
  return [...(props.questions.length < 10 ? ['Foreslå neste spørsmål'] : []), ...(props.questions.length ? STARTS.round[props.channel] : [])]
})
const unanswered = computed(() => !asking.value && talk.value.at(-1)?.who === 'me')

watch(() => props.openKey, () => { whole.value = false })
watch(talk, () => keepChat(props.id, talk.value), { deep: true })
watch([soFar, asking], () => { if (asking.value) toEnd() })
watch(text, async () => {
  await nextTick()
  if (!field.value) return
  field.value.style.height = 'auto'
  field.value.style.height = `${field.value.scrollHeight + 2}px`
})
onMounted(() => {
  toEnd(true)
  if (matchMedia('(pointer: fine)').matches) field.value?.focus({ preventScroll: true })
})

/** Follows the writing, but leaves the one who has scrolled up to read alone. */
async function toEnd(always = false) {
  const el = list.value
  const near = el && el.scrollHeight - el.scrollTop - el.clientHeight < 120
  await nextTick()
  if (el && (always || near)) el.scrollTop = el.scrollHeight
}

async function send(words = text.value) {
  const mine = words.trim()
  if (!mine || asking.value) return
  talk.value.push({ who: 'me', text: mine })
  text.value = ''
  toEnd(true)
  await reply()
}
async function reply() {
  const then = [...keys.value]
  const answer = await ask(props.request(about.value)({ talk: toSend(talk.value, then) }))
  if (!answer) return
  talk.value.push(fromAnswer(answer, then))
  await nextTick()
  // A long answer is read from the start, not from the end
  const mine = [...(list.value?.querySelectorAll('.me') || [])].at(-1)
  if (mine) list.value.scrollTop = Math.min(list.value.scrollTop, mine.offsetTop - list.value.offsetTop - 16)
}
function use(turn, suggestion, chosen) {
  const asked = talk.value[talk.value.indexOf(turn) - 1]?.text
  emit('use', { key: suggestion.key, suggestion: { ...chosen, by: 'claude', asked }, done: key => { suggestion.key = key } })
  suggestion.state = 'used'
}
function restart() {
  cancel()
  talk.value = []
  error.value = ''
  field.value?.focus()
}
function onEnter(e) {
  if (e.shiftKey || e.isComposing) return
  e.preventDefault()
  send()
}
const questionOf = s => (s.key ? props.questions.find(q => q._key === s.key) || null : BLANK)
const nameOf = s => (s.key ? (keys.value.includes(s.key) ? `Spørsmål ${keys.value.indexOf(s.key) + 1}` : 'Et spørsmål som er slettet') : 'Nytt spørsmål')
const checkOf = s => (s.key && !keys.value.includes(s.key) ? null : props.check(s.key ? keys.value.indexOf(s.key) : props.questions.length))
</script>

<template>
  <section class="chat" aria-label="Chat med Claude">
    <div ref="list" class="talk" role="log" aria-live="polite" tabindex="0">
      <div v-if="!talk.length" class="start">
        <p class="hello">Hva lurer du på?</p>
        <p>Claude leser runden slik den er nå, og forslagene kan du sette rett inn.</p>
        <button v-for="s in starts" :key="s" @click="send(s)">{{ s }}</button>
      </div>

      <div v-for="(turn, i) in talk" :key="i" :class="['turn', turn.who]">
        <p v-if="turn.text" class="words">{{ turn.text }}</p>
        <div v-for="(s, j) in turn.suggestions" :key="j" class="offer">
          <p class="where">
            <button v-if="keys.includes(s.key)" @click="emit('show', s.key)">{{ nameOf(s) }}</button><template v-else>{{ nameOf(s) }}</template>
            <span v-if="s.state !== 'open'">{{ s.state === 'used' ? 'Satt inn' : 'Ikke brukt' }}</span>
          </p>
          <SuggestionCard v-if="s.state === 'open'" :suggestion="s" :question="questionOf(s)" :check="checkOf(s)" keep="Nei takk" @use="use(turn, s, $event)" @keep="s.state = 'kept'" />
        </div>
      </div>

      <div v-if="asking" class="turn claude">
        <p v-if="soFar.message" class="words" aria-live="off">{{ soFar.message }}</p>
        <p v-if="!soFar.message || soFar.suggestions" class="doing">{{ doing(soFar) }}<span class="dots" aria-hidden="true"><i /><i /><i /></span></p>
      </div>
      <p v-if="unanswered" class="failed" role="alert">{{ error || 'Stoppet.' }} <button @click="reply">Prøv igjen</button></p>
    </div>

    <form class="write" @submit.prevent="send()">
      <div class="tools">
        <div v-if="open >= 0" class="about" role="group" aria-label="Hva det gjelder">
          <button type="button" :aria-pressed="!whole" @click="whole = false">Spørsmål {{ open + 1 }}</button>
          <button type="button" :aria-pressed="whole" @click="whole = true">Hele runden</button>
        </div>
        <span v-else class="all">Om hele runden</span>
        <button v-if="talk.length" type="button" class="again" @click="restart">Ny samtale</button>
      </div>
      <div class="line">
        <textarea ref="field" v-model="text" rows="1" placeholder="Skriv til Claude" aria-label="Melding til Claude" enterkeyhint="send" @keydown.enter="onEnter" />
        <button v-if="asking" type="button" class="send stop" @click="cancel">Stopp</button>
        <button v-else class="send" :disabled="!text.trim()">Send</button>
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
.offer { display: flex; flex-direction: column; gap: 6px; }
.where { display: flex; justify-content: space-between; align-items: baseline; gap: var(--space-md); font-size: 0.85rem; font-weight: 600; color: var(--color-text-secondary); }
.where button { min-height: 32px; font-size: inherit; font-weight: inherit; text-decoration: underline; text-underline-offset: 3px; }
.where span { font-weight: 400; }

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
.tools { display: flex; align-items: center; justify-content: space-between; gap: var(--space-md); min-height: 44px; font-size: 0.85rem; color: var(--color-text-secondary); }
.about { display: flex; gap: var(--space-md); }
.about button, .again { min-height: 44px; font-size: inherit; white-space: nowrap; }
.about [aria-pressed='true'] { color: var(--color-text); font-weight: 600; box-shadow: inset 0 -2px var(--color-text); }
.again { text-decoration: underline; text-underline-offset: 3px; }
.line { display: grid; grid-template-columns: 1fr auto; align-items: end; gap: var(--space-sm); }
textarea { min-width: 0; min-height: 44px; max-height: 9.5rem; padding: 9px 12px; font-family: var(--font-ui); font-size: 1rem; line-height: 1.5; resize: none; background: var(--color-bg); border: 1px solid var(--color-border); border-radius: var(--radius-md); }
textarea:focus { border-color: var(--color-text-secondary); }
.send { min-width: 5rem; min-height: 44px; font-size: 0.95rem; font-weight: 600; color: var(--color-bg); background: var(--color-primary); border: 1px solid var(--color-primary); border-radius: var(--radius-md); }
.send.stop { color: var(--color-text); background: none; border-color: var(--color-border); }
.send:disabled { opacity: 0.45; cursor: default; }
</style>
