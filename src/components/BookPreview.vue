<script setup>
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { isGap, linkPlace } from '../rules/links.js'
import { norwegian } from '../rules/norwegian.js'
import { normal, plain } from '../rules/text.js'
import LinkedText from './LinkedText.vue'

const props = defineProps({
  round: { type: Object, required: true },
  at: { type: Number, default: 0 },
})
const emit = defineEmits(['link', 'edit', 'write'])

const spread = ref(null)
const side = ref('questions') // which page a phone shows
const lit = ref(null) // the question a lit link leads into, or 'all'
const thread = ref('')
const full = ref([])
const wide = ref(true)

const list = computed(() => {
  const questions = props.round.questions || []
  return questions.map((q, i) => {
    const previous = questions[i - 1]
    const follows = questions[i + 1]
    const inn = i ? linkPlace(q, 'transitionIn') : null
    const out = follows ? linkPlace(q, 'transitionOut') : null
    const wordAfter = follows && linkPlace(follows, 'transitionIn')?.word
    return {
      key: q._key,
      text: norwegian(plain(q.question)),
      answer: norwegian(plain(q.answer)),
      info: norwegian(plain(q.extraInfo)),
      gap: isGap(previous, q),
      gapNext: !!follows && isGap(q, follows),
      inn: inn && { ...inn, name: 'inn' },
      out: out && { ...out, name: 'out' },
      wordAfter,
      // Written out only when the reader could not see it from the marked word alone
      turns: out && wordAfter && normal(out.word) !== normal(wordAfter),
    }
  })
})
const gaps = computed(() => list.value.some(q => q.gap))
const isLit = i => lit.value === 'all' || lit.value === i
const broken = i => i > 0 && !(list.value[i - 1].out && list.value[i].inn)

async function light(i) {
  lit.value = lit.value === i ? null : i
  await nextTick()
  draw()
  if (typeof lit.value !== 'number') return
  emit('link', i)
  // A phone shows one page, so turn it to where the word goes
  clearTimeout(turning)
  if (!wide.value) turning = setTimeout(() => { side.value = side.value === 'answers' ? 'questions' : 'answers' }, 900)
}
let turning
function show(page) {
  clearTimeout(turning)
  side.value = page
}
async function step(by) {
  const from = typeof lit.value === 'number' ? lit.value : by > 0 ? 0 : list.value.length
  const to = from + by
  if (to < 1 || to >= list.value.length) return
  lit.value = null
  await light(to)
}

/** A thread from the word in the answer to the word in the next question, when both pages are in view. */
function draw() {
  if (!spread.value) return
  wide.value = spread.value.clientWidth >= 560
  const pages = [...spread.value.querySelectorAll('.page')]
  full.value = pages.filter(p => p.offsetParent && p.querySelector('.list').scrollHeight > p.querySelector('.list').clientHeight + 2).map(p => p.dataset.page)
  const box = spread.value.getBoundingClientRect()
  const links = lit.value === 'all' ? list.value.map((_, i) => i).slice(1) : lit.value === null ? [] : [lit.value]
  thread.value = !wide.value ? '' : links.map(i => {
    const [a, b] = [`[data-out="${i - 1}"]`, `[data-inn="${i}"]`].map(s => spread.value.querySelector(s)?.getBoundingClientRect())
    if (!a?.width || !b?.width) return ''
    // It leaves along the line under the answer and comes up under the word, so it crosses as little text as it can
    const [x1, y1, x2, y2] = [a.left - box.left, a.bottom + 1 - box.top, b.left + b.width / 2 - box.left, b.bottom + 2 - box.top]
    const bend = Math.max(24, (x1 - x2) * 0.35)
    return `M${x1.toFixed(1)} ${y1.toFixed(1)}C${(x1 - bend).toFixed(1)} ${y1.toFixed(1)} ${(x2 + bend / 4).toFixed(1)} ${(y2 + 14).toFixed(1)} ${x2.toFixed(1)} ${y2.toFixed(1)}`
  }).join('')
}
watch([list, side], () => nextTick(draw), { deep: true })
watch(() => props.at, i => { if (i && lit.value !== 'all' && lit.value !== i) { lit.value = i; nextTick(draw) } })

let observer
onMounted(() => {
  observer = new ResizeObserver(draw)
  observer.observe(spread.value)
  document.fonts?.ready.then(draw)
})
onBeforeUnmount(() => { observer?.disconnect(); clearTimeout(turning) })
</script>

