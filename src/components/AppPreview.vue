<script setup>
import { computed, nextTick, ref, watch } from 'vue'
import { linkPlace } from '../rules/links.js'
import { norwegian } from '../rules/norwegian.js'
import { plain } from '../rules/text.js'
import LinkedText from './LinkedText.vue'
import { askerName } from '../config/askers.js'

const props = defineProps({
  round: { type: Object, required: true },
  at: { type: Number, default: 0 },
})
const emit = defineEmits(['update:at', 'edit', 'write'])

const questions = computed(() => (props.round.questions || []).map(toScreen))
const chosen = ref(null) // the option tapped, or -1 when the answer was only shown
const phone = ref(null)
const leaving = ref(null) // the screen on its way out
const flying = ref(false)

const q = computed(() => questions.value[props.at])
const next = computed(() => questions.value[props.at + 1])
const answered = computed(() => chosen.value !== null)
/** Why the word does not fly on, if it does not. */
const broken = computed(() => {
  if (!next.value) return ''
  if (!q.value.out && !next.value.inn) return 'Ingen kobling til neste spørsmål'
  if (!q.value.out) return 'Ordet ut av dette svaret mangler'
  if (!next.value.inn) return 'Ordet inn i neste spørsmål mangler'
  return ''
})

function toScreen(question) {
  const right = plain(question.answer).trim()
  const wrong = [...new Set((question.options || []).map(o => o?.trim()).filter(Boolean))].filter(o => o !== right)
  const inn = linkPlace(question, 'transitionIn')
  const out = linkPlace(question, 'transitionOut')
  return {
    key: question._key,
    asker: askerName(question.asker),
    text: norwegian(plain(question.question)),
    info: norwegian(plain(question.extraInfo)),
    options: (right ? shuffled([right, ...wrong], plain(question.question)) : wrong).map(text => ({ text: norwegian(text), right: text === right })),
    inn,
    out,
  }
}

/** The same order every time for the same question. */
function shuffled(list, seed) {
  const number = text => [...text].reduce((n, c) => Math.imul(n ^ c.charCodeAt(0), 16777619) >>> 0, 2166136261)
  return [...list].sort((a, b) => number(a + seed) - number(b + seed))
}
const placesIn = (screen, field) => ['inn', 'out'].filter(n => screen[n]?.field === field && (n === 'inn' || answered.value)).map(name => ({ ...screen[name], name }))

function go(to) {
  if (to < 0 || to >= questions.value.length) return
  chosen.value = null
  emit('update:at', to)
}
watch(() => props.at, () => { if (!flying.value) chosen.value = null })

/** The word lifts off the answer, crosses to the next question and lands in its place there, like in the app. */
async function fly() {
  if (flying.value || !next.value) return
  const box = phone.value.getBoundingClientRect()
  const spot = el => {
    const r = el?.getBoundingClientRect()
    return r && { x: r.left - box.left, y: r.top - box.top, w: r.width, h: r.height }
  }
  const outWord = phone.value.querySelector('.screen .out')
  const from = spot(outWord)
  const [word, nextWord] = [q.value.out?.word, next.value.inn?.word]
  const size = outWord && getComputedStyle(outWord).fontSize
  flying.value = true
  leaving.value = phone.value.querySelector('.screen').cloneNode(true).innerHTML
  chosen.value = null
  emit('update:at', props.at + 1)
  await nextTick()
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches
  const slide = { duration: calm ? 1 : 760, easing: 'cubic-bezier(.45,.05,.2,1)', fill: 'both' }
  const inWord = phone.value.querySelector('.screen .inn')
  const to = spot(inWord) || (from && nextWord ? { x: box.width / 2 - from.w / 2, y: box.height * 0.1, w: from.w, h: from.h } : null)
  const running = [
    phone.value.querySelector('.old').animate([{ transform: 'none', opacity: 1 }, { transform: 'translateX(-100%)', opacity: 0.4 }], slide),
    phone.value.querySelector('.screen').animate([{ transform: 'translateX(100%)' }, { transform: 'none' }], slide),
  ]
  if (from && to) {
    const tile = phone.value.querySelector('.tile')
    const [a, b] = tile.children
    a.textContent = word
    b.textContent = nextWord || word
    tile.style.fontSize = size
    tile.hidden = false
    if (inWord) inWord.style.opacity = 0
    const w = Math.max(from.w, to.w)
    const [x, y] = [to.x + to.w / 2 - w / 2, to.y + to.h / 2 - from.h / 2]
    tile.style.width = `${w + 8}px`
    running.push(
      tile.animate([
        { transform: `translate(${from.x + from.w / 2 - w / 2 - 4}px, ${from.y}px)` },
        { transform: `translate(${(from.x + x) / 2}px, ${Math.min(from.y, y) - box.height * 0.04}px) scale(1.15)`, offset: 0.5 },
        { transform: `translate(${x - 4}px, ${y}px)` },
      ], { ...slide, duration: calm ? 1 : 900 }),
      a.animate([{ opacity: 1, offset: 0.45 }, { opacity: 0, offset: 0.6 }], { ...slide, duration: calm ? 1 : 900 }),
      b.animate([{ opacity: 0, offset: 0.45 }, { opacity: 1, offset: 0.6 }], { ...slide, duration: calm ? 1 : 900 }),
    )
  }
  await Promise.all(running.map(r => r.finished)).catch(() => {})
  running.forEach(r => r.cancel())
  if (inWord) inWord.style.opacity = ''
  leaving.value = null
  flying.value = false
  const tile = phone.value?.querySelector('.tile')
  if (tile) tile.hidden = true
}
/** Straight to what happens between this question and the next. */
async function playLink() {
  chosen.value = -1
  await nextTick()
  setTimeout(fly, 700)
}
</script>

