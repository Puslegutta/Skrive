<script setup>
import { computed, ref } from 'vue'
import QuestionEditor from '../editor/QuestionEditor.vue'
import TransitionWordPopover from './TransitionWordPopover.vue'
import LinkedText from './LinkedText.vue'
import { linkPlace } from '../rules/links.js'
import { LIMITS } from '../rules/index.js'
import { plain, wordCount } from '../rules/text.js'
import { ASKERS, askerName } from '../config/askers.js'

// One question. Closed it reads like the finished text, open every part of it can be changed.
const props = defineProps({
  question: { type: Object, required: true },
  index: { type: Number, required: true },
  channel: { type: String, default: 'app' },
  open: { type: Boolean, default: false },
  isFirst: { type: Boolean, default: false },
  isLast: { type: Boolean, default: false },
  toFix: { type: Number, default: 0 },
  toLook: { type: Number, default: 0 },
  hasSuggestion: { type: Boolean, default: false },
})
const emit = defineEmits(['update', 'delete', 'move-up', 'move-down', 'toggle'])

const questionField = ref(null)
const answerField = ref(null)
const extraField = ref(null)
const fields = { question: questionField, answer: answerField, extraInfo: extraField }
const book = computed(() => props.channel === 'book')
const length = computed(() => wordCount(plain(props.question.question)))
const options = computed(() => {
  const list = props.question.options || []
  return [...list, ...Array(Math.max(0, 3 - list.length)).fill('')]
})
const sourceLink = computed(() => (/^https?:\/\//.test(props.question.source || '') ? props.question.source : null))
const places = field => [['transitionIn', 'inn'], ['transitionOut', 'out']].map(([type, name]) => ({ ...linkPlace(props.question, type), name })).filter(p => p.field === field)

const update = (field, value) => emit('update', { ...props.question, [field]: value })
function updateOption(i, value) {
  const next = [...options.value]
  next[i] = value
  while (next.length && !next.at(-1)) next.pop()
  update('options', next)
}
/** A new source was read today. */
function updateSource(source) {
  emit('update', { ...props.question, source, checkedAt: source ? new Date().toLocaleDateString('sv') : undefined })
}
/** One word in and one word out per question, so marking a new one clears the old in all the fields. */
function mark(field, type) {
  for (const other of Object.values(fields)) if (other.value && other !== fields[field]) other.value.clearMarkAll(type)
  fields[field].value?.toggleTransitionMark(type)
}
</script>

<template>
  <article :class="['question-block', { open }]">
    <button class="head" :aria-expanded="open" @click="emit('toggle')">
      <span class="number">{{ index + 1 }}</span>
      <span v-if="open" class="closing">Ferdig med dette</span>
      <span v-else class="reading">
        <span class="read-q"><LinkedText v-if="plain(question.question)" :text="plain(question.question)" :places="places('question')" /><template v-else>Tomt spørsmål</template></span>
        <span class="read-a"><LinkedText v-if="plain(question.answer)" :text="plain(question.answer)" :places="places('answer')" /><template v-else>Mangler svar</template></span>
        <span v-if="toFix || toLook || hasSuggestion || (!book && question.asker)" class="tags">
          <span v-if="!book && question.asker">{{ askerName(question.asker) }} spør</span>
          <span v-if="toFix" class="fix">{{ toFix }} må rettes</span>
          <span v-if="toLook" class="look">{{ toLook }} å se på</span>
          <span v-if="hasSuggestion">Forslag</span>
        </span>
      </span>
    </button>

    <div v-if="open" class="fields">
      <slot name="first" />
      <div class="field">
        <span class="label">Spørsmål <span :class="['length', { over: length > LIMITS.long }]">{{ length }} ord</span></span>
        <div class="box big field-question">
          <QuestionEditor ref="questionField" :portable-text="question.question" placeholder="Skriv spørsmålet" @update="update('question', $event)" />
          <TransitionWordPopover :editor="questionField?.editor" @mark="mark('question', $event)" @remove="questionField?.removeTransitionMarks()" @tooltip="questionField?.setWordTooltip($event)" @remove-tooltip="questionField?.removeWordTooltip()" />
        </div>
      </div>

      <div class="field">
        <span class="label">Svar</span>
        <div class="box big">
          <QuestionEditor ref="answerField" :portable-text="question.answer" placeholder="Skriv svaret" @update="update('answer', $event)" />
          <TransitionWordPopover :editor="answerField?.editor" @mark="mark('answer', $event)" @remove="answerField?.removeTransitionMarks()" @tooltip="answerField?.setWordTooltip($event)" @remove-tooltip="answerField?.removeWordTooltip()" />
        </div>
      </div>

      <div v-if="!book" class="field field-options">
        <span class="label">Gale svar</span>
        <input v-for="(o, i) in options" :key="i" :value="o" class="box option-input" :aria-label="`Galt svar ${i + 1}`" @input="updateOption(i, $event.target.value)" />
      </div>

      <div v-if="!book" class="field">
        <span class="label">Hvem spør <span class="length">Ikke valgt: Berrum og Beyer bytter på</span></span>
        <div class="askers" role="radiogroup" aria-label="Hvem spør">
          <button v-for="a in [{ key: '', label: 'Ikke valgt' }, ...ASKERS]" :key="a.key" role="radio" :aria-checked="(question.asker || '') === a.key" :class="{ on: (question.asker || '') === a.key }" @click="update('asker', a.key || undefined)">{{ a.label }}</button>
        </div>
      </div>

      <div class="field">
        <span class="label">Visste du</span>
        <div class="box">
          <QuestionEditor ref="extraField" :portable-text="question.extraInfo" placeholder="Bare når den gir noe nytt" @update="update('extraInfo', $event)" />
          <TransitionWordPopover :editor="extraField?.editor" @mark="mark('extraInfo', $event)" @remove="extraField?.removeTransitionMarks()" @tooltip="extraField?.setWordTooltip($event)" @remove-tooltip="extraField?.removeWordTooltip()" />
        </div>
      </div>

      <div class="field field-source">
        <span class="label">Kilde <span v-if="question.checkedAt" class="length">lest {{ question.checkedAt.split('-').reverse().join('.') }}</span></span>
        <div class="with-link">
          <input :value="question.source || ''" class="box" type="url" inputmode="url" placeholder="Lim inn lenken" aria-label="Kilde" @change="updateSource($event.target.value.trim())" />
          <a v-if="sourceLink" :href="sourceLink" target="_blank" rel="noopener">Åpne</a>
        </div>
      </div>

      <label v-if="!book" class="picture"><input type="checkbox" :checked="question.shouldHaveImage || false" @change="update('shouldHaveImage', $event.target.checked)" /> Bør ha bilde</label>
      <input v-if="!book && question.shouldHaveImage" :value="question.imageNote || ''" class="box" placeholder="Bilde av hva?" aria-label="Bilde av hva?" @input="update('imageNote', $event.target.value)" />

      <slot />

      <div class="moves">
        <button :disabled="isFirst" @click="emit('move-up')">Flytt opp</button>
        <button :disabled="isLast" @click="emit('move-down')">Flytt ned</button>
        <button class="danger" @click="emit('delete')">Slett</button>
      </div>
    </div>
  </article>
</template>

<style scoped>
.question-block { border: 1px solid var(--color-border-subtle); border-radius: var(--radius-md); background: var(--color-bg-surface); }
.question-block.open { background: var(--color-bg-elevated); border-color: var(--color-border); }
.head { display: grid; grid-template-columns: 2.25rem 1fr; align-items: baseline; width: 100%; min-height: 44px; padding: var(--space-md); text-align: left; border-radius: inherit; }
.question-block:not(.open) .head:hover { background: var(--color-bg-elevated); }
.number { font-weight: 700; font-size: 1.05rem; color: var(--color-text-secondary); }
.closing { justify-self: end; font-size: 0.85rem; color: var(--color-text-secondary); text-decoration: underline; text-underline-offset: 3px; }
.reading { display: flex; flex-direction: column; gap: var(--space-xs); min-width: 0; font-family: var(--font-body); overflow-wrap: anywhere; }
.read-q { font-size: 1.1rem; line-height: 1.45; }
.read-a { font-size: 1rem; line-height: 1.5; color: var(--color-text-secondary); }
.tags { display: flex; flex-wrap: wrap; gap: 0 var(--space-md); margin-top: var(--space-xs); font-family: var(--font-ui); font-size: 0.85rem; color: var(--color-text-secondary); }
.tags .fix { color: var(--color-chain-break); font-weight: 600; }
.fields { display: flex; flex-direction: column; gap: var(--space-md); padding: 0 var(--space-md) var(--space-md); }
.field { display: flex; flex-direction: column; gap: 6px; }
.label { display: flex; justify-content: space-between; font-family: var(--font-ui); font-size: 0.85rem; font-weight: 600; color: var(--color-text-secondary); }
.length { font-weight: 400; font-variant-numeric: tabular-nums; }
.length.over { color: var(--color-chain-break); }
.box { position: relative; width: 100%; min-height: 44px; padding: 9px 12px; font-family: var(--font-body); font-size: 1rem; line-height: 1.5; background: var(--color-bg); border: 1px solid var(--color-border); border-radius: var(--radius-sm); }
.box:focus, .box:focus-within { border-color: var(--color-text-secondary); box-shadow: 0 0 0 1px var(--color-text-secondary); }
.big { font-size: 1.1rem; }
.askers { display: flex; flex-wrap: wrap; gap: var(--space-sm); }
.askers button { min-height: 44px; padding: 0 var(--space-md); font-family: var(--font-ui); font-size: 0.95rem; border: 1px solid var(--color-border); border-radius: var(--radius-md); background: var(--color-bg); }
.askers button.on { background: var(--color-text); color: var(--color-bg); border-color: var(--color-text); font-weight: 600; }
.with-link { display: flex; align-items: center; gap: var(--space-md); }
.with-link .box { flex: 1; min-width: 0; font-family: var(--font-ui); font-size: 1rem; text-overflow: ellipsis; }
.with-link a { font-family: var(--font-ui); font-size: 0.9rem; text-decoration: underline; padding: var(--space-sm) 0; }
.picture { display: flex; align-items: center; gap: var(--space-sm); min-height: 44px; font-family: var(--font-ui); font-size: 0.95rem; }
.picture input { width: 1.2rem; height: 1.2rem; accent-color: var(--color-primary); }
.moves { display: flex; gap: var(--space-sm); padding-top: var(--space-md); border-top: 1px solid var(--color-border-subtle); }
.moves button { min-height: 44px; padding: 0 var(--space-md); font-size: 0.9rem; border: 1px solid var(--color-border); border-radius: var(--radius-md); }
.moves button:disabled { opacity: 0.4; cursor: default; }
.moves .danger { margin-left: auto; color: var(--color-chain-break); }
@media (max-width: 640px) {
  .head { grid-template-columns: 1.75rem 1fr; }
  .moves button { padding: 0 0.7rem; }
}
</style>
