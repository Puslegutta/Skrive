<script setup>
import { computed, ref } from 'vue'
import { findLinks, isGap, linkPlace, setLink, tellsPrevious } from '../rules/links.js'
import { plain } from '../rules/text.js'

// The link between two questions. Tap a word to choose it, tap letters to use only a part of it.
const props = defineProps({
  from: { type: Object, required: true },
  to: { type: Object, required: true },
  number: { type: Number, required: true }, // of the question it leads from, counted from 1
  channel: { type: String, default: 'app' },
  open: { type: Boolean, default: false },
  broken: { type: Boolean, default: false }, // one end is changed, and the other is not
})
const emit = defineEmits(['update:from', 'update:to', 'toggle'])

const out = computed(() => linkPlace(props.from, 'transitionOut'))
const inn = computed(() => linkPlace(props.to, 'transitionIn'))
const gap = computed(() => isGap(props.from, props.to))
const told = computed(() => tellsPrevious(props.from, props.to))
const state = computed(() => (out.value && inn.value ? 'whole' : 'broken'))

const sides = computed(() => [
  { type: 'transitionOut', at: out.value, label: `Fra svar ${props.number}`, texts: ['answer', 'extraInfo', ...(out.value?.field === 'question' ? ['question'] : [])].map(field => ({ field, text: plain(props.from[field]) })).filter(t => t.text) },
  { type: 'transitionIn', at: inn.value, label: `Til spørsmål ${props.number + 1}`, texts: ['question', ...(['answer', 'extraInfo'].includes(inn.value?.field) ? [inn.value.field] : [])].map(field => ({ field, text: plain(props.to[field]) })).filter(t => t.text) },
])
const within = (a, b) => b?.field === a.field && a.start >= b.start && a.end <= b.end
/** Only links that are something else than the one chosen, or a shorter piece of it. */
const found = computed(() => findLinks(props.from, props.to).filter(l => !(within(l.out, out.value) && within(l.inn, inn.value))))

const save = (type, at) => (type === 'transitionOut' ? emit('update:from', setLink(props.from, type, at)) : emit('update:to', setLink(props.to, type, at)))

/** The text in words and what stands between them, so each word can be tapped. */
const chunks = (text, at) => [...text.matchAll(/[\p{L}\p{N}]+|[^\p{L}\p{N}]+/gu)].map(m => {
  const [start, end] = [m.index, m.index + m[0].length]
  return { text: m[0], start, end, word: /[\p{L}\p{N}]/u.test(m[0]), on: !!at && start < at.end && end > at.start }
})
function tapWord(type, field, chunk) {
  save(type, chunk.on ? null : { field, start: chunk.start, end: chunk.end })
}

/** The letters of the word the link stands in, to cut it down. */
function letters(at, texts) {
  const text = texts.find(t => t.field === at?.field)?.text
  if (!text) return []
  const whole = chunks(text, at).filter(c => c.on)
  if (!whole.length) return []
  const [first, last] = [whole[0].start, whole.at(-1).end]
  return [...text.slice(first, last)].map((c, i) => ({ c, i: first + i, on: first + i >= at.start && first + i < at.end }))
}
function tapLetter(type, at, i) {
  let { start, end } = at
  if (i < start) start = i
  else if (i >= end) end = i + 1
  else if (i - start < end - 1 - i) start = i === start && end - start > 1 ? i + 1 : i
  else end = i === end - 1 && end - start > 1 ? i : i + 1
  save(type, { field: at.field, start, end })
}
function use(link) {
  emit('update:from', setLink(props.from, 'transitionOut', link.out))
  emit('update:to', setLink(props.to, 'transitionIn', link.inn))
}
const written = ref({}) // which side has its text field open
</script>