<template>
  <div class="app-preview">
    <div v-if="q" ref="phone" class="phone">
      <div v-if="leaving" class="layer old" aria-hidden="true" v-html="leaving" />
      <div class="layer screen">
        <div class="dots" aria-hidden="true"><i v-for="(x, i) in questions" :key="x.key" :class="{ now: i === at, past: i < at }" /></div>
        <p v-if="q.inn && !q.inn.field && at" class="loose"><span class="inn">{{ q.inn.word }}</span></p>
        <p v-if="q.asker" class="asker"><span>{{ q.asker }} spør</span></p>
        <div class="frame" @click="emit('write', at)"><p class="question" :style="{ '--size': q.text.length > 190 ? 18 : q.text.length > 130 ? 21 : 25 }"><LinkedText :text="q.text" :places="placesIn(q, 'question')"><template #inn="{ text }"><b class="inn">{{ text }}</b></template><template #out="{ text }"><b class="out">{{ text }}</b></template></LinkedText><template v-if="!q.text">Spørsmålet er tomt</template></p></div>
        <div class="answers">
          <template v-for="(o, i) in q.options" :key="i">
            <button v-if="!answered || o.right || chosen === i" :class="['answer', answered && (o.right ? 'right' : 'wrong')]" :disabled="answered" @click="chosen = i">
              <span class="letter">{{ 'ABCDEF'[i] }}</span>
              <span class="says"><LinkedText v-if="o.right" :text="o.text" :places="placesIn(q, 'answer').filter(p => p.name === 'out')"><template #out="{ text }"><b class="out">{{ text }}</b></template></LinkedText><template v-else>{{ o.text }}</template></span>
              <span class="letter">{{ answered ? (o.right ? '✓' : '✕') : '' }}</span>
            </button>
          </template>
          <p v-if="!answered && q.options.length < 2" class="missing">Mangler gale svar</p>
        </div>
        <p v-if="answered && q.info" class="fact"><LinkedText :text="q.info" :places="placesIn(q, 'extraInfo').filter(p => p.name === 'out')"><template #out="{ text }"><b class="out">{{ text }}</b></template></LinkedText></p>
        <p v-if="answered && q.out && !q.out.field" class="loose"><span class="out">{{ q.out.word }}</span></p>
        <button v-if="answered && next" class="onward" @click="fly">Neste spørsmål</button>
        <p v-else-if="answered" class="missing">Runden er ferdig</p>
      </div>
      <div class="tile" hidden aria-hidden="true"><span /><span /></div>
    </div>
    <p v-else class="empty">Ingen spørsmål ennå.</p>

    <p v-if="broken" class="broken">{{ broken }}. <button @click="emit('edit', at + 1)">Lag koblingen</button></p>
    <div v-if="q" class="controls">
      <button aria-label="Forrige spørsmål" :disabled="!at || flying" @click="go(at - 1)">&larr;</button>
      <button class="play" :disabled="!next || flying" @click="playLink">Vis overgangen</button>
      <button aria-label="Neste spørsmål" :disabled="!next || flying" @click="go(at + 1)">&rarr;</button>
    </div>
    <button v-if="q" class="write" @click="emit('write', at)">Rediger spørsmål {{ at + 1 }}</button>
  </div>
</template>