<template>
  <div class="book-preview">
    <div class="tabs" role="tablist" aria-label="Side i boka">
      <button role="tab" :aria-selected="side === 'questions'" @click="show('questions')">Spørsmål</button>
      <button role="tab" :aria-selected="side === 'answers'" @click="show('answers')">Svar</button>
    </div>

    <div ref="spread" class="spread" :data-side="side">
      <section class="page" data-page="Spørsmålssiden" aria-label="Spørsmålssiden">
        <h3><span>Runde</span> {{ round.roundNumber }}</h3>
        <ol class="list">
          <li v-for="(q, i) in list" :key="q.key">
            <button class="n" :aria-label="`Rediger spørsmål ${i + 1}`" @click="emit('write', i)">{{ i + 1 }}</button>
            <p><LinkedText :text="q.text" :places="q.inn?.field === 'question' ? [q.inn] : []"><template #inn="{ text }"><span role="button" tabindex="0" :class="['word', { gap: q.gap, lit: isLit(i) }]" :data-inn="i" @click="light(i)" @keydown.enter="light(i)"><span v-if="q.gap && !isLit(i)" class="line" aria-label="strek" /><template v-else>{{ text }}</template></span></template></LinkedText></p>
          </li>
        </ol>
        <p v-if="gaps" class="foot">En strek er et ord fra svaret rett før.</p>
      </section>

      <section class="page" data-page="Svarsiden" aria-label="Svarsiden">
        <h3><span>Svar</span> {{ round.roundNumber }}</h3>
        <ol class="list">
          <li v-for="(q, i) in list" :key="q.key">
            <span class="n">{{ i + 1 }}</span>
            <div>
              <p class="answer"><LinkedText :text="q.answer" :places="q.out?.field === 'answer' ? [q.out] : []"><template #out="{ text }"><span role="button" tabindex="0" :class="['word out', { lit: isLit(i + 1) }]" :data-out="i" @click="light(i + 1)" @keydown.enter="light(i + 1)">{{ text }}</span></template></LinkedText></p>
              <p v-if="q.info" class="info"><LinkedText :text="q.info" :places="q.out?.field === 'extraInfo' ? [q.out] : []"><template #out="{ text }"><span role="button" tabindex="0" :class="['word out', { lit: isLit(i + 1) }]" :data-out="i" @click="light(i + 1)" @keydown.enter="light(i + 1)">{{ text }}</span></template></LinkedText></p>
              <p v-if="q.turns || (q.out && !q.out.field)" class="turn"><span role="button" tabindex="0" :class="['word', { lit: isLit(i + 1) }]" v-bind="q.out.field ? {} : { 'data-out': i }" @click="light(i + 1)" @keydown.enter="light(i + 1)">{{ q.out.word }} blir {{ q.wordAfter || '…' }}</span></p>
            </div>
          </li>
        </ol>
      </section>
      <svg v-if="thread" class="thread" aria-hidden="true"><path :d="thread" /></svg>
    </div>

    <p v-if="full.length" class="warn">{{ full.join(' og ') }} er full. Kort ned et spørsmål eller en «Visste du».</p>
    <p v-if="typeof lit === 'number'" class="caption">
      <template v-if="broken(lit)">Koblingen fra {{ lit }} til {{ lit + 1 }} mangler et ord.</template>
      <template v-else><b>{{ list[lit - 1].out.word }}</b> fører fra svar {{ lit }} til spørsmål {{ lit + 1 }}<template v-if="list[lit].gap">, der leseren må fylle det inn</template>.</template>
      <button @click="emit('edit', lit)">Endre</button>
    </p>
    <div class="controls">
      <button aria-label="Forrige kobling" @click="step(-1)">&larr;</button>
      <button class="all" :aria-pressed="lit === 'all'" @click="light('all')">{{ lit === 'all' ? 'Skjul koblingene' : 'Vis alle koblinger' }}</button>
      <button aria-label="Neste kobling" @click="step(1)">&rarr;</button>
    </div>
  </div>
</template>