<template>
  <div :class="['link', state, { open }]">
    <button class="link-line" :aria-expanded="open" @click="emit('toggle')">
      <template v-if="out || inn">
        <span :class="out ? 'out' : 'none'">{{ out?.word || 'mangler' }}</span>
        <span aria-hidden="true">&rarr;</span>
        <span :class="inn ? 'inn' : 'none'">{{ inn?.word || 'mangler' }}</span>
      </template>
      <span v-else class="none">Lag kobling</span>
      <span v-if="broken" class="none">henger ikke sammen lenger</span>
      <span v-if="channel === 'book' && gap" class="as-gap">strek i boka</span>
    </button>

    <div v-if="open" class="panel">
      <div v-if="found.length" class="found">
        <span class="label">Fant disse</span>
        <button v-for="l in found" :key="l.out.word + l.inn.word" @click="use(l)">{{ l.out.word }} &rarr; {{ l.inn.word }}</button>
      </div>

      <div v-for="s in sides" :key="s.type" :class="['side', s.type === 'transitionOut' ? 'is-out' : 'is-in']">
        <span class="label">{{ s.label }}</span>
        <p v-for="t in s.texts" :key="t.field" :class="['words', t.field]">
          <template v-for="c in chunks(t.text, s.at?.field === t.field ? s.at : null)" :key="c.start"><span v-if="c.word" role="button" tabindex="0" :class="{ on: c.on }" :aria-pressed="c.on" @click="tapWord(s.type, t.field, c)" @keydown.enter="tapWord(s.type, t.field, c)">{{ c.text }}</span><template v-else>{{ c.text }}</template></template>
        </p>
        <div v-if="letters(s.at, s.texts).length > 1" class="letters" role="group" aria-label="Bruk bare en del av ordet">
          <button v-for="l in letters(s.at, s.texts)" :key="l.i" :class="{ on: l.on }" :aria-pressed="l.on" @click="tapLetter(s.type, s.at, l.i)">{{ l.c === ' ' ? '\u00a0' : l.c }}</button>
        </div>
        <p v-if="s.at && !s.at.field" class="hint">«{{ s.at.word }}» står ikke i teksten. Trykk på et ord for å bytte det ut.</p>
        <label v-if="written[s.type] || (s.at && !s.at.field)" class="free">Ord som ikke står i teksten
          <input :value="s.at?.field ? '' : s.at?.word || ''" @change="emit(s.type === 'transitionOut' ? 'update:from' : 'update:to', { ...setLink(s.type === 'transitionOut' ? from : to, s.type, null), [s.type]: $event.target.value.trim() || undefined })" />
        </label>
        <button v-else class="quiet" @click="written = { ...written, [s.type]: true }">Skriv et annet ord</button>
      </div>

      <div v-if="channel === 'book' && inn?.field === 'question'" class="side">
        <span class="label">Slik står ordet i boka</span>
        <div class="choice" role="group" aria-label="Slik står ordet i boka">
          <button :aria-pressed="!gap" @click="emit('update:to', { ...to, gap: told ? false : undefined })">{{ inn.word }}</button>
          <button :aria-pressed="gap" @click="emit('update:to', { ...to, gap: told ? undefined : true })"><i aria-label="en strek" /></button>
        </div>
        <p v-if="told" class="hint">Ordet røper svar {{ number }}, så boka viser en strek som leseren fyller inn.</p>
      </div>
    </div>
  </div>
</template>

<style scoped>
.link { font-family: var(--font-ui); }
.link-line { display: flex; flex-wrap: wrap; align-items: center; gap: 0 var(--space-sm); min-height: 44px; width: 100%; padding: 0 var(--space-md) 0 calc(2.25rem + var(--space-md)); font-size: 0.9rem; text-align: left; color: var(--color-text-secondary); border-radius: var(--radius-md); }
.link-line:hover { background: var(--color-bg-surface); }
.link-line .out { border-bottom: 2px solid var(--color-transition-out); color: var(--color-text); }
.link-line .inn { border-bottom: 2px solid var(--color-transition-in); color: var(--color-text); }
.none { color: var(--color-chain-break); }
.as-gap { margin-left: auto; font-size: 0.85rem; }
.panel { display: flex; flex-direction: column; gap: var(--space-lg); margin: 0 0 var(--space-md); padding: var(--space-md); background: var(--color-bg-elevated); border: 1px solid var(--color-border); border-radius: var(--radius-md); }
.label { display: block; width: 100%; font-size: 0.85rem; font-weight: 600; color: var(--color-text-secondary); }
.side { display: flex; flex-direction: column; align-items: flex-start; gap: var(--space-sm); }
.words { font-family: var(--font-body); font-size: 1.15rem; line-height: 2; }
.words.extraInfo { font-size: 1rem; }
.words [role='button'] { cursor: pointer; padding: 4px 1px; border-radius: 3px; text-decoration: underline dotted var(--color-border); text-underline-offset: 5px; }
.is-out .on { background: var(--color-transition-out-bg); box-shadow: inset 0 -2px var(--color-transition-out); text-decoration: none; }
.is-in .on { background: var(--color-transition-in-bg); box-shadow: inset 0 -2px var(--color-transition-in); text-decoration: none; }
.letters { display: flex; flex-wrap: wrap; gap: 3px; }
.letters button { min-width: 30px; height: 44px; padding: 0 4px; font-family: var(--font-body); font-size: 1.1rem; border: 1px solid var(--color-border); border-radius: var(--radius-sm); color: var(--color-text-muted); }
.letters .on { color: var(--color-text); font-weight: 600; }
.hint { font-size: 0.85rem; line-height: 1.45; color: var(--color-text-secondary); }
.quiet { min-height: 44px; font-size: 0.85rem; color: var(--color-text-secondary); text-decoration: underline; text-underline-offset: 3px; }
.free { display: flex; flex-direction: column; gap: var(--space-xs); width: 100%; font-size: 0.85rem; color: var(--color-text-secondary); }
.free input { min-height: 44px; padding: 0 var(--space-sm); font-size: 1rem; border: 1px solid var(--color-border); border-radius: var(--radius-sm); }
.found, .choice { display: flex; flex-wrap: wrap; gap: var(--space-sm); }
.found button, .choice button { min-height: 44px; padding: 0 var(--space-md); font-size: 0.95rem; border: 1px solid var(--color-border); border-radius: var(--radius-md); }
.choice button { min-width: 6rem; }
.choice [aria-pressed='true'] { border: 2px solid var(--color-text); font-weight: 600; }
.choice i { display: inline-block; width: 3rem; border-bottom: 2px solid; }
</style>
