<script setup>
import { computed, ref } from 'vue'
import { MOST, inWords } from '../composables/chats.js'

// Which questions Claude may change. None picked means the whole round
const props = defineProps({
  picked: { type: Array, required: true }, // numbers, in order
  count: { type: Number, required: true }, // questions that are written
  small: { type: Boolean, default: false }, // one line, while there are suggestions to read
  texts: { type: Array, default: () => [] }, // the questions, to tell the numbers apart
})
const emit = defineEmits(['pick', 'unfold'])

const last = ref(null) // where a range starts when Shift is held
const slots = computed(() => Array.from({ length: Math.max(MOST, props.count) }, (_, i) => i + 1))
const from = computed(() => props.picked[0])
const rest = computed(() => slots.value.filter(n => n >= from.value))
const toEnd = computed(() => props.picked.length === rest.value.length)
const hint = computed(() => {
  if (!props.picked.length) return 'Trykk på tallene for å velge noen av dem.'
  const locked = slots.value.some(n => n <= props.count && !props.picked.includes(n))
  return `Claude kan endre ${inWords(props.picked)}.${locked ? ' Resten er låst, og overgangene til dem skal holde.' : ''}`
})

function tap(n, e) {
  if (e.shiftKey && last.value) {
    const [a, b] = [Math.min(last.value, n), Math.max(last.value, n)]
    return emit('pick', slots.value.filter(s => props.picked.includes(s) || (s >= a && s <= b)))
  }
  last.value = n
  emit('pick', props.picked.includes(n) ? props.picked.filter(p => p !== n) : slots.value.filter(s => s === n || props.picked.includes(s)))
}
</script>

<template>
  <div v-if="small" class="scope">
    <div class="quick">
      <button type="button" class="unfold" aria-expanded="false" @click="emit('unfold')">{{ picked.length ? `Spørsmål ${inWords(picked)}` : 'Hele runden' }} <span>Velg andre</span></button>
      <slot />
    </div>
  </div>
  <div v-else class="scope" role="group" aria-label="Hva Claude kan endre">
    <div class="quick">
      <button type="button" :aria-pressed="!picked.length" @click="emit('pick', [])">Hele runden</button>
      <button v-if="picked.length && from < slots.length" type="button" :aria-pressed="toEnd" @click="emit('pick', rest)">Fra {{ from }} og ut</button>
      <slot />
    </div>
    <div class="numbers">
      <button v-for="n in slots" :key="n" type="button" :class="{ empty: n > count }" :aria-pressed="picked.includes(n)" :aria-label="n > count ? `Nytt spørsmål ${n}` : `Spørsmål ${n}`" :title="texts[n - 1] || 'Ikke skrevet ennå'" @click="tap(n, $event)">{{ n }}</button>
    </div>
    <p class="hint" aria-live="polite">{{ hint }}</p>
  </div>
</template>

<style scoped>
.scope { display: flex; flex-direction: column; font-size: 0.85rem; color: var(--color-text-secondary); }
.quick { display: flex; align-items: center; gap: var(--space-md); }
.quick button { min-height: 44px; font-size: inherit; white-space: nowrap; }
.quick [aria-pressed='true'] { color: var(--color-text); font-weight: 600; box-shadow: inset 0 -2px var(--color-text); }
.unfold span { margin-left: var(--space-sm); text-decoration: underline; text-underline-offset: 3px; }
.numbers { display: grid; grid-auto-flow: column; grid-auto-columns: 1fr; gap: 3px; }
.numbers button { min-width: 0; height: 44px; font-size: 0.95rem; color: var(--color-text); background: var(--color-bg); border: 1px solid var(--color-border); border-radius: var(--radius-sm); }
.numbers .empty { color: var(--color-text-muted); border-style: dashed; }
.numbers [aria-pressed='true'] { color: var(--color-bg); font-weight: 600; background: var(--color-primary); border: 1px solid var(--color-primary); }
button:focus-visible { outline: 2px solid var(--color-text); outline-offset: 1px; }
.hint { min-height: 1.4em; margin-top: 6px; line-height: 1.4; }
</style>