<style scoped>
.book-preview { container: book / inline-size; display: flex; flex-direction: column; align-items: center; gap: var(--space-md); width: 100%; }
.spread { position: relative; display: grid; grid-template-columns: 1fr 1fr; width: 100%; max-width: calc((100dvh - 15rem) * 1.263); min-width: min(100%, 560px); filter: drop-shadow(0 8px 18px var(--book-edge)); }
/* A page is 120 × 190 mm, and --mm is one of them */
.page { container-type: inline-size; min-width: 0; aspect-ratio: 120 / 190; position: relative; background: var(--book-paper); color: var(--book-ink); overflow: hidden; }
.page > * { --mm: calc(100cqw / 120); }
.page:first-child { box-shadow: inset -14px 0 18px -14px var(--book-edge); }
.page:nth-child(2) { box-shadow: inset 14px 0 18px -14px var(--book-edge); }
h3 { position: absolute; top: calc(11 * var(--mm)); left: calc(12 * var(--mm)); font: 400 calc(7.4 * var(--mm)) / 1 Klipp, sans-serif; }
h3 span { font-size: calc(4.4 * var(--mm)); }
.list { position: absolute; inset: calc(24 * var(--mm)) calc(12 * var(--mm)) calc(17 * var(--mm)); list-style: none; display: flex; flex-direction: column; justify-content: space-between; gap: calc(1.6 * var(--mm)); overflow: hidden; font: 400 calc(3.75 * var(--mm)) / 1.32 Kilde, var(--font-body); }
.list li { display: grid; grid-template-columns: calc(8 * var(--mm)) 1fr; flex: none; }
.n { font: 400 calc(3.1 * var(--mm)) / calc(4.95 * var(--mm)) Klipp, sans-serif; }
button.n { position: relative; align-self: start; text-align: left; color: inherit; }
button.n::after { content: ''; position: absolute; inset: -8px; }
.answer { font-weight: 650; }
.info { font-size: calc(3.2 * var(--mm)); color: var(--book-ink-soft); }
.turn { font-size: calc(3.2 * var(--mm)); font-style: italic; color: var(--book-ink-soft); }
.foot { position: absolute; left: calc(20 * var(--mm)); right: calc(12 * var(--mm)); bottom: calc(8.5 * var(--mm)); font: italic 400 calc(3.2 * var(--mm)) / 1.3 Kilde, var(--font-body); color: var(--book-ink-soft); }
.word { cursor: pointer; font: inherit; color: inherit; font-style: inherit; line-height: inherit; display: inline; text-align: inherit; border-radius: 2px; transition: background 0.2s, color 0.2s; }
.word.out { text-decoration: underline; text-decoration-thickness: calc(0.3 * var(--mm)); text-underline-offset: 0.18em; }
.word.lit { background: var(--game-red); color: var(--game-paper); border-radius: 0; box-shadow: 0 calc(0.4 * var(--mm)) var(--game-red), 0 calc(-0.4 * var(--mm)) var(--game-red); text-decoration: none; }
.line { display: inline-block; width: calc(15 * var(--mm)); border-bottom: calc(0.35 * var(--mm)) solid; }
.thread { position: absolute; inset: 0; width: 100%; height: 100%; pointer-events: none; overflow: visible; }
.thread path { fill: none; stroke: var(--game-red); stroke-width: 1.6; opacity: 0.75; }
.tabs { display: none; }
.controls { display: flex; align-items: center; gap: var(--space-sm); }
.controls button { min-width: 44px; min-height: 44px; padding: 0 var(--space-md); font-size: 0.9rem; border: 1px solid var(--color-border); border-radius: var(--radius-md); }
.controls .all { min-width: 11rem; font-weight: 600; }
.caption, .warn { font-family: var(--font-ui); font-size: 0.9rem; line-height: 1.45; text-align: center; color: var(--color-text-secondary); }
.caption button { min-height: 44px; padding: 0 var(--space-sm); font: inherit; color: var(--color-text); text-decoration: underline; text-underline-offset: 3px; }
.warn { color: var(--color-chain-break); }

@container book (max-width: 559px) {
  .tabs { display: grid; grid-template-columns: 1fr 1fr; width: 100%; max-width: 420px; }
  .tabs button { min-height: 44px; font-size: 0.95rem; color: var(--color-text-secondary); border-bottom: 2px solid var(--color-border); }
  .tabs [aria-selected='true'] { color: var(--color-text); font-weight: 600; border-color: var(--color-text); }
  .spread { grid-template-columns: 1fr; min-width: 0; max-width: 420px; }
  .spread[data-side='questions'] .page:nth-child(2), .spread[data-side='answers'] .page:first-child { display: none; }
}
</style>
