<script setup>
import { computed, ref } from 'vue'
import { isStale } from '../rules/suggest.js'
import { plain, wordCount } from '../rules/text.js'

const props = defineProps({
  suggestion: { type: Object, required: true },
  question: { type: Object, default: null },
  showBefore: { type: Boolean, default: false },
  busy: { type: Boolean, default: false },
})
const emit = defineEmits(['use', 'keep'])

const stale = computed(() => isStale(props.question, props.suggestion))
// The text can be changed before it is used: a suggestion is a start, not an answer
const text = ref(props.suggestion.question || '')
const length = computed(() => (text.value ? `${wordCount(props.suggestion.before.question)} → ${wordCount(text.value)} ord` : ''))
const use = () => emit('use', text.value.trim() ? { ...props.suggestion, question: text.value.trim().replace(/\s+/g, ' ') } : props.suggestion)
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b)
const options = computed(() => props.suggestion.options && !same(props.suggestion.options, props.question?.options) ? props.suggestion.options : null)
</script>

<template>
  <div class="suggestion">
    <p v-if="showBefore" class="before">{{ question ? plain(question.question) : suggestion.before.question }}</p>
    <div v-if="suggestion.question" class="after" :data-text="text + ' '">
      <textarea v-model="text" rows="1" aria-label="Forslag til spørsmål, kan endres" />
    </div>
    <p v-if="suggestion.answer" class="line"><span>Svar</span> {{ suggestion.answer }}</p>
    <p v-else-if="showBefore" class="line"><span>Svar</span> {{ suggestion.before.answer }}</p>
    <p v-if="options" class="line"><span>Gale svar</span> {{ options.join(', ') }}</p>
    <p v-if="suggestion.extraInfo" class="line"><span>Tillegg</span> {{ suggestion.extraInfo }}</p>
    <p class="why">
      <template v-if="length">{{ length }}. </template>{{ suggestion.reason }}
      <a v-if="suggestion.source" :href="suggestion.source" target="_blank" rel="noopener">Kilde</a>
    </p>
    <p v-if="stale" class="stale">Du har endret spørsmålet etter at forslaget ble laget.</p>
    <div class="actions">
      <button class="keep" :disabled="busy" @click="emit('keep')">Behold min</button>
      <button class="use" :disabled="busy || !question" @click="use">Bruk forslaget</button>
    </div>
  </div>
</template>

<style scoped>
.suggestion { display: flex; flex-direction: column; gap: var(--space-sm); padding: var(--space-md); background: var(--color-bg-elevated); border: 1px solid var(--color-border); border-radius: var(--radius-md); }
.before { color: var(--color-text-secondary); line-height: 1.5; }
.after { display: grid; font-size: 1.1rem; line-height: 1.5; border-bottom: 1px solid var(--color-border); }
.after::after { content: attr(data-text); visibility: hidden; white-space: pre-wrap; }
.after textarea, .after::after { grid-area: 1 / 1; font: inherit; font-family: var(--font-body); overflow-wrap: anywhere; }
.after textarea { width: 100%; resize: none; overflow: hidden; }
.after:focus-within { border-bottom-color: var(--color-text); }
.line { font-size: 0.95rem; }
.line span { font-family: var(--font-ui); font-size: 0.8rem; color: var(--color-text-secondary); margin-right: 0.35rem; }
.why, .stale { font-family: var(--font-ui); font-size: 0.85rem; line-height: 1.45; color: var(--color-text-secondary); }
.why a { text-decoration: underline; white-space: nowrap; }
.stale { color: var(--color-chain-break); }
.actions { display: grid; grid-template-columns: 1fr 1fr; gap: var(--space-sm); margin-top: var(--space-xs); }
.actions button { min-height: 44px; font-size: 0.9rem; font-weight: 600; white-space: nowrap; border-radius: var(--radius-md); border: 1px solid var(--color-border); }
.actions .use { background: var(--color-primary); border-color: var(--color-primary); color: var(--color-bg); }
.actions button:disabled { opacity: 0.5; }
</style>