<style scoped>
.app-preview { width: 100%; display: flex; flex-direction: column; align-items: center; gap: var(--space-md); }
/* 375 wide on the drawing board. --u is one of those pixels, so the whole phone shrinks and grows as one */
.phone { container-type: inline-size; position: relative; width: clamp(260px, calc((100dvh - 20rem) * 0.54), min(100%, 390px)); aspect-ratio: 375 / 700; overflow: hidden; border-radius: 28px; border: 8px solid var(--game-ink); background: var(--game-wall); color: var(--game-ink); font-family: Grotesk, var(--font-ui); }
.layer { --u: calc(100cqw / 375); position: absolute; inset: 0; display: flex; flex-direction: column; gap: calc(14 * var(--u)); padding: calc(18 * var(--u)) calc(20 * var(--u)); }
.dots { display: flex; justify-content: center; align-items: center; gap: calc(9 * var(--u)); height: calc(16 * var(--u)); }
.dots i { width: calc(5 * var(--u)); height: calc(5 * var(--u)); border-radius: 50%; background: var(--game-ink); opacity: 0.55; }
.dots .past { opacity: 1; }
.dots .now { width: calc(14 * var(--u)); height: calc(14 * var(--u)); background: var(--game-paper); opacity: 1; }
.frame { cursor: pointer; flex: 0 1 auto; min-height: calc(262 * var(--u)); display: grid; place-items: center; padding: calc(18 * var(--u)) calc(20 * var(--u)); background: var(--game-paper); border: calc(16 * var(--u)) solid; border-color: var(--game-gold-light) var(--game-gold) var(--game-gold-dark) var(--game-gold); outline: calc(2 * var(--u)) solid var(--game-gold-dark); outline-offset: calc(-9 * var(--u)); box-shadow: 0 calc(8 * var(--u)) calc(14 * var(--u)) var(--game-shade), inset 0 0 0 calc(2 * var(--u)) var(--game-gold-dark); }
.asker { display: flex; justify-content: center; margin-bottom: calc(-4 * var(--u)); }
.asker span { padding: calc(5 * var(--u)) calc(14 * var(--u)); border-radius: 999px; background: var(--game-paper); font: 600 calc(14 * var(--u)) / 1.2 Grotesk, var(--font-ui); }
.question { font: 500 calc(var(--size) * var(--u)) / 1.3 Kilde, var(--font-body); text-align: center; text-wrap: balance; overflow-wrap: anywhere; }
.answers { display: flex; flex-direction: column; gap: calc(11 * var(--u)); margin-top: calc(6 * var(--u)); }
.answer { flex: none; display: grid; grid-template-columns: calc(26 * var(--u)) 1fr calc(26 * var(--u)); align-items: center; min-height: calc(55 * var(--u)); padding: calc(6 * var(--u)) calc(12 * var(--u)); background: var(--game-paper); box-shadow: 0 calc(4 * var(--u)) 0 var(--game-shade); font: 600 calc(17 * var(--u)) / 1.25 Grotesk, var(--font-ui); text-align: center; }
.answer:disabled { cursor: default; }
.answer.right { background: var(--game-right); color: var(--game-paper); }
.answer.wrong { background: var(--game-wrong); color: var(--game-paper); }
.letter { font: 400 calc(16 * var(--u)) / 1 Klipp, sans-serif; }
.fact { padding: calc(12 * var(--u)) calc(16 * var(--u)); background: var(--game-pale); font-size: calc(16 * var(--u)); line-height: 1.38; text-align: center; text-wrap: balance; }
.onward { min-height: calc(54 * var(--u)); flex: none; background: var(--game-ink); color: var(--game-paper); font: 400 calc(19 * var(--u)) / 1 Klipp, sans-serif; }
.missing, .loose { text-align: center; font-size: calc(16 * var(--u)); }
.inn { font-weight: inherit; color: var(--game-red); border-bottom: calc(2 * var(--u)) solid var(--game-red); }
.out, .layer :deep(.out) { font-weight: inherit; padding: 0 calc(3 * var(--u)); background: var(--game-paper); color: var(--game-red); }
.question .out, .fact .out { background: var(--game-red); color: var(--game-paper); }
.tile { position: absolute; top: 0; left: 0; display: grid; font-weight: 600; text-align: center; white-space: nowrap; background: var(--game-red); color: var(--game-paper); box-shadow: 0 4px 10px var(--game-shade); }
.tile[hidden] { display: none; }
.tile span { grid-area: 1 / 1; }
.controls { display: flex; align-items: center; gap: var(--space-sm); }
.controls button { min-width: 44px; min-height: 44px; padding: 0 var(--space-md); font-size: 0.9rem; border: 1px solid var(--color-border); border-radius: var(--radius-md); }
.controls .play { font-weight: 600; }
.controls button:disabled { opacity: 0.4; cursor: default; }
.write { min-height: 44px; font-size: 0.95rem; color: var(--color-text-secondary); text-decoration: underline; text-underline-offset: 3px; }
.broken { font-family: var(--font-ui); font-size: 0.9rem; color: var(--color-chain-break); }
.broken button { min-height: 44px; font: inherit; color: var(--color-text); text-decoration: underline; text-underline-offset: 3px; }
.empty { color: var(--color-text-secondary); }
</style>
