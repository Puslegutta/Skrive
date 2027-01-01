<script setup>
import { computed, onMounted, ref, watch } from 'vue'
import { editPath } from '../config/channels.js'
import { findUsed } from '../rules/used.js'
import { plain } from '../rules/text.js'

// Is this used before? Looks through every round in the app and the book
const props = defineProps({
  lookup: { type: Array, required: true },
  question: { type: Object, default: null }, // the one being written. Its answer is looked up by itself
  roundId: { type: String, required: true },
})
const SHOWN = 20
const HIT = { same: 'Samme svar', answer: 'I svaret', question: 'I spørsmålet', info: 'I Visste du', options: 'Som galt svar' }

const text = ref('')
const field = ref(null)
const answer = computed(() => plain(props.question?.answer))
let typed = false
watch(answer, now => { if (!typed || !text.value) { text.value = now; typed = false } }, { immediate: true })
watch(() => props.question?._key, () => { text.value = answer.value; typed = false })
onMounted(() => { if (matchMedia('(pointer: fine)').matches) field.value?.focus({ preventScroll: true }) })

const found = computed(() => findUsed(props.lookup, text.value).filter(e => !(e.id === props.roundId && e.key === props.question?._key)))
const verdict = computed(() => {
  const same = found.value.filter(e => e.hit === 'same').length
  const times = n => (n === 1 ? 'én gang' : `${n} ganger`)
  if (!found.value.length) return 'Ikke brukt før.'
  if (same) return `Brukt som svar ${times(same)}${found.value.length > same ? `, nevnt ${times(found.value.length - same)} til` : ''}.`
  return `Ikke brukt som svar, men nevnt ${times(found.value.length)}.`
})
</script>

<template>
  <section class="used" aria-label="Brukt før">
    <input ref="field" v-model="text" type="search" placeholder="Søk etter et svar, et navn eller et tema" aria-label="Er dette brukt før?" @input="typed = true" />
    <template v-if="text.trim()">
      <p :class="['verdict', { free: !found.length }]" role="status">{{ verdict }}</p>
      <ol>
        <li v-for="e in found.slice(0, SHOWN)" :key="e.id + e.key">
          <a :href="`${editPath(e.channel, e.id)}#q-${e.key}`" target="_blank" rel="noopener">
            <span class="q">{{ e.question }}</span>
            <span class="a">{{ e.answer }}</span>
            <span class="at"><span>{{ e.id === roundId ? `Denne runden, ${e.where.split(', ').at(-1)}` : e.where[0].toUpperCase() + e.where.slice(1) }}</span><span :class="{ same: e.hit === 'same' }">{{ HIT[e.hit] }}</span></span>
          </a>
        </li>
      </ol>
      <p v-if="found.length > SHOWN" class="more">Viser de {{ SHOWN }} nærmeste av {{ found.length }}. Skriv flere ord for å snevre inn.</p>
    </template>
    <p v-else class="more">Søker i alle rundene i appen og boka: spørsmål, svar, gale svar og Visste du. Åpner du et spørsmål, slås svaret opp av seg selv.</p>
  </section>
</template>

<style scoped>
.used { display: flex; flex-direction: column; gap: var(--space-md); width: 100%; font-family: var(--font-ui); }
input { width: 100%; min-height: 48px; padding: 0 var(--space-md); font-family: var(--font-ui); font-size: 1rem; background: var(--color-bg-elevated); border: 1px solid var(--color-border); border-radius: var(--radius-md); }
input::-webkit-search-cancel-button { filter: grayscale(1); }
input:focus { border-color: var(--color-text-secondary); }
.verdict { font-size: 1rem; font-weight: 600; }
ol { list-style: none; border-top: 1px solid var(--color-border); }
ol:empty { display: none; }
li { border-bottom: 1px solid var(--color-border-subtle); }
a { display: flex; flex-direction: column; gap: var(--space-xs); padding: var(--space-md) 0; color: var(--color-text); overflow-wrap: anywhere; }
a:hover .q { text-decoration: underline; text-underline-offset: 3px; }
.q { font-family: var(--font-body); font-size: 1.05rem; line-height: 1.45; }
.a { font-family: var(--font-body); font-size: 1rem; color: var(--color-text-secondary); }
.at { display: flex; justify-content: space-between; gap: var(--space-md); font-size: 0.85rem; color: var(--color-text-secondary); }
.same { font-weight: 600; color: var(--color-chain-break); white-space: nowrap; }
.more { font-size: 0.9rem; line-height: 1.5; color: var(--color-text-secondary); }
</style>
